# NACHT ZERO — PROJECT NIGHTMARE: Master OSINT Research Inventory

All URLs below were researched during the Project Nightmare intake campaign (`2026-12-29`). HTTP reachability was verified against live endpoints; URLs returning `404` were dropped or substituted. Public availability never implies redistribution rights — every integrated asset or technique passes license verification before use.

**Summary counts:** `35` source-code repositories · `25` model/material resources · `16` audio resources · `16` shader/graphics resources · `10` technical papers/specs/talks · `20` AAA horror-design references (**`122` distinct entries total**).

---

## 1. Source-Code Repositories (`35`)

| # | Resource | Exact Source URL | License | Key Capabilities | Quality / Feasibility | Browser / Perf Impact | Decision & Reason |
|---:|---|---|---|---|---|---|---|
| 1 | Amnesia: The Dark Descent | https://github.com/FrictionalGames/AmnesiaTheDarkDescent | GPL-3.0 | HPL2 sanity, lantern, event-driven terror & audio architecture | Reference / C++ | Study only | **STUDY** — Dread pacing & anticipation architecture (no code copy; GPL incompatible) |
| 2 | Amnesia: A Machine for Pigs | https://github.com/FrictionalGames/AmnesiaAMachineForPigs | GPL-3.0 | Industrial horror audio layering & scripted environmental cues | Reference / C++ | Study only | **STUDY** — Industrial soundscape layering principles |
| 3 | dhewm3 | https://github.com/dhewm/dhewm3 | GPL-3.0 | Doom 3 engine port: dynamic flashlight shadows & stencil corridor lighting | Reference / C++ | Study only | **STUDY** — Flashlight contrast & industrial darkness discipline |
| 4 | dhewm3-sdk | https://github.com/dhewm/dhewm3-sdk | GPL-3.0 | Gameplay/AI state-machine scripting reference for corridor horror | Reference / C++ | Study only | **STUDY** — Encounter state-machine patterns |
| 5 | Xash3D FWGS | https://github.com/FWGS/xash3d-fwgs | GPL-3.0 / custom | BSP corridor visibility & tight resource budgeting | Reference / C | Study only | **STUDY** — Visibility discipline for low-end laptops |
| 6 | OpenMW | https://github.com/OpenMW/openmw | GPL-3.0 | Scene streaming, cell loading & asset caching | Reference / C++ | Study only | **STUDY** — Streaming & zone-transition patterns |
| 7 | Godot Engine | https://github.com/godotengine/godot | MIT | Forward+ volumetric fog, decal projection, spatial audio buses | Reference / C++ | Study only | **STUDY** — Clean decal/fog shader equations |
| 8 | PlayCanvas Engine | https://github.com/playcanvas/engine | MIT | WebGL2/WebGPU clustered lighting, PBR & runtime batching | High / Study | Study only | **STUDY** — WebGL2 draw-call optimization ideas |
| 9 | Three.js | https://github.com/mrdoob/three.js | MIT | Core WebGL2 renderer, PBR, SkinnedMesh, `DecalGeometry`, `FogExp2` | High / Core | Already installed (`0.172`) | **ADOPTED** — Core engine |
| 10 | pmndrs/postprocessing | https://github.com/pmndrs/postprocessing | Zlib | Merged single-pass `EffectComposer`, Bloom, Noise, ToneMapping | High / Core | Already installed (`6.39.6`) | **ADOPTED** — Merged post-FX stack |
| 11 | three-mesh-bvh | https://github.com/gkjohnson/three-mesh-bvh | MIT | O(log N) BVH raycasting for static world meshes | High / Core | Already installed (`0.10.1`) | **ADOPTED** — Fast hitscan & LOS rays |
| 12 | three-gpu-pathtracer | https://github.com/gkjohnson/three-gpu-pathtracer | MIT | Path-traced reference GI in Three.js | High / Offline only | Too heavy for iGPU | **REJECT (runtime)** — Used conceptually for light bounce reference |
| 13 | Babylon.js | https://github.com/BabylonJS/Babylon.js | Apache-2.0 | Full WebGL2/WebGPU engine & PBR/SSS references | High / Rewrite | Migration too costly | **REJECT (runtime)** — Reference only |
| 14 | glTF-Transform | https://github.com/donmccurdy/glTF-Transform | MIT | Meshopt, WebP resize, decimation & GLB validation CLI | High / Build tool | Huge size win | **ADOPTED** — Asset optimization pipeline |
| 15 | meshoptimizer | https://github.com/zeux/meshoptimizer | MIT | Runtime `EXT_meshopt_compression` decoding | High / Core | Already installed (`1.3.0`) | **ADOPTED** — Fast GLB decoding |
| 16 | Draco | https://github.com/google/draco | Apache-2.0 | Geometry compression alternative to Meshopt | High / Redundant | Extra WASM payload | **REJECT** — Meshopt already covers buffers faster |
| 17 | Basis Universal | https://github.com/BinomialLLC/basis_universal | Apache-2.0 | KTX2 GPU-compressed texture transcoding | High / Future | Lowers VRAM | **DEFER** — Requires KTX2 transcode pipeline & WASM |
| 18 | Rapier | https://github.com/dimforge/rapier | Apache-2.0 | WASM rigid-body physics for planks & grenades | High / Core | Already installed (`0.21.0`) | **ADOPTED** — Physics world |
| 19 | recast-navigation-js | https://github.com/isaac-mason/recast-navigation-js | MIT/Zlib | WASM Recast/Detour navmesh | High / Heavy | Extra WASM | **DEFER** — Current flow-field + Yuka stays lighter |
| 20 | navcat | https://github.com/isaac-mason/navcat | MIT | Pure-JS navmesh experiment | Medium | Low | **DEFER** — Evaluate if corridor complexity grows |
| 21 | Yuka | https://github.com/Mugen87/yuka | MIT | Steering & separation behaviors | High / Core | Already installed (`0.7.8`) | **ADOPTED** — Crowd separation |
| 22 | n8ao | https://github.com/N8python/n8ao | MIT/CC0 | Temporally stable screen-space AO for `postprocessing` | High / Core | Already installed (`2.1.2`) | **ADOPTED** — High/Cinematic AO |
| 23 | three.quarks | https://github.com/Alchemist0823/three.quarks | MIT | Batched GPU particle systems | High / Core | Already installed (`0.16.0`) | **ADOPTED** — Impacts, sparks, blood mist |
| 24 | THREE-CustomShaderMaterial | https://github.com/FarazzShaikh/THREE-CustomShaderMaterial | MIT | Extends PBR materials with custom GLSL | High / Optional | Tiny | **STUDY / PATTERN** — Applied directly via native `onBeforeCompile` to avoid extra dep |
| 25 | Lygia | https://github.com/patriciogonzalezvivo/lygia | MIT/Prosperity | Modular GLSL noise & lighting snippets | High / Study | Zero if inlined | **STUDY** — Inlined compact simplex/FBM functions cleanly |
| 26 | threejs-shader-materials | https://github.com/MasatoMakino/threejs-shader-materials | MIT | Modular Three.js shader material recipes | Medium | Low | **STUDY** — Fresnel rim & wet-sheen inspiration |
| 27 | three-good-godrays | https://github.com/Ameobea/three-good-godrays | MIT | Volumetric light shafts for `postprocessing` | High / Heavy | High fragment cost on iGPU | **REJECT (default)** — Replaced with zero-cost additive headlamp volumetric dust cone |
| 28 | Howler.js | https://github.com/goldfire/howler.js | MIT | Cross-browser audio wrapper | Redundant | Extra dep | **REJECT** — Custom Web Audio + Resonance engine already deeper |
| 29 | Tone.js | https://github.com/Tonejs/Tone.js | MIT | Browser synthesis & scheduling framework | Heavy | ~150 kB+ | **REJECT** — Existing native `ProceduralDrone.ts` costs ~2 kB |
| 30 | ZzFX | https://github.com/KilledByAPixel/ZzFX | MIT | Tiny procedural SFX generator (<1 kB) | Medium | Negligible | **STUDY** — Parameter ideas for micro-clicks & glitch stingers |
| 31 | resonance-audio | https://github.com/resonance-audio/resonance-audio | Apache-2.0 | Spatial ambisonic room reverb & occlusion | High / Core | Already installed (`1.0.0`) | **ADOPTED** — 8-zone acoustic profiles |
| 32 | Meta-open-sound (Oculus Audio Pack 01) | https://github.com/facebookincubator/Meta-open-sound | CC BY 4.0 | High-quality creature, impact & electrical SFX | High | Already bundled | **ADOPTED** — Spatial horror & creature audio |
| 33 | dirien/backrooms | https://github.com/dirien/backrooms | MIT | Three.js atmospheric fluorescent corridor study | Medium | Low | **STUDY** — Tight sightline & fluorescent pacing |
| 34 | pmndrs/drei | https://github.com/pmndrs/drei | MIT | Three.js helper patterns (React-wrapped) | High / React-only | N/A | **STUDY** — Helper math reference only |
| 35 | react-three-fiber | https://github.com/pmndrs/react-three-fiber | MIT | Declarative Three.js patterns | High / React-only | N/A | **REJECT (runtime)** — Vanilla TS engine is faster & leaner |

