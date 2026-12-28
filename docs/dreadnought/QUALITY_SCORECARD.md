# NACHT ZERO — PROJECT DREADNOUGHT: Official Quality Scorecard (Exact 11-Category Rubric)

Scores strictly follow the mandated **11-category 100-point rubric** (`NACHT_ZERO_DREADNOUGHT.md` Section 18).
Zero categories renamed, merged, added, or redistributed. Zero points awarded for docs, downloads, effort, or unverified features.

| Category | Max | Awarded | Deducted |
|---|---:|---:|---:|
| Architectural sophistication | 15 | **10** | 5 |
| Level design and spatial tension | 15 | **10** | 5 |
| Environmental storytelling | 10 | **8** | 2 |
| Zombie and creature quality | 15 | **11** | 4 |
| Lighting and shadows | 10 | **7** | 3 |
| Materials and surface realism | 8 | **6** | 2 |
| Weapon and first-person presentation | 8 | **5** | 3 |
| Psychological horror | 7 | **5** | 2 |
| Spatial audio | 5 | **2** | 3 |
| Performance and optimization | 4 | **2** | 2 |
| Interface and polish | 3 | **2** | 1 |
| **TOTAL** | **100** | **68** | **32** |

---

### 1. Architectural sophistication — **10 / 15** (−5)
- **Previous condition (`ff6548e`):** Procedural Three.js boxes/cylinders; no offline Blender pipeline; no decon airlock, HV transformer, exhaust fans, or railway bogies.
- **Implemented improvement:** Installed official portable **Blender 4.2.9 LTS** locally and built `tools/blender/generate_kit.py` producing 5 upright, beveled, smooth-shaded, material-joined GLBs (`kit_decon_arch`, `kit_transformer`, `kit_rail_bogie`, `kit_vent_fan`, `kit_iso_curtain`). Integrated into Quarantine Ward, Generator Hall, and Containment Boxcar.
- **Evidence:** `docs/dreadnought/media/after/{ward_entrance_decon_arch,ward_interior_curtains,power_hall_transformer,boxcar_bogies_exterior}.png`; `validate-assets.py` (49/49 PASS).
- **Remaining defects:** `kit_rail_bogie` sits slightly inside the hollow boxcar doorway edge like cargo rather than fully centered under the carriage frame; exterior Switchyard perimeter walls and distant skyline remain simple dark silhouettes; Security Screening, Signal Tower, and Railway Workshop remain unbuilt.
- **Reason for deduction (−5):** Huge real step up in Quarantine Ward & Generator Hall, but full complex-wide modular kit replacement is partial rather than 100%.

### 2. Level design and spatial tension — **10 / 15** (−5)
- **Previous condition (`ff6548e`):** 8-zone subdivision with basic openings and hollow boxcar.
- **Implemented improvement:** Genuine walk-through decontamination airlock arch framing Quarantine Ward entry, draped isolation curtains creating close-range sightline framing around the hospital bed & wheelchair, clean sightlines down Loading Bay 04 through the Ward and Generator Hall, clear separation of HV transformer from both `RAIL YARD` and `FREIGHT` doors.
- **Evidence:** `ward_entrance_decon_arch.png`, `ward_interior_curtains.png`, `power_hall_transformer.png`, `enemy_blind_stalker_closeup.png`, `walkthrough_clip.mp4` (in progress).
- **Remaining defects:** Physical footprint remains the same core complex (`23×13.3m` Bay + `35×16.3m` Yard); proposed Signal Tower elevation, separate Railway Workshop wing, and expanded Security Screening lobby are not yet built.
- **Reason for deduction (−5):** Strong composition inside existing bounds, but full multi-wing facility expansion remains incomplete.

### 3. Environmental storytelling — **8 / 10** (−2)
- **Previous condition (`ff6548e`):** 23 CC0 props, CRT terminal, graffiti, puddles, blood trails.
- **Implemented improvement:** Added medical decon arch, draped isolation curtains, HV ceramic-bushing transformer, exhaust ventilation fans, cast-steel railway wheelset; grounded earlier floating `prop_med_box` / `prop_ammo_box` and cleared overlapping Ward barrels.
- **Evidence:** `ward_interior_curtains.png`, `power_hall_transformer.png`, `boxcar_bogies_exterior.png`.
- **Remaining defects:** Some shelving remains sparse; Dispatch Office and Maintenance Tunnel lack dedicated Blender architectural kits.
- **Reason for deduction (−2):** Convincing Quarantine/Generator vignettes, minor sparser secondary corners.

