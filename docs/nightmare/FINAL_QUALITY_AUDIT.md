# NACHT ZERO — Project Nightmare: Final Quality Audit

Honest, evidence-backed evaluation against the 100-point Project Nightmare rubric. No points awarded without demonstrable code, test, or visual-inspection evidence.

| Category | Score | Weight | Evidence & Remaining Gap |
| :--- | ---: | ---: | :--- |
| Psychological horror | **11** | 15 | `18`-event `HorrorDirector` (`dead_silence`, `walking_knocks`, `hatch_rattle`, `partition_breath`, `rail_release`, `return_signal`), Observer gaze-freeze AI, Mimic false knocks; live pacing awaits human playtest |
| Creature originality | **6** | 10 | Distinct non-zombie entity identities, behaviors & bruised/pallid wet PBR shaders (`OrganicShader.ts`); base rigged meshes remain inherited `vinish.dev` assets (untextured Blender primitives rejected in QA) |
| Mature horror art direction | **8** | 10 | Stark **18+ Content Advisory**, `Horror Intensity` (`full`/`moderate`/`reduced`), bruised glistening tissue & cold steel shadows; no neon slop or cheap red jumpscare overlays |
| Environmental craftsmanship | **7** | 10 | 8-zone `ASHEN DEPOT`, walk-through boxcar w/ enclosed metal audio surface, Blender architectural kits, 23 CC0 Poly Haven props; organic environmental overgrowth needs textured high-res assets |
| Graphics and lighting | **8** | 10 | NDC `SanitizeHdrPass`, `N8AO`, selective bloom, height fog shader, `OrganicShader.ts` Fresnel/SSS wrap, `Cinematic` preset; real volumetric light shafts too heavy for default iGPU |
| Audio and spatial sound | **10** | 15 | 102 `.ogg` files, HRTF + 8-zone Resonance Audio, closed-door occlusion, `dead_silence` ducking, peak limiter (`-8 dB`); **not verified on physical studio headphones** |
| Gameplay and enemy intelligence | **8** | 10 | Observer gaze-freeze/surge, Crawler wall-cling offset, Mimic audio deception, False Human Arc Gate immunity, flow-field + Yuka separation, co-op sync |
| Browser performance | **7** | 10 | `0 KB` extra assets, `+1.99 kB` gzip JS, `Auto`/`60 FPS` fractional pacer, cached shadows; **gap:** `programs: 130` shader variants from per-archetype cache keys, and **no physical Radeon 780M hardware run yet** |
| Originality and anti-AI-slop | **4** | 5 | Rejected plastic untextured blobs & grey cone sticker on visual QA; cohesive industrial-horror presentation |
| Stability and completeness | **5** | 5 | `typecheck` PASS, **`63/63` Vitest checks PASS**, `vite build` PASS, Chrome runtime `ERRORS: []` |
| **Total** | **74** | **100** | **Honest working-build score (below aspirational `95/100` due to physical GPU/headphone verification gaps & inherited base creature meshes)** |

## Concrete Path to 90+/100
1. Replace `nm_tex_${key}` per-archetype shader cache keys in `AssetLibrary.ts` with a single shared cache key (passing pulse/wet/wrap via uniforms) to halve WebGL program compilations (`130 → ~65`).
2. Source or sculpt **textured PBR** (diffuse + normal + roughness baked) original biological horror creatures in Blender to replace the inherited `vinish.dev` base bodies.
3. Add **decal-based textured organic blood/mycelium grime** (using `DecalGeometry` + alpha-masked canvas/photoscanned CC0 grime maps rather than untextured spheres).
4. Complete real hardware benchmarks on Radeon 780M / Intel UHD + headphone mix review + mobile touch playtest.

*Deployment status:* **Local only** inside `C:\Users\KIIT\Desktop\XXX\nacht-zero`. Nothing has been committed, pushed to GitHub, or deployed to Vercel.
