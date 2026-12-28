# NACHT ZERO — BLACK VEIL: Execution Tracker

| Phase | Focus | Status | Evidence / Notes |
|---|---|---|---|
| 0 | Forensic Audit & Baseline | **DONE** | `BASELINE_AUDIT.md`, `VISUAL_DEFECTS.md` (`BV-01..10`), 37-GLB baseline audited |
| 1 | Level Redesign (8-Zone Interconnected Complex) | **DONE** | `MapData.ts` + `WorldDetail.ts`: Loading Bay 04, Quarantine Ward, Dispatch Office, Generator Hall, Ashen Switchyard, **walk-through Containment Boxcar**, Maintenance Tunnel, Central Containment Chamber |
| 2 | Architectural & Geometry Reconstruction | **DONE** | Hollow twin-walled boxcar with open `2.8m` sliding cargo doors, wired-glass partitions, stanchion queue rails, railway semaphore, ballast bed, brutalist vault header framing `FORGE Mk-II`, `QUARANTINE` sign moved clear of `ASHEN DEPOT` |
| 3 | CC0 Institutional/Medical/Railway Props | **DONE** | 7 CC0 Poly Haven GLBs added (`ASSET_MANIFEST.md`, unused `1.16 MB` `prop_payphone.glb` deleted); overlapping indoor crates removed; floating `prop_med_box`/`prop_ammo_box` grounded at `y: 0`; `prop_floodlight` cleared west gantry leg |
| 4 | Creature Audit, Diagnostics & Anim State Machine | **DONE** | `AssetLibrary.getDiagnostics()` (`failedUrls: []`, `pendingWarm: 0`, all 13 zombie GLBs verified with clips), randomized loop start phases, weighted yaw turning, distance animation throttling (`>15m` every 2nd frame) |
| 5 | Lighting, Zone Palettes & QA Visual Integrity | **DONE** | Surgical-green Ward, cream-slate Dispatch, sodium Bay, cold Switchyard; verified `33_flashlight_off.png`, `46_postprocessing_disabled.png`, `41_ps2_mode.png` |
| 6 | Main Menu & Institutional Presentation | **DONE** | Fixed top/bottom clipping at `1280×720` in `main.css`; verified in `01_main_menu.png` |
| 7 | Real Contextual Horror Director | **DONE** | Replaced dead `void silhouetteSlot` stub with real rigged GLB `apparitionRig` driven by `HorrorDirector.state.silhouetteSlot`/`silhouetteAlpha`; optional explicit `forceSlot` for dev QA; verified in `32_round_five_fog.png` & `35_horror_event_apparition.png` |
| 8 | Static Geometry Batching, Telemetry Fix & Full QA | **DONE** | Fixed `renderer.info.autoReset = false` in `RenderPipeline.ts`; added `batchStaticMeshes()` (`mergeGeometries`) + `InstancedMesh` chains/fencing; Low draw calls dropped **461 → 260 (−43.6%)**, `46_postprocessing_disabled` dropped **1,082 → 830 (−23.3%)**; `typecheck` PASS, `vitest` **28/28 PASS**, `build` PASS, `coop_smoke.py` PASS (`err: []`), 17 QA PNGs captured (`ERR: []`) |

**Not implemented / deferred (honest scope):**
- Staged 2.4s power restoration sequence (`BV-08`): instant `powerOn` toggle remains intact.
- `rifle_2.glb` (`2.2 MB`) & multi-material zombie atlas merging (`BV-09`): left untouched to avoid breaking optics/rigging without Blender in PATH.
- Deployment Gate: **LOCAL ONLY — NOT pushed to GitHub or deployed to Vercel** until user authorizes it.
