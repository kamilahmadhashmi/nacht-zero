# NACHT ZERO — Project Nightmare: Implementation Plan

1. **Phase A — Checkpoint & Baseline:** Tag `pre-nightmare-reset` at `0dd5c81`, capture 5 `before_*.jpg` baseline shots from `dist/`.
2. **Phase B — OSINT Research:** Populate `research/NIGHTMARE_OSINT_MASTER.md` with `122` verified resources across source repos, models/materials, audio, shaders, specs/papers, and 20 AAA horror studies.
3. **Phase C — Design Bible & License Manifest:** Author art direction, creature bible, audio design report, and license manifest.
4. **Phase D — Custom Blender 4.2 Assets:** Generate `entity_flesh_mass.glb`, `entity_observer.glb`, `entity_crawler.glb`, and `entity_bio_growth.glb` (`203.5 KB` total, `5,312` tris) with smooth shading and material joining.
5. **Phase E — Live Engine Integration:**
   - `src/render/OrganicShader.ts`: Custom GLSL breathing/pulsing vertex displacement + wet Fresnel sheen + subtle crimson subsurface wrap lighting (compiled safely via `onBeforeCompile`).
   - `src/render/RenderPipeline.ts`: Add **`cinematic`** graphics preset alongside `auto`, `low`, `medium`, `high` + restrained cold-steel / oxidized-crimson grading scaled by `horrorIntensity`.
   - `src/horror/EventRegistry.ts` & `src/game/HorrorDirector.ts`: Expand from `12` → **`18` contextual horror events** (`dead_silence`, `walking_knocks`, `hatch_rattle`, `partition_breath`, `rail_release`, `return_signal`).
   - `src/game/AssetLibrary.ts` & `src/game/ZombieModels.ts`: Load all 4 new Blender nightmare GLBs; replace `brute` (`THE FLESH MASS`), `bloated` (`THE OBSERVER`), and `crawler` (`THE CRAWLER`) rigs; patch `walker`/`runner`/`hound` with wet organic nightmare shader & eerie posture; add pulsing `entity_bio_growth.glb` clusters across Loading Bay 04, Quarantine Ward, Generator Hall, and Containment Boxcar.
   - `src/game/GameEngine.ts`:
     - **Observer gaze-reactive freeze/tilt AI** (freezes when player looks straight at it; stalks rapidly in periphery!)
     - **Crawler vertical wall-clinging offset** near tight bays
     - **Mimic false-knock cue** when approaching from behind
     - **Dynamic headlamp volumetric dust cone** (zero-postfx-cost additive fade mesh)
     - **Horror Intensity** gating (`full` / `moderate` / `reduced`) for bio-growth clusters & blood/dread intensity
     - **Entity display names** (`THE HOLLOW`, `THE MIMIC`, `THE CRAWLER`, `THE OBSERVER`, `THE FLESH MASS`, `THE FALSE HUMAN`)
     - **`dead_silence` ambience ducking** inside `AudioEngine.ts`
   - `index.html`, `src/styles/main.css`, `src/ui/HudController.ts`:
     - Clinical one-time **18+ Mature Content Warning** overlay (persisted in `localStorage`)
     - **Horror Intensity** selector (`Full (18+)`, `Moderate`, `Reduced`) & **`Cinematic`** graphics preset in Settings
     - Keep `MADE BY KAMIL`, `Auto`/`60 FPS`/`PS2` defaults, and existing controls untouched.
6. **Phase F & G — Tests, Benchmarks & Honest Audit:** Add `tests/nightmare.test.ts`, run `typecheck`/`test`/`build`, capture matching `after_*.jpg` screenshots + nightmare entity close-ups, write `PERFORMANCE_BENCHMARKS.md`, `BEFORE_AFTER_COMPARISON.md`, and `FINAL_QUALITY_AUDIT.md`. **Do NOT push or deploy.**
