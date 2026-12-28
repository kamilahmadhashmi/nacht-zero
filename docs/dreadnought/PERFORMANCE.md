# NACHT ZERO — PROJECT DREADNOUGHT: Performance Measurements

**Renderer warning:** ALL frame rates below were captured on **headless Chrome SwiftShader (CPU software WebGL)** — **NOT** AMD Radeon 780M integrated graphics. Do not treat SwiftShader FPS as hardware performance.

## Before / After Draw Calls (Unjoined vs Material-Joined Blender Kits)
| View (1280×720 High) | Unjoined Kits | Material-Joined Kits | Delta | Tris |
|---|---:|---:|---:|---:|
| `power_sequence_engaging` | `1,139` | **`811`** | **−28.8%** | `499,515` |
| `power_hall_transformer` | `1,143` | **`811`** | **−29.1%** | `499,403` |
| `ward_entrance_decon_arch` | `1,277` | **`883`** | **−30.8%** | `567,155` |
| `ward_interior_curtains` | `544` | **`407`** | **−25.2%** | `245,728` |
| `ward_flashlight_off` | `566` | **`402`** | **−29.0%** | `245,660` |
| `ward_postfx_off` | `338` | **`326`** | **−3.6%** (≤350!) | `278,197` |
| `boxcar_bogies_exterior` | `384` | **`388`** | +1.0% | `240,549` |
| `enemy_blind_stalker_closeup` | — | **`997`** | — | `754,719` |
| `enemy_brute_and_crawler` | — | **`1,037`** | — | `847,284` |
| `horror_apparition_isolated` | — | **`512`** | — | `456,912` |

## Low Preset (`test-host-disconnect.py`, 800×600 SwiftShader)
- Client: **`270` draw calls**, **`14,924` triangles**, `187` geometries, `111` textures, `35` programs, `60 FPS` (software WebGL), `err: []`.

## Asset Size Savings
- 7 Weapon GLBs: **`7.90 MB → 3.08 MB` (−4.83 MB / −61.1%)**.
- 5 New Blender Kits: **`0.56 MB`** total (`0` embedded texture bloat).
