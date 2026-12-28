# NACHT ZERO — BLACK VEIL: Honest Quality Scorecard

Scores reflect **only verified evidence** from `artifacts/black-veil/after/`, automated tests, and source code audits (not aspirational claims).

| Category | Score | Basis / Gap |
|---|---|---|
| Level Architecture & Zoning | **8.5 / 10** | 8 named interconnected zones, hollow walk-through Containment Boxcar framing `FORGE Mk-II`, wired-glass partitions, queue stanchions, Maintenance Tunnel. Minus: exterior perimeter walls still lean on simple silhouettes in fog. |
| Props & Material Storytelling | **8.0 / 10** | 23 CC0 Poly Haven GLBs grounded with zero floating/overlapping defects verified in `10_quarantine_ward`, `08_dispatch_office`, `12_power_hall`, `15_switchyard_overview`; zone-distinct floor palettes & CRT terminal. Minus: `prop_floodlight` row geometry slightly broad; some shelf props remain sparse. |
| Lighting, Atmosphere & Post-FX | **8.5 / 10** | Reads cleanly with flashlight OFF (`33_flashlight_off`) and Post-FX OFF (`46_postprocessing_disabled`); PS2 mode verified (`41_ps2_mode`); Round-5 3× fog looks dramatic (`32_round_five_fog`). Minus: subtle dark corners on Switchyard outskirts. |
| Creature Visuals & Apparition | **8.5 / 10** | All 13 rigged zombie GLBs + clips verified loaded (`failedUrls: []`), grounded `walker` + terrifying pale `hound` (`26_zombie_and_hound`), real rigged GLB `apparitionRig` inside boxcar doorway (`35_horror_event_apparition`), randomized phases & weighted turning. Minus: multi-material counts (`12–15` mats on 3 models) unmerged. |
| UI & Main Menu Framing | **9.0 / 10** | `01_main_menu` frames full wordmark, buttons, `ZONE`, and `MODE` cleanly at `1280×720`; HUD clean & institutional. Minus: brief `ROUND 1` banner overlap on spawn-reverse wall sign during wave start. |
| Performance & Optimization | **6.5 / 10** | Strong measured wins: Low calls **−43.6%** (`461 → 260`), Post-FX-off High calls **−23.3%** (`1,082 → 830`), real `EffectComposer` telemetry restored. Minus: still above `≤ 180` Low / `≤ 350` full-vista High targets; no Radeon 780M hardware benchmark yet. |
| Verification & Stability | **8.0 / 10** | `typecheck` PASS, `vitest` **28/28 PASS**, `build` PASS, 17 PNGs captured (`ERR: []`), dual-browser MQTT co-op synced (`err: []`). Minus: live audio, hardware FPS, video motion, and delayed host-disconnect transition remain `NOT VERIFIED`. |
| **Overall (Evidence-Weighted)** | **8.1 / 10** | Substantial, verified transformation over `7a15e86` with remaining draw-call headroom and hardware/audio checks documented honestly. |
