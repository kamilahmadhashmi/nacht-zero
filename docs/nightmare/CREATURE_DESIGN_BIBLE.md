# NACHT ZERO — Project Nightmare: Creature Design Bible

Zero generic zombie framing. All 6 threat classes map cleanly onto the existing network protocol IDs (preserving solo/co-op compatibility) while transforming their PBR finish, organic shader response, audio identities, and state machines into **original fictional biological horrors**.

| Display Entity | Protocol ID | Height / Form | Rendering & Material Transformation | Signature Behavior | Audio Signature |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **THE HOLLOW** | `walker` | `1.85 m` gaunt asymmetrical | Rigged PBR GLB + `OrganicShader` damp pallor (`0.80×`), wet Fresnel sheen & subtle breathing vertex pulse | Erratic breach, strips barricades, 3-phase window vault | Damp ragged exhale & dragging creaks |
| **THE MIMIC** | `runner` | `1.80 m` hunched sprinter | Rigged exposed-ribcage GLB + wet organic shader | **Imitates familiar environmental sounds** (emits delayed behind-player false knock cues when flanking unseen) | Echoed false knocks, broken breath, sprint burst |
| **THE CRAWLER** | `crawler` | Low skittering profile | Rigged animated crawler GLB + necrotic damp sheen (`0x8a7470`) | **Wall-clinging vertical offset AI** near corridor walls outside lunge range; drops on approach | Wet scraping & low lunges |
| **THE OBSERVER** | `bloated` | Heavy pale sentinel | Rigged GLB + cadaverous ash-grey tint (`0x7c8086`) & wet organic pulse | **Gaze-reactive state machine:** freezes rigidly while directly in player's crosshair cone; surges `1.32×` in periphery | Low sub-harmonic presence |
| **THE FLESH MASS** | `brute` | `2.24 m` towering hulk | Rigged hulk GLB + bruised coagulated-crimson tint (`0x886262`), `0.42` wet roughness, pulsing tissue displacement | Armored tank (`3.1×` HP); glistening wet sheen catches sodium & headlamp light | Heavy visceral throb & wide `1.8 m` reach |
| **THE FALSE HUMAN** | `hound` | `1.56 m` predatory eyeless crouch | Rigged pale ribbed predator GLB (`0x9a9290`) + dark claws & snapped head posture | Spawns every **5th round** (`7.4 m/s`, `1.28×` damage). **100% immune to the Boiler Arc Gate** | Dedicated animalistic dying roar (`hound_death_1/2.ogg`) |

## Anti-Slop Visual QA Decision
During real Chrome screenshot QA (`after_05_entities.jpg`), untextured procedural Blender primitive prototypes (`entity_flesh_mass.glb`, `entity_observer.glb`, `entity_crawler.glb`, `entity_bio_growth.glb`) looked visibly smooth/plastic next to the photorealistic textured depot and rigged PBR enemies. They were **immediately rejected and removed from `public/`** rather than shipping clashing assets. The live build pairs real hand-textured rigged meshes with `OrganicShader.ts` (vertex breathing, wet Fresnel rim, deep bruised crimson wrap) and distinct AI state machines.