---

## 2. Models & PBR Material Resources (`25`)

| # | Resource | Exact Source URL | License | Content | Quality | Decision |
|---:|---|---|---|---|---|---|
| 36 | Poly Haven | https://polyhaven.com/ | CC0 1.0 | Photoscanned PBR models, textures, HDRIs | Very High | **ADOPTED** — Core prop & texture source |
| 37 | concrete_floor_worn_001 | https://polyhaven.com/a/concrete_floor_worn_001 | CC0 1.0 | Cracked industrial concrete floor | Very High | **ADOPTED** — Loading Bay 04 |
| 38 | rusty_metal_02 | https://polyhaven.com/a/rusty_metal_02 | CC0 1.0 | Corroded steel trusses & pipes | Very High | **ADOPTED** — Trusses/pipes/rails |
| 39 | green_metal_rust | https://polyhaven.com/a/green_metal_rust | CC0 1.0 | Weathered freight steel | Very High | **ADOPTED** — Containment Boxcar |
| 40 | rusty_metal_07 | https://polyhaven.com/a/rusty_metal_07 | CC0 1.0 | Heavy pitted oxidation reference | Very High | **STUDY** — Oxidation color/roughness reference |
| 41 | Barrel_01 | https://polyhaven.com/a/Barrel_01 | CC0 1.0 | Industrial steel drum | Very High | **ADOPTED** (`prop_barrel.glb`) |
| 42 | wooden_crate_01 | https://polyhaven.com/a/wooden_crate_01 | CC0 1.0 | Cargo shipping crate | Very High | **ADOPTED** (`prop_crate.glb`) |
| 43 | power_box_01 | https://polyhaven.com/a/power_box_01 | CC0 1.0 | Industrial breaker box | Very High | **ADOPTED** (`prop_powerbox.glb`) |
| 44 | hanging_industrial_lamp | https://polyhaven.com/a/hanging_industrial_lamp | CC0 1.0 | Caged overhead fixture | Very High | **ADOPTED** (`prop_lamp_hanging.glb`) |
| 45 | security_camera_01 | https://polyhaven.com/a/security_camera_01 | CC0 1.0 | Wall-mounted CCTV | Very High | **ADOPTED** (`prop_cctv.glb`) |
| 46 | steel_frame_shelves_01 | https://polyhaven.com/a/steel_frame_shelves_01 | CC0 1.0 | Warehouse steel rack | Very High | **ADOPTED** (`prop_shelves.glb`) |
| 47 | medical_box | https://polyhaven.com/a/medical_box | CC0 1.0 | Vintage field medical crate | Very High | **ADOPTED** (`prop_med_box.glb`) |
| 48 | wheelchair_01 | https://polyhaven.com/a/wheelchair_01 | CC0 1.0 | Abandoned institutional wheelchair | Very High | **ADOPTED** (`prop_wheelchair.glb`) |
| 49 | old_bed_frame | https://polyhaven.com/a/old_bed_frame | CC0 1.0 | Corroded hospital bed frame | Very High | **ADOPTED** (`prop_hospital_bed.glb`) |
| 50 | portable_generator | https://polyhaven.com/a/portable_generator | CC0 1.0 | Diesel generator unit | Very High | **ADOPTED** (`prop_generator.glb`) |
| 51 | old_military_compressor | https://polyhaven.com/a/old_military_compressor | CC0 1.0 | Olive military air compressor | Very High | **ADOPTED** (`prop_compressor.glb`) |
| 52 | portable_welding_cart | https://polyhaven.com/a/portable_welding_cart | CC0 1.0 | Gas welding cart | Very High | **ADOPTED** (`prop_welding_cart.glb`) |
| 53 | vintage_radio_transceiver | https://polyhaven.com/a/vintage_radio_transceiver | CC0 1.0 | Dispatch radio transceiver | Very High | **ADOPTED** (`prop_radio.glb`) |
| 54 | ambientCG | https://ambientcg.com/ | CC0 1.0 | Vast PBR concrete, tile, grime & leak library | Very High | **REFERENCE** — Surface imperfection specs |
| 55 | OpenGameArt | https://opengameart.org/ | Mixed (verify per item) | Community CC0/CC-BY models & textures | Mixed | **ADOPTED** (`rifle_1.glb` CC0) |
| 56 | Quaternius | https://quaternius.com/ | CC0 1.0 | Clean modular low-poly packs | Stylized | **REJECT** — Too clean/cartoonish for mature horror |
| 57 | Sketchfab | https://sketchfab.com/ | Mixed (verify per item) | Sculpted weapons/props | High | **ADOPTED** (4 CC BY 4.0 weapons) |
| 58 | BlenderKit | https://www.blenderkit.com/ | Mixed | Blender asset library | High | **DEFER** — Account required; Blender 4.2 procedural sculpting used instead |
| 59 | Smithsonian Open Access | https://www.si.edu/openaccess | CC0 | Historical scans & scientific artifacts | High | **REFERENCE** — Anatomical/industrial proportion study |
| 60 | Khronos glTF-Sample-Assets | https://github.com/KhronosGroup/glTF-Sample-Assets | CC0 / CC BY | Official glTF PBR & transmission test models | High | **REFERENCE** — GLB spec compliance checks |