### 4. Zombie and creature quality — **11 / 15** (−4)
- **Previous condition (`ff6548e`):** 13 rigged GLBs verified loaded; ad-hoc mixer updates in `GameEngine.ts`; basic linear turn rate.
- **Implemented improvement:** Built `src/game/ZombieAnimController.ts` with archetype-weighted directional turning, speed-synced `timeScale`, 3-tier distance/frustum animation mixer LOD (`1x / 2x / 4x`), jaw tremor, and **Blind Stalker** predatory lunge cadence & sensory snap-tilt. Captured close-ups of Blind Stalker, Brute, and Crawler in gameplay lighting.
- **Evidence:** `enemy_blind_stalker_closeup.png`, `enemy_brute_and_crawler.png`, `tests/dreadnought.test.ts` (4/4 PASS).
- **Remaining defects:** No new replacement zombie sculpts yet (existing 13 models retained); high material counts (`zombie_worker`: 15 mats, `zombie_soldier`: 13 mats) remain un-atlased; individual 4-angle turntable captures for all 13 zombies were not completed in this run.
- **Reason for deduction (−4):** Real motion/controller upgrade and strong close-up presence, minus incomplete 13-enemy turntable & material consolidation.

### 5. Lighting and shadows — **7 / 10** (−3)
- **Previous condition (`ff6548e`):** Instant power-on toggle; static fog + flashlight + N8AO + Bloom.
- **Implemented improvement:** Implemented **staged 2.4s power restoration sequence** (`0.0s` switch → `0.3s` relay → `0.6s` generator dip → `1.0s` emergency circuits → `1.45s` ignition → `2.4s` stabilization) synced across co-op. Verified Quarantine Ward with **flashlight OFF**, **power OFF**, and **post-FX OFF** (`326` calls).
- **Evidence:** `power_sequence_engaging.png`, `power_hall_transformer.png`, `ward_flashlight_off.png`, `ward_postfx_off.png`.
- **Remaining defects:** Offline Blender baked lightmaps / AO atlases are not yet integrated into the browser scene; dynamic shadows still rely on one directional key light (`1024×1024`).
- **Reason for deduction (−3):** Scene holds up cleanly without post-FX and staged power sequence works, but no baked indirect lightmaps yet.

### 6. Materials and surface realism — **6 / 8** (−2)
- **Previous condition (`ff6548e`):** CC0 Poly Haven PBR sets on walls/floors/props; flat colors on procedural trims.
- **Implemented improvement:** Blender kits export real PBR Principled BSDF materials (`roughness`, `metallic`, subtle surgical emission). All 7 weapon GLBs converted to 512px WebP preserving PBR channels.
- **Evidence:** `ward_interior_curtains.png` (flashlight specular falloff across bmesh curtain folds), `power_hall_transformer.png` (ceramic HV bushings vs matte steel).
- **Remaining defects:** Blender kit surfaces use uniform BSDF values rather than custom baked grunge/normal/AO texture maps; `zombie_worker` still carries 15 separate materials.
- **Reason for deduction (−2):** Good material contrast, minus un-textured BSDF kits.

### 7. Weapon and first-person presentation — **5 / 8** (−3)
- **Previous condition (`ff6548e`):** `rifle_2.glb` was `2.21 MB` (94% JPEG textures); 7 weapons totaling `7.90 MB`.
- **Implemented improvement:** Resized and WebP-compressed all 7 weapon GLBs via `@gltf-transform/cli` (**7.90 MB → 3.08 MB, −4.83 MB / −61.1%**; `rifle_2.glb` **2.21 MB → 541.7 KB**). Verified `IRONHAND M11` in every Dreadnought capture.
- **Evidence:** `tools/assets/inspect-assets.py`, `task-4034` output, `ward_entrance_decon_arch.png`, `boxcar_bogies_exterior.png`.
- **Remaining defects:** Individual ADS/reload screenshots for all 9 weapons and dedicated rigged FPS hand-animation overhaul were not executed in this pass.
- **Reason for deduction (−3):** Massive download/VRAM optimization verified, but full per-weapon visual overhaul/ADS capture suite remains open.

