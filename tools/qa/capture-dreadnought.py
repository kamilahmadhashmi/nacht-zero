#!/usr/bin/env python3
"""
NACHT ZERO — Project Dreadnought Comprehensive QA Capture
Captures Quarantine Ward benchmark views (Blender Decon Arch, Isolation Curtains, Vent Fan),
Generator Hall Transformer, Containment Boxcar Railway Bogies, individual enemies including
Blind Stalker close-up, horror apparition, staged 2.4s power restoration, and Low/High stats.
"""
import asyncio
import base64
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
OUT = os.path.join(ROOT, "docs", "dreadnought", "media", "after")
PROF = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_prof_dread")
os.makedirs(OUT, exist_ok=True)


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=DIST, **kw)
    def log_message(self, *a):
        pass


async def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 4195), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    os.makedirs(PROF, exist_ok=True)
    proc = subprocess.Popen([
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        "--remote-debugging-port=9275", f"--user-data-dir={PROF}",
        "--headless=new", "--disable-gpu-sandbox", "--ignore-gpu-blocklist",
        "--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader", "--window-size=1280,720",
        "--no-first-run", "--no-default-browser-check", "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        ws_url = None
        for _ in range(40):
            try:
                d = json.loads(urllib.request.urlopen("http://127.0.0.1:9275/json/list", timeout=1).read())
                if d:
                    ws_url = d[0]["webSocketDebuggerUrl"]
                    break
            except Exception:
                await asyncio.sleep(0.2)
        async with websockets.connect(ws_url, max_size=24 * 1024 * 1024, ping_interval=None, ping_timeout=None) as ws:
            mid = [1]
            async def call(m, p=None):
                i = mid[0]; mid[0] += 1
                await ws.send(json.dumps({"id": i, "method": m, "params": p or {}}))
                while True:
                    msg = json.loads(await ws.recv())
                    if msg.get("id") == i:
                        return msg
            async def ev(js):
                r = await call("Runtime.evaluate", {"expression": js, "returnByValue": True, "awaitPromise": True})
                return r.get("result", {}).get("result", {}).get("value")
            async def wait_frames(n=6):
                await ev(f"new Promise(r => {{ let c=0; const f=()=>{{ if(++c>={n}) r(c); else requestAnimationFrame(f); }}; requestAnimationFrame(f); }})")
            async def snap(name, frames=3):
                await wait_frames(frames)
                s = await call("Page.captureScreenshot", {"format": "png"})
                p = os.path.join(OUT, f"{name}.png")
                open(p, "wb").write(base64.b64decode(s["result"]["data"]))
                st = await ev("JSON.stringify(window.__NZ_DEV__?.stats() || {})")
                print(f"SNAP {name}: {st}", flush=True)

            await call("Page.enable")
            await call("Runtime.enable")
            seed = "localStorage.setItem('nacht_zero_settings_v1', JSON.stringify({graphics:'high',visualStyle:'modern',mapId:'depot',difficulty:'recruit'})); window.__ERR=[]; window.addEventListener('error',e=>window.__ERR.push(String(e.message||e))); const oe=console.error.bind(console); console.error=(...a)=>{window.__ERR.push(a.map(String).join(' '));oe(...a);};"
            await call("Page.addScriptToEvaluateOnNewDocument", {"source": seed})
            await call("Page.navigate", {"url": "http://127.0.0.1:4195/"})
            await asyncio.sleep(6.5)

            await ev("document.getElementById('btn-deploy').click()")
            await wait_frames(18)
            await ev("window.__NZ_DEV__.openAllDoors();")
            await asyncio.sleep(2.5)

            # 1) Staged 2.4s power restoration test
            await ev("window.__NZ_DEV__.teleport(0.0, -1.2, 0.04, -0.06); window.__NZ_DEV__.triggerPowerSeq();")
            await asyncio.sleep(0.5)
            await snap("power_sequence_engaging", 2)
            await asyncio.sleep(2.4)
            await snap("power_hall_transformer", 3)

            # 2) Quarantine Ward Benchmark (Blender Decon Arch, Isolation Curtains, Vent Fan, bed/wheelchair)
            await ev("window.__NZ_DEV__.teleport(-5.75, 2.2, 0.0, -0.04)")
            await snap("ward_entrance_decon_arch", 3)
            await ev("window.__NZ_DEV__.teleport(-6.1, -1.6, 0.72, -0.06)")
            await snap("ward_interior_curtains", 3)
            await ev("window.__NZ_DEV__.setFlashlight(false); window.__NZ_DEV__.setPower(false);")
            await snap("ward_flashlight_off", 2)
            await ev("window.__NZ_DEV__.setFlashlight(true); window.__NZ_DEV__.setPower(true); window.__NZ_DEV__.setPostFx(false);")
            await snap("ward_postfx_off", 2)
            await ev("window.__NZ_DEV__.setPostFx(true);")

            # 3) Containment Boxcar with Blender cast-steel Railway Bogies
            await ev("window.__NZ_DEV__.teleport(-4.2, -10.4, -0.45, -0.14)")
            await snap("boxcar_bogies_exterior", 3)

            # 4) Individual creature close-ups (including Blind Stalker!)
            await ev("window.__NZ_DEV__.teleport(0.0, 5.2, 0.0, -0.04); window.__NZ_DEV__.spawn('hound', 0.0, 2.6);")
            await snap("enemy_blind_stalker_closeup", 3)
            await ev("window.__NZ_DEV__.teleport(0.0, 5.2, 0.0, -0.04); window.__NZ_DEV__.spawn('brute', -0.9, 2.2); window.__NZ_DEV__.spawn('crawler', 0.9, 2.4);")
            await snap("enemy_brute_and_crawler", 3)

            # 5) Real isolated-material horror apparition inside open boxcar doorway
            await ev("window.__NZ_DEV__.teleport(0.0, -11.4, 0.0, -0.02); window.__NZ_DEV__.triggerEvent('window_silhouette', 3);")
            await wait_frames(8)
            await snap("horror_apparition_isolated", 3)

            print("ERR:", await ev("JSON.stringify(window.__ERR)"), flush=True)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=4)
        except Exception:
            proc.kill()
        srv.shutdown()
        shutil.rmtree(PROF, ignore_errors=True)


if __name__ == "__main__":
    asyncio.run(main())
