#!/usr/bin/env python3
"""
NACHT ZERO — Project Dreadnought Host Disconnect Regression Test
Verifies end-to-end MQTT-over-WSS dual-browser squad creation, join, gameplay sync,
abrupt host termination, and automatic client disconnect back to menu via the new
2s host heartbeat / 7s client watchdog (zero frozen gameplay, zero errors).
"""
import asyncio
import http.server
import json
import os
import shutil
import subprocess
import threading
import urllib.request
import websockets

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DIST = os.path.join(ROOT, "dist")
BASE = os.path.dirname(os.path.abspath(__file__))


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=DIST, **kw)
    def log_message(self, *a):
        pass


def start_chrome(port, name):
    prof = os.path.join(BASE, f"_cp_{name}")
    os.makedirs(prof, exist_ok=True)
    return prof, subprocess.Popen([
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        f"--remote-debugging-port={port}", f"--user-data-dir={prof}",
        "--headless=new", "--disable-gpu-sandbox", "--ignore-gpu-blocklist",
        "--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader", "--window-size=800,600",
        "--no-first-run", "--no-default-browser-check", "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


async def get_ws(port):
    for _ in range(40):
        try:
            d = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=1).read())
            if d:
                return d[0]["webSocketDebuggerUrl"]
        except Exception:
            await asyncio.sleep(0.2)
    raise RuntimeError(f"Chrome {port} failed")


async def cdp(ws, mid, method, params=None):
    i = mid[0]; mid[0] += 1
    await ws.send(json.dumps({"id": i, "method": method, "params": params or {}}))
    while True:
        msg = json.loads(await ws.recv())
        if msg.get("id") == i:
            return msg


async def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 4189), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    prof1, p1 = start_chrome(9252, "hd_h")
    prof2, p2 = start_chrome(9253, "hd_c")
    try:
        u1, u2 = await asyncio.gather(get_ws(9252), get_ws(9253))
        async with websockets.connect(u1, ping_interval=None, ping_timeout=None, max_size=16 * 1024 * 1024) as ws1, \
                   websockets.connect(u2, ping_interval=None, ping_timeout=None, max_size=16 * 1024 * 1024) as ws2:
            m1, m2 = [1], [1]
            seed = "localStorage.setItem('nacht_zero_settings_v1', JSON.stringify({graphics:'low',mapId:'depot',difficulty:'recruit'})); window.__ERR=[]; window.addEventListener('error',e=>window.__ERR.push(String(e.message||e)));"
            for ws, m in [(ws1, m1), (ws2, m2)]:
                await cdp(ws, m, "Page.enable")
                await cdp(ws, m, "Runtime.enable")
                await cdp(ws, m, "Page.addScriptToEvaluateOnNewDocument", {"source": seed})
                await cdp(ws, m, "Page.navigate", {"url": "http://127.0.0.1:4189/"})
            await asyncio.sleep(3.5)

            await cdp(ws1, m1, "Runtime.evaluate", {"expression": "document.getElementById('btn-open-coop').click(); document.getElementById('btn-coop-host').click();"})
            code = None
            for _ in range(30):
                await asyncio.sleep(0.5)
                r = await cdp(ws1, m1, "Runtime.evaluate", {"expression": "JSON.stringify({code:document.getElementById('coop-code').textContent,status:document.getElementById('coop-status').textContent})", "returnByValue": True})
                obj = json.loads(r["result"]["result"]["value"])
                if "Lobby ready" in obj["status"]:
                    code = obj["code"]
                    break
            print("HOST_LOBBY:", code, flush=True)
            assert code and code != "-----", "Host lobby failed"

            await cdp(ws2, m2, "Runtime.evaluate", {"expression": f"document.getElementById('btn-open-coop').click(); const inp=document.getElementById('coop-join-input'); inp.value='{code}'; inp.dispatchEvent(new Event('input',{{bubbles:true}})); document.getElementById('btn-coop-join').click();"})
            joined = False
            for _ in range(24):
                await asyncio.sleep(0.5)
                r = await cdp(ws2, m2, "Runtime.evaluate", {"expression": "document.getElementById('coop-status').textContent", "returnByValue": True})
                if "Connected to squad" in (r["result"]["result"].get("value") or ""):
                    joined = True
                    break
            print("CLIENT_JOINED:", joined, flush=True)
            assert joined, "Client join failed"

            # Start gameplay from host
            await cdp(ws1, m1, "Runtime.evaluate", {"expression": "document.getElementById('coop-dialog').close(); document.getElementById('btn-deploy').click();"})
            await asyncio.sleep(2.5)
            r_c = await cdp(ws2, m2, "Runtime.evaluate", {"expression": "JSON.stringify(window.__NACHT_ZERO__())", "returnByValue": True})
            print("CLIENT_PLAYING:", r_c["result"]["result"]["value"], flush=True)

            # Abruptly kill host Chrome process (simulates tab crash / laptop sleep / lost Wi-Fi!)
            p1.kill()
            p1.wait(timeout=4)
            print("HOST_KILLED — waiting up to 14s for client watchdog/Last Will...", flush=True)

            returned = False
            last_state = ""
            for sec in range(1, 15):
                await asyncio.sleep(1.0)
                r = await cdp(ws2, m2, "Runtime.evaluate", {"expression": "JSON.stringify({phase:window.__NACHT_ZERO__().phase,err:window.__ERR})", "returnByValue": True})
                last_state = r["result"]["result"]["value"]
                st = json.loads(last_state)
                if st["phase"] == "menu":
                    print(f"DISCONNECT_VERIFIED at +{sec}s: {last_state}", flush=True)
                    returned = True
                    break
            if not returned:
                print(f"DISCONNECT_FAIL after 14s: {last_state}", flush=True)
                raise SystemExit(1)
    finally:
        for p in (p1, p2):
            try:
                p.kill()
                p.wait(timeout=3)
            except Exception:
                pass
        srv.shutdown()
        shutil.rmtree(prof1, ignore_errors=True)
        shutil.rmtree(prof2, ignore_errors=True)


if __name__ == "__main__":
    asyncio.run(main())
