# NACHT ZERO — BLACK VEIL: Final Report

- **Date:** 2026-12-28
- **Base commit:** `7a15e86` (`main`, uncommitted local changes — **NOT pushed**)
- **Test environment:** Windows 11, headless Chrome (`SwiftShader` software WebGL — **NOT** Radeon 780M hardware FPS).

## Summary of Changes
1. **8-Zone Interconnected `ASHEN DEPOT` (`src/world/MapData.ts`, `src/world/WorldDetail.ts`, `src/world/MapBuilder.ts`):**
   - Split depot interior into `LOADING BAY 04` (evacuation queue stanchions), `QUARANTINE WARD` (surgical-green floor, wired-glass observation partition, `prop_hospital_bed`, `prop_wheelchair`, grounded `prop_med_box`), `DISPATCH OFFICE` (cream-slate floor, wired-glass partition, `prop_office_desk`, `prop_radio`, `prop_filing_cabinet`, CRT alert terminal), `GENERATOR HALL` (`prop_generator`, `prop_welding_cart`, disconnect cabinet).
   - Replaced solid freight boxcar collider with **hollow walk-through `CONTAINMENT BOXCAR`** (split colliders, `2.8m` open sliding doorways, interior amber bulkhead lamp, `InstancedMesh` ribs & wheel bogies, ballast bed, semaphore mast).
   - Added East `MAINTENANCE TUNNEL` (overhead pipes, divider wall, `SPD` flank) and `CONTAINMENT CHAMBER` (brutalist concrete lintel & baffle wing walls framing `FORGE Mk-II`).
   - Repositioned `QUARANTINE` sign above `ASHEN DEPOT` sign, removed overlapping indoor wood crates (and matching `crateSpots` colliders), cleared `prop_floodlight` from the west gantry leg, and grounded Ward barrels/med box and Dispatch ammo box.
2. **Real Contextual Horror Apparition (`src/game/HorrorDirector.ts`, `src/game/GameEngine.ts`):**
   - Replaced the dead `window_silhouette` stub with a real rigged GLB `apparitionRig` (cloned `walker` zombie, cold rim-lit emissive tint) positioned behind windows or inside the open Containment Boxcar doorway.
   - Added optional `forceSlot?: number` on `HorrorDirector.trigger()` and local-only `window.__NZ_DEV__.triggerEvent(kind, slotIndex?)`.
3. **Creature Diagnostics & Animation Polish (`src/game/AssetLibrary.ts`, `src/game/ZombieModels.ts`, `src/game/GameEngine.ts`):**
   - Added `AssetLibrary.getDiagnostics()` (`failedUrls`, `pendingWarm`, `operatorLoaded`, `weaponKeys`, `zombieClips`).
   - Randomized looping animation start phases, weighted yaw turning, and distance-throttled mixer updates (`>15m` updates every 2nd frame).
4. **Menu Framing, Telemetry Fix & Static Geometry Batching (`src/styles/main.css`, `src/render/RenderPipeline.ts`, `src/world/WorldDetail.ts`, `src/world/MapBuilder.ts`):**
   - Tightened menu overlay typography/spacing with `vh`-aware `clamp()` so the full title, nav, `ZONE`, and `MODE` rows fit at `1280×720`.
   - Set `renderer.info.autoReset = false` with explicit `renderer.info.reset()` at the start of `RenderPipeline.render()` so `lastRenderCalls` / `lastTriangles` report exact real totals under `EffectComposer`.
   - Added `batchStaticMeshes()` (`mergeGeometries`) for static opaque non-interactive meshes sharing the same material and shadow flags, keeping doors, window boards, mystery box, Pack-a-Punch, power switch, trap, and `bulletMeshes` intact.
   - Converted hanging chains and outer fence posts to `InstancedMesh`.
5. **Local-Only Visual QA Harness (`window.__NZ_DEV__`):**
   - Strictly gated to `import.meta.env.DEV` / `127.0.0.1` / `localhost`.

## Verification Results
| Check | Status | Observed Output |
|---|---|---|
| `npm run typecheck` (`tsc --noEmit`) | **PASS** | Exit 0 (0 errors) |
| `npm test` (`vitest run`) | **PASS** | `3/3` files, `28/28` tests (`horror.test.ts` 5, `coop.test.ts` 8, `core.test.ts` 15) in `1.40s` |
| `npm run build` (`tsc --noEmit && vite build`) | **PASS** | Built in `5.04s` (`dist/assets/index-DWNmhyMj.js`) |
| `capture_bv.py` (17 High/PS2 PNGs) | **PASS** | `ERR: []`, `failedUrls: []`, `pendingWarm: 0`, all 13 zombie GLBs + clips loaded |
| `verify_ward_dispatch.py` (grounded props) | **PASS** | `ERR: []`, both rooms visually inspected |
| `coop_smoke.py` (MQTT-over-WSS dual browser) | **PASS** | Squad `4XJY4` `(2/4)` synced, `playing` / `round: 1`, `err: []` |
| Host disconnect graceful exit | **NOT VERIFIED** | Short smoke poll captured `AFTER_HOST_DISCONNECT: {"phase":"playing","banner":"JOINED ROUND 1","err":[]}` before grace timeout elapsed |
| Live audio listening | **NOT VERIFIED** | Headless Chrome captures do not evaluate perceived acoustic mix |
| Radeon 780M hardware FPS | **NOT VERIFIED** | Only headless SwiftShader software WebGL was available |
| Production deploy / GitHub push | **NOT RUN** | Held local per deployment gate awaiting user authorization |

## Measured Before / After (SwiftShader Software WebGL)
| Metric | Before (`7a15e86`) | After (`BLACK VEIL`) | Delta |
|---|---|---|---|
| Low preset draw calls (Host, `coop_smoke.py`) | `461` | `260` | **−43.6%** |
| Low preset triangles (Host, `coop_smoke.py`) | `69,894` | `21,707` | **−68.9%** |
| Low preset draw calls (Client, `coop_smoke.py`) | `459` | `275` | **−40.1%** |
| Low preset triangles (Client, `coop_smoke.py`) | `69,834` | `51,104` | **−26.8%** |
| High preset, Post-FX disabled (`46_postprocessing_disabled`) | `1,082` calls (`393` geos) | `830` calls (`307` geos) | **−23.3% calls / −21.9% geos** |
| High preset interior/yard views (with N8AO + Bloom + shadow) | N/A (`calls: 1` bug) | `249–398` calls (`05_spawn_reverse: 249`, `21_containment_chamber: 313`, `41_ps2_mode: 351`, `19_boxcar_interior: 359`, `18_boxcar_exterior: 378`, `08_dispatch_office: 379`, `10_quarantine_ward: 382`, `20_maintenance_tunnel: 395`, `15_switchyard_overview: 398`) | Fixed telemetry |
| High preset full-map vista (`04_spawn_forward`) | N/A (`calls: 1` bug) | `938` calls / `621,687` tris | Includes shadow + N8AO + all bay/yard props |

## Evidence Files
All 17 verified PNG screenshots live under `artifacts/black-veil/after/` (temporary `_chrome_prof` removed):
`01_main_menu`, `04_spawn_forward`, `05_spawn_reverse`, `08_dispatch_office`, `10_quarantine_ward`, `12_power_hall`, `15_switchyard_overview`, `18_boxcar_exterior`, `19_boxcar_interior`, `20_maintenance_tunnel`, `21_containment_chamber`, `26_zombie_and_hound`, `32_round_five_fog`, `33_flashlight_off`, `35_horror_event_apparition`, `41_ps2_mode`, `46_postprocessing_disabled`.
