# NACHT ZERO — PROJECT DREADNOUGHT: Asset Manifest

## New Original Blender 4.2.9 LTS Kits (`public/models/kit/`)
Generated directly via `tools/blender/generate_kit.py` (`export_yup=False`, `join_by_material()`). **CC0 / Original Project Assets.**

| Asset | Size | Tris | Mats | Placement |
|---|---:|---:|---:|---|
| `kit_decon_arch.glb` | `102.8 KB` | `1,724` | `4` | Quarantine Ward entrance (`-5.75, 0, -1.1`) |
| `kit_iso_curtain.glb` | `12.4 KB` | `412` | `2` | Quarantine Ward bed framing (2 instances) |
| `kit_transformer.glb` | `206.6 KB` | `4,148` | `4` | Generator Hall (`1.55, 0, -5.92`) & Switchyard (`12.1, 0, -10.8`) |
| `kit_rail_bogie.glb` | `133.9 KB` | `3,072` | `3` | Containment Boxcar (2 instances) |
| `kit_vent_fan.glb` | `121.8 KB` | `2,116` | `3` | Quarantine Ward & Generator Hall north walls |
| **Kit Total** | **`577.5 KB`** | **`11,472`** | — | **49/49 GLBs validated (`0` errors)** |

## Optimized Existing Weapon GLBs (`public/models/`)
Processed via `@gltf-transform/cli` (`resize 512x512` + `webp --quality 82`).

| Asset | Before | After | Saved |
|---|---:|---:|---:|
| `rifle_2.glb` | `2,205.6 KB` | `541.7 KB` | **−75.4%** |
| `smg_1.glb` | `1,243.8 KB` | `476.6 KB` | **−61.7%** |
| `pistol_2.glb` | `997.2 KB` | `358.6 KB` | **−64.0%** |
| `shotgun_2.glb` | `937.2 KB` | `350.8 KB` | **−62.6%** |
| `rifle_1.glb` | `960.4 KB` | `476.6 KB` | **−50.4%** |
| `shotgun_1.glb` | `618.3 KB` | `230.6 KB` | **−62.7%** |
| `smg_buzzsaw.glb` | `938.6 KB` | `640.8 KB` | **−31.7%** |
| **Weapon Total** | **`7,901.1 KB`** | **`3,075.7 KB`** | **−4,825.4 KB (−61.1%)** |