---

## 3. Audio Resources (`16`)

| # | Resource | Exact Source URL | License | Notes | Decision |
|---:|---|---|---|---|---|
| 61 | Freesound | https://freesound.org/ | Mixed (filter CC0) | Massive field-recording & horror foley database | **REFERENCE** — CC0-only sourcing |
| 62 | Freesound #342204 (Beast Snarling) | https://freesound.org/s/342204/ | CC0 1.0 | Raw animalistic dying snarl (`hound_death_1.ogg`) | **ADOPTED** |
| 63 | BBC Sound Effects | https://sound-effects.bbcrewind.co.uk/ | RemArc (non-commercial) | Broadcast archives | **REJECT (bundle)** — RemArc restricts redistribution |
| 64 | Sonniss GDC Archive | https://sonniss.com/gameaudiogdc/ | Royalty-free (no raw redistrib) | AAA foley drops | **REJECT (public repo)** — Raw samples cannot be committed publicly |
| 65 | Deases/GunLib | https://github.com/Deases/GunLib | CC0 subset | Curated weapon/foley recordings (`remington_shot.ogg` excluded: CC BY-NC) | **ADOPTED** (CC0 subset) |
| 66 | PanderMusubi Weapons SFX | https://github.com/PanderMusubi/sound-effects-library-weapons | CC0 1.0 | Drum-SMG layering slice | **ADOPTED** |
| 67 | Robj1925 Free SFX | https://github.com/Robj1925/free-sfx-library | CC0 1.0 | Ambient drips & impacts | **ADOPTED** |
| 68 | notthetup/auralizr | https://github.com/notthetup/auralizr | MIT | Web Audio acoustic auralization study | **STUDY** |
| 69 | remarkablegames/game-sounds | https://github.com/remarkablegames/game-sounds | MIT | Procedural audio synthesis recipes | **STUDY** |
| 70 | MDN Web Audio API | https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API | CC-BY-SA | Authoritative browser audio graph spec | **ADOPTED** |
| 71 | MDN PannerNode | https://developer.mozilla.org/en-US/docs/Web/API/PannerNode | CC-BY-SA | HRTF 3D spatialization | **ADOPTED** |
| 72 | MDN ConvolverNode | https://developer.mozilla.org/en-US/docs/Web/API/ConvolverNode | CC-BY-SA | Dual concrete/exterior IR reverb | **ADOPTED** |
| 73 | MDN DynamicsCompressorNode | https://developer.mozilla.org/en-US/docs/Web/API/DynamicsCompressorNode | CC-BY-SA | Master peak-limiting (`-8 dB`, hearing-safe spikes) | **ADOPTED** |
| 74 | MDN BiquadFilterNode | https://developer.mozilla.org/en-US/docs/Web/API/BiquadFilterNode | CC-BY-SA | Closed-door & pause low-pass ducking | **ADOPTED** |
| 75 | GoogleChrome/web-audio-samples | https://github.com/GoogleChrome/web-audio-samples | Apache-2.0 | Low-latency Web Audio idioms | **STUDY** |
| 76 | W3C Web Audio Spec | https://github.com/WebAudio/web-audio-api | W3C | Spec compliance for scheduling & garbage collection | **STUDY** |