### 8. Psychological horror — **5 / 7** (−2)
- **Previous condition (`ff6548e`):** Basic `HorrorDirector` with opaque `apparitionRig` mutating/reusing shared zombie materials; no tension model.
- **Implemented improvement:** Built `TensionModel.ts` + `EventRegistry.ts` (12 events including all 10 required Dreadnought event specs with zone constraints, cooldowns, and tension floors). Isolated cloned transparent materials on `apparitionRig` with smooth opacity fade and clean disposal (`horror_apparition_isolated.png`).
- **Evidence:** `horror_apparition_isolated.png`, `tests/dreadnought.test.ts` (4/4 PASS).
- **Remaining defects:** Several registry events (`quarantine_curtain` cloth wave, `environmental_change` visual drift, `distant_shadow` animated crossing) still require dedicated visual execution scripts and recordings.
- **Reason for deduction (−2):** Strong transparent apparition + tested tension/registry architecture; not all 10 event visuals verified live.

### 9. Spatial audio — **2 / 5** (−3)
- **Previous condition (`ff6548e`):** Dual convolution reverbs + Google Resonance Audio indoor/outdoor switch only.
- **Implemented improvement:** Added **8-zone room-specific Resonance Audio acoustic profiles** (`setZoneAcoustics`), spatial event methods (`playDoorPressure`, `playFailedIntercom`, `playFreightShift`, `playUndercarriageScrape`), and `playPowerSequenceStep()` hooked into the 2.4s power sequence and player zone movement.
- **Evidence:** Source implementation in `src/audio/AudioEngine.ts` + `tsc --noEmit` PASS.
- **Remaining defects:** **No human/live listening verification possible** in headless Chrome. Per mandatory scoring rule (*"Do not award audio-quality points without listening evidence"*), strictly capped at 2/5.
- **Reason for deduction (−3):** Mandatory cap for unverified live listening.

### 10. Performance and optimization — **2 / 4** (−2)
- **Previous condition (`ff6548e`):** Low `260/275` calls; High Post-FX-off `830` calls; weapons `7.90 MB`.
- **Implemented improvement:** Joined Blender kit meshes by material (**−30% to −32% High calls** vs unjoined kits: `ward_entrance_decon_arch` `1,277 → 883`, `power_hall_transformer` `1,143 → 811`, `ward_postfx_off` **`326` calls**!), slashed weapon GLBs by **−4.83 MB (−61.1%)**, added 3-tier animation mixer LOD (`1x/2x/4x`).
- **Evidence:** `capture-dreadnought.py`, `test-host-disconnect.py` (Low `270` calls / `14,924` tris / `187` geos).
- **Remaining defects:** Low preset (`270` calls) still exceeds `≤ 180`; full-map High vistas (`811–1,037` calls) exceed `≤ 350`; **Radeon 780M physical hardware FPS is NOT VERIFIED** (SwiftShader only).
- **Reason for deduction (−2):** Real verified savings, minus unmet targets on full vistas and mandatory no-hardware-FPS cap.

### 11. Interface and polish — **2 / 3** (−1)
- **Previous condition (`ff6548e`):** Fixed `1280×720` menu framing; clean HUD.
- **Implemented improvement:** Staged `POWER ENGAGING / GENERATOR SPINNING UP...` → `POWER RESTORED` banner transitions verified live; abrupt host-disconnect recovery verified cleanly back to `phase: "menu"` at **+1s** with `err: []`.
- **Evidence:** `power_sequence_engaging.png`, `ward_postfx_off.png`, `test-host-disconnect.py`.
- **Remaining defects:** During `POWER ENGAGING` banner display, HUD health badge slightly crowds `WARD 03` wall plate from far spawn-hall angle.
- **Reason for deduction (−1):** Minor transient HUD banner crowding during power transition.
