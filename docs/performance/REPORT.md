# NACHT ZERO — Everyday Laptop Performance Report

- **Date:** 2026-12-28
- **Base commit:** `fe92747` (`main`, uncommitted local changes — **NOT pushed or deployed**)
- **Three.js version:** `^0.172.0`
- **Renderer tested:** `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` — **CPU software WebGL**, NOT physical AMD Radeon 780M or Intel UHD hardware!
- **Viewport / internal res:** `1280×720` browser window, `1258×566` internal canvas (`modern` style)
- **Repeatable benchmark command:**
  ```bash
  python tools/qa/bench-perf.py --label run --graphics auto --style modern --out docs/performance/bench_run.json
  ```

## Top 3 Measured Bottlenecks
1. **Default `graphics: 'high'` for first-time visitors (`src/game/constants.ts:395`):** Every new visitor on an integrated laptop immediately launched `EffectComposer (HalfFloatType)` + **`N8AOPostPass`** + `BloomEffect` + `Vignette` + `Noise` + `ChromaticAberration` + `ToneMapping` + full `PCFSoftShadowMap` at up to `2×` DPR.
2. **Every-frame static directional shadow re-rendering (`src/game/GameEngine.ts`):** `renderer.shadowMap.autoUpdate` defaulted to `true`, forcing the non-moving moon directional light to re-render the entire scene into `1024×1024` depth every single frame (+112k–210k extra triangles/frame).
3. **Zero long-term HTTP caching on Vercel static assets (`vercel.json` missing):** Live headers returned `Cache-Control: public, max-age=0, must-revalidate` for all `.glb` and `.ogg` files (verified read-only via `HEAD`).

## Fixes Implemented (Local)
- **Adaptive `Auto` quality governor (`src/game/AutoQuality.ts`):** New default (`graphics: 'auto'`, `frameCap: '60'`) preserving explicit saved `'low' | 'medium' | 'high'` choices. Starts conservatively at `medium` (Balanced — zero `N8AO`, zero full shadow pass) with an aspect-preserving `1280×720` pixel budget (`1080p → 900p → 720p → 600p → 540p`). Uses 2s rolling windows (2 consecutive overloaded windows drop 1 step; ≥ 15s sustained headroom raises 1 step with immediate rollback + 30s lockout). Ignores hidden tabs, loading, resizing, and shader warm-up.
- **Settings UI (`index.html`, `src/ui/HudController.ts`, `src/game/storage.ts`):** Added `Auto (Recommended)`, `Frame Rate Cap (30 / 60 / Uncapped)`, and `Reset to Auto` button. Game simulation speed remains frame-rate-independent via clamped `dt`.
- **Cached static moon shadows (`src/game/GameEngine.ts`):** Set `renderer.shadowMap.autoUpdate = false`; refreshes on map load, quality/style change, and every `1.2s` during active combat instead of every single frame.
- **DPR & antialias sanity:** Disabled useless WebGL context `antialias` when rendering through `EffectComposer` (kept on `'low'` forward bypass); capped `high` DPR at `1.5×`, `medium` at `1.25×`.
- **WebGL context-loss recovery (`src/game/GameEngine.ts`):** Added `webglcontextlost` / `webglcontextrestored` handlers with an actionable reload alert overlay instead of a frozen black canvas.
- **Vercel caching headers (`vercel.json`):** Content-hashed `/assets/*` → `public, max-age=31536000, immutable`; `/models/*`, `/textures/*`, `/audio/*` → `public, max-age=86400, stale-while-revalidate=604800`; `*.html` → `public, max-age=0, must-revalidate`. (Not yet deployed — verify post-deploy.)

## Measured Results (SwiftShader Software WebGL — Before vs After)