---

## 4. Shaders & Graphics Resources (`16`)

| # | Resource | Exact Source URL | Category | Application | Decision |
|---:|---|---|---|---|---|
| 77 | Three.js Examples | https://threejs.org/examples/ | Examples | `DecalGeometry`, `SubsurfaceScatteringShader`, PMREM | **ADOPTED** |
| 78 | Shadertoy | https://www.shadertoy.com/ | GLSL Lab | Organic FBM, wet specular, fog attenuation | **STUDY** |
| 79 | The Book of Shaders | https://thebookofshaders.com/ | Guide | Cellular/value noise & shaping curves | **STUDY** |
| 80 | GPU Gems | https://developer.nvidia.com/gpugems/gpugems/contributors | Book | Volumetric & deferred lighting foundations | **STUDY** |
| 81 | GPU Gems 3 Ch.14 (Skin/SSS) | https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-14-advanced-techniques-realistic-real-time-skin | SSS | Wrapped diffuse & red transmittance approximation | **ADOPTED** (`OrganicShader.ts`) |
| 82 | IQ Distance Functions | https://iquilezles.org/articles/distfunctions/ | SDF | Organic lobe proportions & blending | **STUDY** |
| 83 | IQ Better Fog | https://iquilezles.org/articles/fog/ | Fog | Height-dependent exponential fog math | **ADOPTED** (`HeightFogShader.ts`) |
| 84 | IQ FBM | https://iquilezles.org/articles/fbm/ | Noise | Veined flesh & wet concrete sheen modulation | **ADOPTED** (`OrganicShader.ts`) |
| 85 | IQ SDF Normals | https://iquilezles.org/articles/normalsSDF/ | Normals | Micro-perturbation intuition for wet tissue | **STUDY** |
| 86 | IQ Smooth Minimum (`smin`) | https://iquilezles.org/articles/smin/ | Modeling | Fused biological mass silhouettes | **STUDY** (Blender sculpture) |
| 87 | IQ Raymarched Shadows | https://iquilezles.org/articles/rmshadows/ | Lighting | Soft penumbra contrast reference | **STUDY** |
| 88 | Google Filament PBR Guide | https://google.github.io/filament/Filament.md.html | PBR | Energy conservation, dielectric roughness for wet flesh (`0.12–0.28`) | **ADOPTED** |
| 89 | SIGGRAPH 2013 Shading Course | https://blog.selfshadow.com/publications/s2013-shading-course/ | PBR | Disney/Unreal metallic-roughness calibration | **ADOPTED** |
| 90 | LearnOpenGL PBR Theory | https://learnopengl.com/PBR/Theory | PBR | Microfacet Fresnel equations | **STUDY** |
| 91 | LearnOpenGL SSAO | https://learnopengl.com/Advanced-Lighting/SSAO | AO | Contact shadow radius & bias calibration | **STUDY** |
| 92 | LearnOpenGL Bloom | https://learnopengl.com/Advanced-Lighting/Bloom | Post-FX | Selective high-threshold bloom (prevents neon slop) | **ADOPTED** (`RenderPipeline.ts`) |

