# NACHT ZERO — PROJECT DREADNOUGHT: Implementation Matrix

Strict status vocabulary per `NACHT_ZERO_DREADNOUGHT.md` Section 21.

| Requirement | Status | Evidence / Notes |
|---|---|---|
| Local recoverable Git checkpoint (`dreadnought-baseline`) | **IMPLEMENTED AND VERIFIED** | Branch `dreadnought-baseline` created at `ff6548e` |
| Portable Blender 4.2.9 LTS & asset scripts (`tools/assets/`, `tools/blender/`, `tools/qa/`) | **IMPLEMENTED AND VERIFIED** | Official Blender 4.2.9 LTS running locally; `inspect-assets.py`, `validate-assets.py`, `analyze-materials.py`, `generate_kit.py`, `capture-dreadnought.py`, `record-gameplay.py`, `test-host-disconnect.py` all executed cleanly |
| Original beveled architectural/railway/medical GLB kit | **IMPLEMENTED AND VERIFIED** | 5 upright material-joined GLBs exported (`0.56 MB` total, `11,472` tris), 49/49 GLBs valid |
| Weapon GLB optimization (`rifle_2.glb` 2.2 MB issue) | **IMPLEMENTED AND VERIFIED** | All 7 weapon GLBs resized/WebP-compressed: **7.90 MB → 3.08 MB (−61.1%)**; `rifle_2.glb` `2,205.6 KB → 541.7 KB` |
| Quarantine Ward benchmark (decon arch, curtains, vent fan, floor transitions) | **IMPLEMENTED AND VERIFIED** | Visually verified in `ward_entrance_decon_arch`, `ward_interior_curtains`, `ward_flashlight_off`, `ward_postfx_off` |
| Multi-wing expansion (Security Screening, Signal Tower, Railway Workshop) | **NOT IMPLEMENTED** | Existing 8-zone footprint retained; not artificially padded |
| Genuine enemy animation controller + Blind Stalker sensory posture | **IMPLEMENTED AND VERIFIED** | `ZombieAnimController.ts` integrated in `GameEngine.ts`, tested in `tests/dreadnought.test.ts` (4/4 PASS), Blind Stalker / Brute / Crawler close-ups captured |
| All 13 zombie 4-angle turntables + material atlasing (`zombie_worker` 15 mats) | **NOT IMPLEMENTED** | Material names audited (`analyze-materials.py`); bone/skin weights preserved untouched |
| All 9 individual weapon ADS/reload captures + rigged FPS hand overhaul | **PARTIALLY IMPLEMENTED** | Optimization complete; `IRONHAND M11` verified in all Dreadnought frames; 9-weapon showcase suite deferred |
| Staged 2.4s power restoration sequence | **IMPLEMENTED AND VERIFIED** | Implemented in `GameEngine.ts` + `AudioEngine.ts`; `power_sequence_engaging` → `power_hall_transformer` verified |
| Offline baked lightmaps / AO atlases | **NOT IMPLEMENTED** | Dynamic lighting + N8AO + post-FX-off readability verified (`326` calls) |
| Contextual horror `TensionModel` + 12-entry `EventRegistry` | **IMPLEMENTED BUT PARTIALLY VERIFIED** | Unit-tested (`4/4 PASS`); `window_apparition` with isolated cloned transparent materials visually verified (`horror_apparition_isolated.png`); other 9 visual scripts not individually recorded |
| 8-zone Resonance Audio profiles + spatial horror/power cues | **IMPLEMENTED BUT UNVERIFIED** | Code compiled cleanly in `AudioEngine.ts`; **live listening NOT POSSIBLE in headless Chrome** |
| Abrupt multiplayer host-disconnect recovery (`2s` HB / `7s` watchdog) | **IMPLEMENTED AND VERIFIED** | `test-host-disconnect.py` killed host Chrome process → client returned cleanly to `phase: "menu"` at **+1s** with `err: []` |
| Real browser MP4 gameplay walkthrough recording | **IMPLEMENTED BUT PARTIALLY VERIFIED** | Saved `docs/dreadnought/media/walkthrough_clip.mp4` (`56` frames, `1,015,883` bytes, real live Chrome CDP + OpenCV); covers short scripted walkthrough, not all 8 multi-minute clips |
| Low ≤180 / High ≤350 draw-call targets & Radeon 780M hardware FPS | **PARTIALLY IMPLEMENTED** | `ward_postfx_off`: `326` calls (under 350!); Low: `270` calls; High full vistas: `811–1,037`; **physical Radeon 780M FPS NOT VERIFIED** |
| Production deploy / GitHub push | **BLOCKED** | Explicitly prohibited until user authorizes push |
