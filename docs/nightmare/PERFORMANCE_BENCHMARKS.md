# NACHT ZERO — Project Nightmare: Performance Benchmarks

## Measurement Environment (Transparent)
- **Browser:** Headless Google Chrome (`SwiftShader` CPU software WebGL2, `960×540`, `deviceScaleFactor: 1`, `graphics: 'auto'`, `visualStyle: 'modern'`, `horrorIntensity: 'full'`)
- **Build:** `dist/assets/index-D95f_Tcb.js` (`572.84 kB` / `184.63 kB` gzip; `vite build` in `7.96s`)
- **Important:** Software WebGL telemetry reflects scene complexity and correctness — **NOT physical GPU FPS** (Radeon 780M / Intel UHD testing remains **NOT VERIFIED** on real hardware here).

## Measured Build & Runtime Comparison
| Metric | Pre-Nightmare (`0dd5c81`) | Project Nightmare Final | Delta / Notes |
| :--- | :---: | :---: | :--- |
| Main App Chunk (`vite build`) | `566.18 kB` (`182.64 kB` gzip) | `572.84 kB` (`184.63 kB` gzip) | **`+6.66 kB` raw (`+1.99 kB` gzip)** |
| Extra Public Asset Payload | `0 KB` | `0 KB` | Untextured Blender GLB blobs rejected & deleted |
| Render Calls (`after_05_entities`) | `680` (base bay) | `693` (bay + 3 entities) | Nominal (`+13` calls for 3 rigged entities) |
| Triangles (`after_05_entities`) | `509,054` (base bay) | `582,114` (bay + 3 entities) | Same existing rigged PBR meshes |
| Shader Programs | `59` (base bay) | `130` (bay + entities) | **Measured bottleneck:** unique `nm_tex_${key}` cache keys per archetype increased GLSL program variants; consolidating to one shared cache key with uniform parameters is a clean next win |
| Console / WebGL Errors | `0` | `0` (`ERRORS: []`) | Verified across menu, advisory, bay, and entity trio |
| Unit Tests | `7/7` files (`58/58`) | **`8/8` files (`63/63`)** | **`+5` Nightmare unit tests** |

## Optimization Notes
- `Auto` (`medium` + `720p` start), `60 FPS` fractional `FramePacer`, cached static moon shadows, and `PS2` default remain active.
- `Cinematic` preset added cleanly for users with stronger GPUs (`resolveEffectiveTier('cinematic') → 'high'`).
- **Not Verified:** Physical Radeon 780M / Intel UHD frame times, 15-minute memory soak stability, and real headphone audio latency.