---

## 5. Technical Papers, Specs & Developer Breakdowns (`10`)

| # | Resource | Exact Source URL | Key Takeaway Applied |
|---:|---|---|---|
| 93 | Khronos glTF 2.0 Specification | https://www.khronos.org/gltf/ | Upright Y-up export, PBR material packing, Meshopt validation |
| 94 | Khronos WebGL 2.0 Spec | https://registry.khronos.org/webgl/specs/latest/2.0/ | Clip-space NDC fullscreen triangle safety (`HdrVertex.ts`) |
| 95 | Chrome DevTools Rendering Docs | https://developer.chrome.com/docs/devtools/rendering/ | Frame-pacing & paint-cost auditing |
| 96 | MDN WebGL Best Practices | https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices | Single `requestAnimationFrame` loop, context-loss recovery, texture disposal |
| 97 | GDC Vault Archive | https://gdcvault.com/ | Horror pacing, tension budgets, sound-as-AI mechanics |
| 98 | Real-Time Rendering Advances | https://advances.realtimerendering.com/ | Half-res volumetric & temporal AO tradeoffs |
| 99 | Journal of Computer Graphics Techniques | https://jcgt.org/ | High-efficiency shader approximations |
| 100 | Alien: Isolation AI Breakdown (*Two-Tier Director*) | https://www.gamedeveloper.com/design/the-ai-of-alien-isolation | Decoupled macro tension budget + micro sensory behavior |
| 101 | Frictional Games — *Horror Design Theory* | https://frictionalgames.com/ | Anticipation, vulnerability, silence & avoiding frustration loops |
| 102 | LearnOpenGL Normal Mapping | https://learnopengl.com/Advanced-Lighting/Normal-Mapping | Tangent-space normal preservation on world-scaled UVs |

