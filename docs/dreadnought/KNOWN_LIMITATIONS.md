# NACHT ZERO — PROJECT DREADNOUGHT: Known Limitations

1. **Physical GPU benchmarks missing:** Only headless Chrome **SwiftShader** software WebGL is available in this environment. AMD Radeon 780M 1080p FPS (1% low, 95th/99th percentile frame time) has NOT been measured on real silicon.
2. **Draw-call targets not fully hit on wide full-map vistas:** `ward_postfx_off` hits `326` (≤ 350 target), while full-map High views (`811–1,037` calls) and Low preset (`270` vs `≤ 180`) still exceed target due to non-instanced CC0 props and multi-material zombie rigs (`zombie_worker`: 15 mats).
3. **Live perceived audio unverified:** 8-zone Google Resonance Audio profiles, spatial horror event cues, and staged 2.4s power audio are compiled and wired, but cannot be listened to in headless Chrome.
4. **Scope not completed in this pass:**
   - Expanded facility wings (`Security Screening`, `Signal Tower`, `Railway Workshop`).
   - Full 48-view + 13-enemy 4-angle turntable + 9-weapon ADS/reload capture matrices.
   - Multi-minute video clips for all 8 categories (short real browser walkthrough clip recorded instead).
   - Offline Blender baked lightmaps & zombie material texture atlasing.
5. **Minor visual note:** `kit_rail_bogie` renders inside the open floor of `CONTAINMENT BOXCAR` (reads like salvaged freight cargo) rather than tucked underneath an elevated frame.
