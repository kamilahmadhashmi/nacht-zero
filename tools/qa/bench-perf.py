#!/usr/bin/env python3
"""
NACHT ZERO — Repeatable Performance Benchmark (Before / After)
Measures cold startup, steady-state combat route frame pacing (p50/p95/p99, slow frames),
Round-5 fog + horde pacing, and controlled isolation passes (Post-FX off, half-res).

NOTE: Headless Chrome uses SwiftShader software WebGL (NOT physical Radeon 780M hardware).
Always compare BEFORE vs AFTER on the exact same machine, preset, viewport, and route.

Usage:
  python tools/qa/bench-perf.py --label before --graphics high --out docs/performance/bench_before.json
"""
import argparse
import asyncio
import http.server
import json
import os
import shutil
import statistics
import subprocess
import tempfile
import threading
import time
import urllib.request
import websockets

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DIST = os.path.join(ROOT, "dist")


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=DIST, **kw)
    def log_message(self, *a):
        pass


def percentiles(vals: list[float]):
    if not vals:
        return {"p50": 0, "p95": 0, "p99": 0, "medianFps": 0, "over50": 0, "over100": 0}
    s = sorted(vals)
    n = len(s)
    pick = lambda p: round(s[min(n - 1, int(p * (n - 1)))], 2)
    p50 = pick(0.50)
    return {
        "samples": n,
        "p50": p50,
        "p95": pick(0.95),
        "p99": pick(0.99),
        "medianFps": round(1000.0 / max(1.0, p50), 1),
        "over50": sum(1 for v in vals if v > 50.0),
        "over100": sum(1 for v in vals if v > 100.0),
    }


async def run_trial(graphics: str, style: str, width: int, height: int, frames_steady: int = 28):
    port = 4191
    cdp_port = 9281
    prof = os.path.join(tempfile.gettempdir(), "nz_prof_bench")
    shutil.rmtree(prof, ignore_errors=True)
    os.makedirs(prof, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    proc = subprocess.Popen([
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        f"--remote-debugging-port={cdp_port}", f"--user-data-dir={prof}",
        "--headless=new", "--disable-gpu-sandbox", "--ignore-gpu-blocklist",
        "--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader", f"--window-size={width},{height}",
        "--no-first-run", "--no-default-browser-check", "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        ws_url = None
        for _ in range(40):
            try:
                d = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json/list", timeout=1).read())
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
            seed = f"localStorage.setItem('nacht_zero_settings_v1', JSON.stringify({{graphics:'{graphics}',visualStyle:'{style}',mapId:'depot',difficulty:'recruit'}})); window.__ERR=[]; window.addEventListener('error',e=>window.__ERR.push(String(e.message||e)));"
            await call("Page.addScriptToEvaluateOnNewDocument", {"source": seed})

            t0 = time.perf_counter()
            await call("Page.navigate", {"url": f"http://127.0.0.1:{port}/"})
            ready = False
            for _ in range(120):
                await asyncio.sleep(0.25)
                ok = await ev("Boolean(window.__NZ_DEV__?.diagnostics?.().ready)")
                if ok:
                    ready = True
                    break
            cold_ms = round((time.perf_counter() - t0) * 1000, 1)

            t_click = time.perf_counter()
            await ev("document.getElementById('btn-deploy').click()")
            for _ in range(80):
                await asyncio.sleep(0.1)
                ph = await ev("window.__NACHT_ZERO__?.().phase")
                if ph == "playing":
                    break
            click_to_play_ms = round((time.perf_counter() - t_click) * 1000, 1)

            # Warmup frames
            await ev("new Promise(r=>{let c=0;const f=()=>{if(++c>=5)r();else requestAnimationFrame(f);};requestAnimationFrame(f);})")
            await ev("window.__NZ_DEV__.openAllDoors(); window.__NZ_DEV__.setPower(true);")

            async def sample_frames(n: int, route_js: str = ""):
                if route_js:
                    await ev(route_js)
                js = f"""new Promise(resolve => {{
                  const dts = [];
                  let last = performance.now();
                  let i = 0;
                  const step = (now) => {{
                    dts.push(now - last);
                    last = now;
                    i++;
                    if (i === 7) window.__NZ_DEV__?.teleport(-5.75, 1.5, 0.0, -0.04);
                    if (i === 14) window.__NZ_DEV__?.teleport(0.0, -2.0, 0.08, -0.06);
                    if (i === 21) window.__NZ_DEV__?.teleport(0.0, -10.8, 0.0, -0.04);
                    if (i >= {n}) {{
                      const st = window.__NZ_DEV__?.stats() || {{}};
                      const c = document.querySelector('canvas');
                      resolve(JSON.stringify({{dts: dts.slice(2), stats: st, res: [c?.width||0, c?.height||0]}}));
                    }} else {{
                      requestAnimationFrame(step);
                    }}
                  }};
                  requestAnimationFrame(step);
                }})"""
                raw = await ev(js)
                obj = json.loads(raw)
                return {**percentiles(obj["dts"]), "stats": obj["stats"], "internalRes": obj["res"]}

            # 1) Normal route (production settings)
            normal = await sample_frames(frames_steady)

            # 2) Controlled isolation: Post-FX OFF
            await ev("window.__NZ_DEV__.setPostFx(false); window.__NZ_DEV__.teleport(0.0, 6.2, 0.0, 0.0);")
            postfx_off = await sample_frames(12)
            await ev("window.__NZ_DEV__.setPostFx(true);")

            # 3) Round-5 Fog + Blind Stalkers + Horde
            await ev("window.__NZ_DEV__.setRound(5); window.__NZ_DEV__.teleport(0.0, 5.5, 0.0, -0.04); for (let i=0;i<6;i++) window.__NZ_DEV__.spawn(i%2===0?'hound':'walker', (i-2.5)*1.2, -1.0 - i*0.6);")
            horde = await sample_frames(14)

            err = await ev("JSON.stringify(window.__ERR)")
            gpu_info = await ev("""(()=>{const c=document.querySelector('canvas'); const gl=c?.getContext('webgl2')||c?.getContext('webgl'); if(!gl) return 'unknown'; const ext=gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);})()""")

            return {
                "graphics": graphics,
                "style": style,
                "viewport": [width, height],
                "renderer": gpu_info,
                "ready": ready,
                "coldReadyMs": cold_ms,
                "clickToPlayMs": click_to_play_ms,
                "normalRoute": normal,
                "postFxOff": postfx_off,
                "round5Horde": horde,
                "errors": json.loads(err or "[]"),
            }
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=4)
        except Exception:
            proc.kill()
        srv.shutdown()
        shutil.rmtree(prof, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--label", default="run")
    ap.add_argument("--graphics", default="high")
    ap.add_argument("--style", default="modern")
    ap.add_argument("--width", type=int, default=1280)
    ap.add_argument("--height", type=int, default=720)
    ap.add_argument("--out", default="")
    args = ap.parse_args()

    res = asyncio.run(run_trial(args.graphics, args.style, args.width, args.height))
    res["label"] = args.label
    print(json.dumps(res, indent=2), flush=True)
    if args.out:
        os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(res, f, indent=2)


if __name__ == "__main__":
    main()
