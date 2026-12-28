# NACHT ZERO — BLACK VEIL: Known Limitations & Unverified Items

1. **Draw-call budget targets not yet fully met on all views:**
   - Low preset dropped `461 → 260` (Host) and `459 → 275` (Client), still above the aspirational `≤ 180` Low target because each loaded CC0 GLB prop instance renders individually in `WorldDetail.ts`.
   - High preset interior/yard views run `249–398` total calls (including N8AO + shadow + Bloom + FX), while full-map spawn vistas (`04_spawn_forward: 938`, `33_flashlight_off: 1,024`) exceed `≤ 350`.
   - Further reduction would require instancing/merging repeated GLB props (`prop_barrel`, `prop_mil_crate`, `prop_barrier`, `prop_ammo_box`, `prop_shelves`) and reducing `shadow.castShadow` count or skipping off-axis props on Low/Medium.
2. **Hardware FPS NOT measured:**
   - All frame counts (`20–22 FPS` High, `60 FPS` Low) come from **headless Chrome SwiftShader** software rendering — **NOT** an AMD Ryzen 7 8840HS / Radeon 780M physical GPU.
3. **Unverified runtime areas:**
   - Live Web Audio / Resonance Audio perceived loudness, spatial balance, and occlusion (`NOT VERIFIED` in headless runs).
   - Host disconnect transition timing in `coop_smoke.py` (`AFTER_HOST_DISCONNECT` polled while `phase` was still `"playing"`).
   - Video clips / frame-by-frame motion smoothing, mobile touch layout after Black Veil zone edits, and Round 10+/15+ high-density horde stress testing.
4. **Deferred Black Veil items:**
   - `BV-08`: Staged 2.4s power restoration sequence not implemented (instant power toggle retained).
   - `BV-09`: `rifle_2.glb` (`2.2 MB`) and multi-material zombie meshes (`zombie_worker`: 15 mats) unchanged because Blender is not installed in PATH and destructive remapping risks breaking rigs/optics.
5. **Visual nitpicks observed:**
   - On `05_spawn_reverse.png`, the `QUARANTINE` plate sits close to the top viewport edge at spawn eye-level (`y: 4.9`) and `ROUND 1` HUD banner briefly overlays `ASHEN DEPOT` during wave start.
   - `prop_floodlight.glb` is a 4-tripod row asset with 6 primitives/5 meshes (`499 KB`).