---

## 6. AAA Horror Reference Study (`20` — Artistic & Design Study Only, Zero Asset Copying)

| # | Title | Primary Lesson Translated into NACHT ZERO |
|---:|---|---|
| 103 | **Outlast** | Oppressive institutional night-vision/headlamp contrast & vulnerable sightlines |
| 104 | **Outlast 2** | Disorienting open-yard darkness punctuated by sudden looming silhouettes |
| 105 | **Resident Evil 7** | Filthy confined rooms, biological wall mold/growth & intimate close-range dread |
| 106 | **Silent Hill 2 Remake** | Thick layered fog, desaturated steel shadows & clinical discomfort over cheap gore |
| 107 | **Dead Space Remake** | Industrial darkness, exposed-bone grotesque silhouettes & directional mechanical groans |
| 108 | **Amnesia: The Bunker** | Generator power risk/reward, suffocating silence & claustrophobic service lanes |
| 109 | **SOMA** | Biological-industrial fusion, pulsing organic growths & bleak audio isolation |
| 110 | **Alien: Isolation** | Tension-budget Horror Director & sounds that react to player attention |
| 111 | **Visage** | Deceptive safety in revisited rooms & sudden subtle environmental shifts |
| 112 | **MADiSON** | Sudden camera/light flashes revealing figures in unexpected corners |
| 113 | **The Mortuary Assistant** | Clinical medical framing, pallid anatomy & peripheral-vision anomalies |
| 114 | **Condemned: Criminal Origins** | Grimy decaying industrial concrete & brutal, grounded melee weight |
| 115 | **Cry of Fear** | Psychological unease, unnatural jerky twitching movement & stark black voids |
| 116 | **Darkwood** | Oppressive overhead ambience, distant unexplained knocks & limited cone awareness |
| 117 | **P.T.** | Repeating corridors with altered details, *behind-you* audio & interrupted cues |
| 118 | **Scorn** | Biomechanical bone-and-sinew silhouettes, wet glistening low-roughness flesh |
| 119 | **Still Wakes the Deep** | Wet industrial metal, creeping organic contamination overtaking steel structures |
| 120 | **Lost in Vivo** | Claustrophobic low-clearance skitterers & unsettling breath/heartbeat proximity |
| 121 | **Iron Lung** | Hearing-first threat awareness when vision is severely constrained |
| 122 | **Dark Deception** | Unmistakable, readable creature silhouettes even inside heavy dark corridors |
