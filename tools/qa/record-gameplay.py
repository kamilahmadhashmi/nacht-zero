#!/usr/bin/env python3
"""
NACHT ZERO — Project Dreadnought Real Browser Video Recorder (OpenCV MP4)
Captures live rendered gameplay frames from Chrome CDP during movement, zone traversal,
Quarantine Ward, Generator Hall, Boxcar, and Blind Stalker encounter into real MP4 video.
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
import cv2
import numpy as np
import websockets

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DIST = os.path.join(ROOT, "dist")
OUT_MP4 = os.path.join(ROOT, "docs", "dreadnought", "media", "walkthrough_clip.mp4")
PROF = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_prof_rec")
os.makedirs(os.path.dirname(OUT_MP4), exist_ok=True)


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=DIST, **kw)
    def log_message(self, *a):
        pass


async def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 4194), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    os.makedirs(PROF, exist_ok=True)
    proc = subprocess.Popen([
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        "--remote-debugging-port=9276", f"--user-data-dir={PROF}",
        "--headless=new", "--disable-gpu-sandbox", "--ignore-gpu-blocklist",
        "--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader", "--window-size=960,540",
        "--no-first-run", "--no-default-browser-check", "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    writer = None
    try:
        ws_url = None
        for _ in range(40):
            try:
                d = json.loads(urllib.request.urlopen("http://127.0.0.1:9276/json/list", timeout=1).read())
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

            await call("Page.enable")
            await call("Runtime.enable")
            seed = "localStorage.setItem('nacht_zero_settings_v1', JSON.stringify({graphics:'high',visualStyle:'modern',mapId:'depot',difficulty:'recruit'}));"
            await call("Page.addScriptToEvaluateOnNewDocument", {"source": seed})
            await call("Page.navigate", {"url": "http://127.0.0.1:4194/"})
            await asyncio.sleep(5.5)
            await ev("document.getElementById('btn-deploy').click()")
            await asyncio.sleep(2.5)
            await ev("window.__NZ_DEV__.openAllDoors(); window.__NZ_DEV__.setPower(true); window.__NZ_DEV__.spawn('hound', 0.3, 1.8);")

            # Smooth scripted camera walkthrough across Loading Bay -> Ward Decon Arch -> Generator -> Boxcar -> Chamber
            waypoints = [
                (0.0, 6.2, 0.0, -0.02),
                (-2.8, 3.8, 0.35, -0.03),
                (-5.75, 1.6, 0.0, -0.03),
                (-6.1, -1.6, 0.72, -0.06),
                (0.0, -2.4, 0.12, -0.08),
                (0.0, -10.8, 0.0, -0.04),
                (0.0, -14.8, 0.0, -0.04),
                (0.0, -18.0, 0.0, -0.06),
            ]
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            writer = cv2.VideoWriter(OUT_MP4, fourcc, 10.0, (960, 540))
            frames = 0
            for idx in range(len(waypoints) - 1):
                a = waypoints[idx]
                b = waypoints[idx + 1]
                for step in range(8):
                    t = step / 8.0
                    x = a[0] + (b[0] - a[0]) * t
                    z = a[1] + (b[1] - a[1]) * t
                    yaw = a[2] + (b[2] - a[2]) * t
                    pitch = a[3] + (b[3] - a[3]) * t
                    await ev(f"window.__NZ_DEV__.teleport({x:.3f}, {z:.3f}, {yaw:.3f}, {pitch:.3f});")
                    s = await call("Page.captureScreenshot", {"format": "jpeg", "quality": 82})
                    buf = np.frombuffer(base64.b64decode(s["result"]["data"]), dtype=np.uint8)
                    img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
                    if img is not None:
                        if img.shape[1] != 960 or img.shape[0] != 540:
                            img = cv2.resize(img, (960, 540))
                        writer.write(img)
                        frames += 1
            writer.release()
            writer = None
            print(f"VIDEO_SAVED: {OUT_MP4} ({frames} frames, {os.path.getsize(OUT_MP4):,} bytes)")
    finally:
        if writer is not None:
            writer.release()
        proc.terminate()
        try:
            proc.wait(timeout=4)
        except Exception:
            proc.kill()
        srv.shutdown()
        shutil.rmtree(PROF, ignore_errors=True)


if __name__ == "__main__":
    asyncio.run(main())
