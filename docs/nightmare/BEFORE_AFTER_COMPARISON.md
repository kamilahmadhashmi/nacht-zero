# NACHT ZERO — Project Nightmare: Before / After Comparison

All captures taken from the **exact same camera coordinates** (`960×540`, `Auto` + `Modern Crisp`, `ERRORS: []`) via headless Chrome (`SwiftShader`).

| View | Before (`0dd5c81`) | After (Project Nightmare) | Observed Visual & Gameplay Difference |
| :--- | :--- | :--- | :--- |
| **Mature Advisory (18+)** | None | `media/after/after_00_mature_advisory.jpg` | Clinical one-time **CONTENT ADVISORY · 18+** modal with `ENTER · REDUCED` and `ENTER · FULL (18+)` choices (persisted in `localStorage`) |
| **Main Menu** | `media/before/before_01_menu.jpg` | `media/after/after_01_menu.jpg` | Updated tagline (`"They are not dead. They are inside."`), preserved `MADE BY KAMIL`, clean dark Loading Bay 04 orbit |
| **Loading Bay 04** | `media/before/before_02_bay.jpg` | `media/after/after_02_bay.jpg` | Clean soft headlamp contrast, zero hard-edged grey cone artifact (rejected during QA) |
| **Entity Trio (`brute` / `hound` / `bloated`)** | `media/before/before_05_entities.jpg` | `media/after/after_05_entities.jpg` | `THE FLESH MASS` darkened into **wet bruised glistening crimson** catching rim highlights; `THE FALSE HUMAN` cold pale eyeless silhouette; `THE OBSERVER` cadaverous ash-grey with **gaze-reactive freeze AI**; zero plastic untextured blobs (rejected & removed during QA) |

## QA Rejection Log
- Initial Blender primitive entity exports (`entity_flesh_mass.glb`, `entity_observer.glb`, `entity_crawler.glb`, `entity_bio_growth.glb`) looked visibly smooth/plastic beside the depot's PBR textures during screenshot review and were **removed from `public/`**.
- Additive headlamp cone mesh produced a visible grey circle behind the crosshair and was **removed**.
