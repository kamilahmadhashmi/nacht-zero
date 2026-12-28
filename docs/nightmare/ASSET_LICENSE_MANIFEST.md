# NACHT ZERO — Project Nightmare: Asset & License Manifest

Project Nightmare adds **zero extra runtime download weight** to `public/`. Untextured procedural Blender entity prototypes (`tools/blender/generate_nightmare_entities.py`) were rejected after visual QA showed plastic shading clashing against the depot's PBR textures; their `.glb` exports were removed from `public/models/nightmare/`.

## New Runtime Code & Shaders (Original Project Work)
- `src/render/OrganicShader.ts` — GLSL `onBeforeCompile` vertex-breathing, wet Fresnel sheen & bruised crimson wrap shader.
- `src/horror/NightmareEntities.ts` — Entity profiles, gaze-cone detection (`isEntityInPlayerGaze`), Crawler wall-cling math, and Horror Intensity scaling.
- `src/horror/EventRegistry.ts` & `src/game/HorrorDirector.ts` — Expanded to `18` contextual horror events (zero extra audio files).

## Preserved Upstream Assets (All Fully Attributed in `README.md`)
- `23` CC0 1.0 Poly Haven environment prop GLBs (`public/models/props/`)
- `5` original Blender 4.2.9 LTS architectural kit GLBs (`public/models/kit/`)
- `1` Grab3D CC0 1.0 operator GLB (`player_operator.glb`)
- `13` `vinish.dev` CC BY 4.0 rigged creature GLBs (transformed with `OrganicShader.ts` + bruised/pallid PBR grading)
- `7` `zees-games/fc-weapons` CC0 / CC BY 4.0 firearm GLBs
- `30` CC0 1.0 Poly Haven PBR texture files
- `102` CC0 / CC BY 4.0 spatial `.ogg` audio files

## Excluded Resources
- `BBC Sound Effects` (RemArc non-commercial) — excluded.
- `Sonniss GDC Archive` (raw redistribution prohibited) — excluded.
- `remington_shot.ogg` (CC BY-NC 4.0) — excluded.
- `Quaternius` low-poly packs — rejected for style mismatch.
- Untextured `public/models/nightmare/*.glb` prototypes — rejected after visual QA (`after_05_entities.jpg`).