### A) Isolated Engineering Comparison (`high` vs `high`, identical `1258×566` res)
| Scenario | Before (`fe92747` high) | After (`high`) | Delta |
|---|---:|---:|---:|
| Cold ready (`coldReadyMs`) | `24,275.3 ms` | **`17,871.8 ms`** | **−26.4%** |
| Click to playable (`clickToPlayMs`) | `17,566.7 ms` | **`7,229.4 ms`** | **−58.8%** |
| Normal route calls / tris | `364` / `197,275` | **`270` / `85,285`** | **−25.8% calls / −56.8% tris** |
| Normal route `p95` / `p99` | `3,774.9` / `4,087.9 ms` | **`3,614.6` / `3,920.9 ms`** | **−4.2% / −4.1%** |
| Post-FX off calls / tris / `p95` | `733` / `561,416` / `4,685.6 ms` | **`634` / `450,196` / `3,336.6 ms`** | **−13.5% / −19.8% / −28.8%** |
| Round-5 horde calls / tris | `1,003` / `859,082` | **`855` / `648,553`** | **−14.8% calls / −24.5% tris** |
| Unhandled errors | `0` | **`0`** | Clean |

### B) First-Time Visitor Experience (`high` old default vs `auto` new default)
| Scenario | Before (`high` default) | After (`auto` default) | Target | Evidence / Limitation |
|---|---:|---:|---|---|
| Cold click to playable | `24,275 ms` + `17,567 ms` | **`12,060 ms` + `665 ms`** | Fast | **−50.3% load / −96.2% start** (SwiftShader local) |
| Warm click to playable | NOT MEASURED | NOT MEASURED | Fast | `vercel.json` not yet deployed |
| Normal combat `p50` / `p95` / `p99` | `2,134` / `3,775` / `4,088 ms` (`364` calls) | **`1,912` / `2,044` / `2,148 ms`** (`182` calls) | `16.7 ms` (60 FPS on 780M) | **−50.0% calls, −45.9% p95**; SwiftShader CPU only |
| Horde / Round-5 `p50` / `p95` | `3,991` / `4,547 ms` (`1,003` calls, `859k` tris) | **`2,176` / `4,164 ms`** (`715` calls, `647k` tris) | `16.7–33.3 ms` | **−45.5% p50, −28.7% calls**; SwiftShader CPU only |
| Frames > 50 / 100 ms per min | 24/24 (SwiftShader) | 24/24 (SwiftShader) | Near 0 on hardware | Software WebGL exceeds 50 ms every frame |
| Host / client frame pacing | `260` / `275` Low calls (earlier) | NOT RE-RUN on Auto | ≤ 180 Low | Run `coop_smoke.py` after deploy |
| Memory after 5 restarts | NOT MEASURED | NOT MEASURED | Flat trend | Requires 15-min physical laptop session |

## Verification Status
- `npm run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
- `npm test` (`vitest run`): **PASS** (`5/5` files, **`40/40` tests**, incl. new `tests/auto_quality.test.ts` with 6 tests)
- `npm run build`: **PASS** (`dist/assets/index-CW5Wfucg.js`, `4.60s`)
- `bench-perf.py` (before high / after high / after auto): **PASS** (`errors: []` on all 3 runs; raw JSONs saved alongside this report)

## Remaining Limitations & Post-Deploy Checks
- **Physical Radeon 780M & Intel UHD hardware NOT tested** in this environment.
- **Optimized `vercel.json` caching headers NOT deployed yet** — after pushing, verify `curl -I https://nacht-zero.vercel.app/models/rifle_2.glb` returns `max-age=86400, stale-while-revalidate=604800` and `/assets/index-*.js` returns `max-age=31536000, immutable`.
- Wide full-map vistas in `round5Horde` still render `715` calls on `Auto` (`medium`) / `855` on `high` due to un-instanced repeated props and multi-material zombie rigs (`zombie_worker`: 15 mats).
- **1-click local hardware check on your own laptop:** run `npm run preview` (or open the live site once deployed), open DevTools Console, and run `window.__NZ_DEV__?.stats()` or `window.__NACHT_ZERO__()` while playing Round 1 and Round 5 to capture true Radeon 780M FPS and draw calls.
