# NACHT ZERO

The train never left Ashen Depot. How many rounds can you hold the platform?

**[Play in your browser](https://nacht-zero.vercel.app/)** · [Controls](#controls) · [Run locally](#run-locally) · [Engineering](#engineering)

Round-based survival-horror FPS for desktop browsers, solo or 2–4 player co-op, built with Three.js, TypeScript, and Web Audio.

[![Deploy to GitHub Pages](https://github.com/kamilahmadhashmi/nacht-zero/actions/workflows/deploy.yml/badge.svg)](https://github.com/kamilahmadhashmi/nacht-zero/actions/workflows/deploy.yml)

[![First-person view in Ashen Switchyard showing the open containment boxcar on twin rails, Solaris Ray-X wall sign, approaching Blind Stalker, and infected nurse](docs/readme/ashen-depot-hero.jpg)](https://nacht-zero.vercel.app/)

*Ashen Switchyard — open containment boxcar, rail bogies, and approaching threats.*

## Play

Open **[nacht-zero.vercel.app](https://nacht-zero.vercel.app/)** (mirror: **[kamilahmadhashmi.github.io/nacht-zero](https://kamilahmadhashmi.github.io/nacht-zero/)**).

- **Solo:** Pick `RECRUIT`, `SOLDIER`, or `NIGHTMARE` and press **PLAY**. Click the viewport to lock mouse aim; press `Esc` or `P` to pause and release the cursor.
- **Co-op (2–4 players):** Host opens **CO-OP → HOST SQUAD** and shares the 5-character code. Teammates open **CO-OP**, enter the code, and press **JOIN**. Friendly fire is off, cheats are disabled, and holding `E` revives downed squadmates.

## Surviving Ashen Depot

Rounds begin inside **Loading Bay 04** with an `IRONHAND M11`, 500 points, five `[H]` health kits, and two `[G]` grenades. Early points force a choice: buy a wall weapon, or open **Rail Yard** (`375 PTS`) or **Freight** (`500 PTS`) to reach the walk-through **Containment Boxcar**, Mystery Box, and **Pack-a-Punch Forge** (`2500 PTS`). Opening a gate gives kiting space at the cost of extra flanks.

Flipping the generator turns on perks, lights, and upgrades. Every **5th round** triples fog density and sends **Blind Stalkers** that pass through the **Boiler Arc Gate** unharmed.

## Gameplay

| Power room | Ward 03 supply route |
| :---: | :---: |
| ![Generator Hall showing diesel generator, transformer, Rail Yard and Freight gates, and Trencher M97 wall buy](docs/readme/loading-bay-power.jpg) | ![Entrance through decontamination arch into Quarantine Ward 03 with Frag Grenade wall buy and view to the switchyard](docs/readme/quarantine-ward.jpg) |
| *Flipping power lights the depot and enables perks, but pins you between both gates.* | *Ward 03 sells `[H]` medkits and `[G]` grenades (`50 PTS` each) beside the decon arch.* |

| Blind Stalker | PS2 Mode vs Modern Crisp |
| :---: | :---: |
| ![Blind Stalker lunging across Loading Bay 04 beneath overhead steel trusses](docs/readme/blind-stalker.jpg) | ![Split comparison from the same camera in Loading Bay 04 showing PS2 Mode left and Modern Crisp right](docs/readme/ps2-vs-modern.jpg) |
| *Sprints up to `7.4 m/s` and bypasses electrical traps.* | ***PS2 Mode** (default) adds dithered retro shading; **Modern Crisp** renders native.* |

Includes **9 playable weapons** (7 GLB firearms plus procedural **Solaris Ray-X** and **Tesla-9 Volt**), 5 perks, destructible barricades, and 6 zombie archetypes (`walker`, `runner`, `crawler`, `brute`, `bloated`, `hound`).

## Controls

| Action | Input |
| :--- | :--- |
| Move | `W` `A` `S` `D` |
| Aim | Mouse (Pointer Lock) or `Arrows` / `J` `L` |
| Fire / ADS | `Left Click` (`Enter`) / `Right Click` |
| Sprint / Jump | `Shift` / `Space` |
| Crouch / Slide | `C` or `Ctrl` |
| Reload / Melee | `R` / `F` (`V`) |
| Interact / Buy / Repair / Revive | `E` (hold to revive) |
| Grenade / Health kit | `G` / `H` (single press) |
| Switch weapon | `1`, `2`, `Q`, or Wheel |
| Pause / Release cursor | `Esc` or `P` |

**Touch:** [`TouchControls.ts`](src/ui/TouchControls.ts) loads `nipplejs` on coarse-pointer screens with twin sticks (`touchSensitivity` configurable `0.5×–2.0×`) plus `FIRE`, `R`, `E`, `JMP`, `G` (grenade), `H` (health kit), `F` (melee), `C` (crouch), `Q` (swap), and `RUN` (sprint), laid out with CSS safe-area insets for mobile landscape (`844×390`). Physical phone testing remains unverified.

## Engineering

**1. Co-op over MQTT/WSS** ([`CoopManager.ts`](src/net/CoopManager.ts), [`MqttWsRelay.ts`](src/net/MqttWsRelay.ts), [`CoopProtocol.ts`](src/net/CoopProtocol.ts))
Static hosts cannot run UDP servers, and WebRTC stalls on strict NATs. A zero-dependency MQTT 3.1.1-over-WSS client uses public brokers (`broker.hivemq.com`, fallback `broker.emqx.io`) with host-authoritative state, `2s` heartbeat / `7s` watchdog, Last Will disconnects, and `CLIENT_RELAY_ALLOWED` filtering. Tradeoff: depends on third-party broker uptime and latency.

```mermaid
flowchart LR
  C1["Client"] -- "pose, shot, hit (WSS)" --> B["MQTT Broker"]
  B --> H["Host Sim"]
  H -- "zsnap, round, hb" --> B
  B --> C1
  B --> C2["Clients 2–3"]
```

**2. Static batching with exclusions** ([`MapBuilder.ts`](src/world/MapBuilder.ts), [`WorldDetail.ts`](src/world/WorldDetail.ts))
Rich props spike draw calls on integrated GPUs. `batchStaticMeshes()` merges opaque static meshes by material and shadow flag while excluding doors, window boards, stations, traps, and `bulletMeshes` (accelerated with `three-mesh-bvh`). Tradeoff: interactive objects must stay listed in `skipSet` or `userData.nzNoBatch`.

**3. GLB streaming, anim LOD & pre-warm** ([`AssetLibrary.ts`](src/game/AssetLibrary.ts), [`ZombieAnimController.ts`](src/game/ZombieAnimController.ts))
Spawning rigged zombies mid-round stalls shader compilation. `AssetLibrary` decodes Meshopt GLBs and runs `prewarmStep()` once per frame before waves hit, while `ZombieAnimController` applies `1×`/`2×`/`4×` mixer LOD and speed-synced playback. Tradeoff: higher upfront VRAM for steadier round starts.

## Performance

- **Presets:** Defaults to **`Auto (Recommended)`**, **`60 FPS`** cap, and **`PS2`** style. [`AutoQuality.ts`](src/game/AutoQuality.ts) starts at `medium` / `720p`, steps `1080p→540p→low` after two overloaded `2s` windows, and rolls back failed upgrades with a `30s` lockout. Static shadows cache between updates.
- **Weaker laptops:** Keep **Auto** (or **Balanced** / **Compatibility**), **PS2 Mode**, and a **60** or **30 FPS** cap.
- **Assets vs FPS:** `public/` ships **49 GLBs (`16.63 MB`)**, **102 `.ogg` files (`5.16 MB`)**, and **30 textures (`4.68 MB`)**. `vercel.json` caches hashed bundles immutably and assets for `24h` (`stale-while-revalidate=604800`). Local numbers in [`docs/performance/REPORT.md`](docs/performance/REPORT.md) come from SwiftShader software WebGL; physical GPU FPS and soak testing remain unverified here.

## Run locally

Requires Node.js (CI uses Node 22) and npm. No `.env` or API keys needed. Co-op connects to public HiveMQ/EMQX WSS brokers; Google Fonts falls back offline.

```bash
git clone https://github.com/kamilahmadhashmi/nacht-zero.git
cd nacht-zero
npm ci
npm run dev        # http://127.0.0.1:5173/
npm run typecheck  # tsc --noEmit
npm test           # 101 Vitest checks across 15 test files
npm run build      # dist/
npm run preview    # http://localhost:4173/
```

<details>
<summary><b>Solo Cheat Codes (disabled in co-op)</b></summary>

| Code | Effect |
| :--- | :--- |
| `kamil` | Adds `+9,999,999` points |
| `5008` | Toggles God Mode (invincible, full heal, unlimited stamina) |
| `hound` | Skips to Round 5 (3× fog + Blind Stalkers) |

</details>

## Credits and licensing

**Source code:** Created by [Kamil Ahmad Hashmi](https://github.com/kamilahmadhashmi). No top-level `LICENSE` file is currently committed (`package.json` is `"private": true`). Third-party models, textures, audio, and fonts remain under their respective licenses below and are separate from the game source code.

*Note:* This project is an independent implementation built in TypeScript and Three.js; publicly documented round-based survival mechanics (points economy, perks, Mystery Box, Pack-a-Punch, power-ups, barricades, and wave scaling) informed the design. Detailed audio notes live in [`AUDIO_IMPLEMENTATION_REPORT.md`](AUDIO_IMPLEMENTATION_REPORT.md).

<details>
<summary><b>Third-party assets, kits, textures, audio & libraries</b></summary>

### Original Blender Kit Models (`public/models/kit/`, `tools/blender/generate_kit.py`)
Created with Blender 4.2.9 LTS (`CC0` / original project assets): `kit_decon_arch.glb` (Quarantine Ward entrance), `kit_iso_curtain.glb` (isolation curtains), `kit_transformer.glb` (Generator Hall & Switchyard), `kit_rail_bogie.glb` (Containment Boxcar bogies), `kit_vent_fan.glb` (north wall exhaust fans).

### Character & Weapon Models
- **Military Operator (`player_operator.glb`, CC0 1.0):** *"Modern Infantry Soldier (Rigged)"* by **Grab3D** ([grab3d.com](https://grab3d.com/dl/soldier-rigged/soldier-rigged.glb)), simplified and compressed via `@gltf-transform/cli`.
- **Zombie Characters & Blind Stalker (CC BY 4.0):** 13 rigged models by **vinish.dev** ([zombies](https://vinish.dev/free-3d-models/zombies), [monsters](https://vinish.dev/free-3d-models/monsters)), decimated via `@gltf-transform/cli`.
- **Weapon Models (CC0 1.0 / CC BY 4.0, via [zees-games/fc-weapons](https://github.com/zees-games/fc-weapons)):** Optimized to `512×512` WebP via `@gltf-transform/cli`.
  - `pistol_2.glb`, `rifle_2.glb` — **Mateusz Sadek** (Poly Haven, **CC0 1.0**).
  - `rifle_1.glb` — **Lamoot** (OpenGameArt, **CC0 1.0**).
  - `smg_1.glb` — **Gintoki1234** (Sketchfab, **CC BY 4.0**).
  - `shotgun_1.glb` — **8sianDude** (Sketchfab, **CC BY 4.0**).
  - `shotgun_2.glb` — **chipmunkman** (Sketchfab, **CC BY 4.0**).
  - `smg_buzzsaw.glb` — **Naudaff3D** (Sketchfab, **CC BY 4.0**).

### CC0 1.0 Environment Props (`public/models/props/`)
All simplified and compressed with `EXT_meshopt_compression` and `512px` WebP textures via `@gltf-transform/cli`.

| Asset | Source URL | Creator(s) | License | Modifications / Placement |
| :--- | :--- | :--- | :--- | :--- |
| `prop_barrel.glb` (`Barrel_01`) | [polyhaven.com/a/Barrel_01](https://polyhaven.com/a/Barrel_01) | Jorge Camacho | CC0 1.0 | Loading Bay & Switchyard; simplified `0.35`, 512px WebP + meshopt |
| `prop_crate.glb` (`wooden_crate_01`) | [polyhaven.com/a/wooden_crate_01](https://polyhaven.com/a/wooden_crate_01) | James Ray Cock | CC0 1.0 | Corner cargo stacks; simplified `0.45`, 512px WebP + meshopt |
| `prop_powerbox.glb` (`power_box_01`) | [polyhaven.com/a/power_box_01](https://polyhaven.com/a/power_box_01) | Rico Cilliers, Yann Kervran | CC0 1.0 | Divider wall, Arc Trap switch & H-columns; simplified `0.35`, 512px WebP + meshopt |
| `prop_lamp_hanging.glb` (`hanging_industrial_lamp`) | [polyhaven.com/a/hanging_industrial_lamp](https://polyhaven.com/a/hanging_industrial_lamp) | Kuutti Siitonen | CC0 1.0 | Overhead caged lamps; simplified `0.35`, 512px WebP + meshopt |
| `prop_cctv.glb` (`security_camera_01`) | [polyhaven.com/a/security_camera_01](https://polyhaven.com/a/security_camera_01) | Alexander Otterbeck, Yann Kervran | CC0 1.0 | Above sector doors & bay corner; simplified `0.4`, 512px WebP + meshopt |
| `prop_shelves.glb` (`steel_frame_shelves_01`) | [polyhaven.com/a/steel_frame_shelves_01](https://polyhaven.com/a/steel_frame_shelves_01) | James Ray Cock | CC0 1.0 | Warehouse shelving; simplified `0.4`, 512px WebP + meshopt |
| `prop_ammo_box.glb` (`ammo_box`) | [polyhaven.com/a/ammo_box](https://polyhaven.com/a/ammo_box) | DanKit | CC0 1.0 | Ammo tins near wall-buys; simplified `0.4`, 512px WebP + meshopt |
| `prop_med_box.glb` (`medical_box`) | [polyhaven.com/a/medical_box](https://polyhaven.com/a/medical_box) | Ulan Cabanilla | CC0 1.0 | Beneath `[H]` Health Kit wall-buy; simplified `0.4`, 512px WebP + meshopt |
| `prop_barrier.glb` (`concrete_road_barrier`) | [polyhaven.com/a/concrete_road_barrier](https://polyhaven.com/a/concrete_road_barrier) | Amal Kumar | CC0 1.0 | Switchyard flanks; simplified `0.08`, 512px WebP + meshopt |
| `prop_extinguisher.glb` (`korean_fire_extinguisher_01`) | [polyhaven.com/a/korean_fire_extinguisher_01](https://polyhaven.com/a/korean_fire_extinguisher_01) | UM JOORIN | CC0 1.0 | H-beam column plinths; simplified `0.25`, 512px WebP + meshopt |
| `prop_jerrycan.glb` (`metal_jerrycan_green`) | [polyhaven.com/a/metal_jerrycan_green](https://polyhaven.com/a/metal_jerrycan_green) | Ulan Cabanilla | CC0 1.0 | Beside barrels & boxcar; simplified `0.28`, 512px WebP + meshopt |
| `prop_generator.glb` (`portable_generator`) | [polyhaven.com/a/portable_generator](https://polyhaven.com/a/portable_generator) | James Ray Cock | CC0 1.0 | Beside Main Power panel; simplified `0.25`, 512px WebP + meshopt |
| `prop_compressor.glb` (`old_military_compressor`) | [polyhaven.com/a/old_military_compressor](https://polyhaven.com/a/old_military_compressor) | Brian Speight | CC0 1.0 | West bay wall; simplified `0.16`, 512px WebP + meshopt |
| `prop_tool_chest.glb` (`metal_tool_chest`) | [polyhaven.com/a/metal_tool_chest](https://polyhaven.com/a/metal_tool_chest) | Yann Kervran, John Hutcheson | CC0 1.0 | East bay wall; simplified `0.35`, 512px WebP + meshopt |
| `prop_tyre.glb` (`old_tyre`) | [polyhaven.com/a/old_tyre](https://polyhaven.com/a/old_tyre) | MP | CC0 1.0 | Beside boxcar & Switchyard flanks; simplified `0.25`, 512px WebP + meshopt |
| `prop_mil_crate.glb` (`old_military_crate`) | [polyhaven.com/a/old_military_crate](https://polyhaven.com/a/old_military_crate) | Jack Mavar | CC0 1.0 | Corners & Switchyard; simplified `0.40`, 512px WebP + meshopt |
| `prop_wheelchair.glb` (`wheelchair_01`) | [polyhaven.com/a/wheelchair_01](https://polyhaven.com/a/wheelchair_01) | Garreth Dean | CC0 1.0 | Quarantine Ward; simplified `0.16`, 512px WebP + meshopt |
| `prop_hospital_bed.glb` (`old_bed_frame`) | [polyhaven.com/a/old_bed_frame](https://polyhaven.com/a/old_bed_frame) | Luca B | CC0 1.0 | Quarantine Ward; simplified `0.22`, 512px WebP + meshopt |
| `prop_office_desk.glb` (`metal_office_desk`) | [polyhaven.com/a/metal_office_desk](https://polyhaven.com/a/metal_office_desk) | Ulan Cabanilla | CC0 1.0 | Dispatch Office; simplified `0.35`, 512px WebP + meshopt |
| `prop_radio.glb` (`vintage_radio_transceiver`) | [polyhaven.com/a/vintage_radio_transceiver](https://polyhaven.com/a/vintage_radio_transceiver) | Mateusz Sadek | CC0 1.0 | Dispatch desk; simplified `0.28`, 512px WebP + meshopt |
| `prop_welding_cart.glb` (`portable_welding_cart`) | [polyhaven.com/a/portable_welding_cart](https://polyhaven.com/a/portable_welding_cart) | Georgii Gorbunov | CC0 1.0 | Generator Hall; simplified `0.20`, 512px WebP + meshopt |
| `prop_filing_cabinet.glb` (`drawer_cabinet`) | [polyhaven.com/a/drawer_cabinet](https://polyhaven.com/a/drawer_cabinet) | Ulan Cabanilla | CC0 1.0 | Dispatch Office; simplified `0.35`, 512px WebP + meshopt |
| `prop_floodlight.glb` (`flood_lights`) | [polyhaven.com/a/flood_lights](https://polyhaven.com/a/flood_lights) | James Ray Cock | CC0 1.0 | Ashen Switchyard; simplified `0.24`, 512px WebP + meshopt |

### CC0 1.0 Textures (`public/textures/`)
- `floor_worn` (`concrete_floor_worn_001`, [polyhaven.com/a/concrete_floor_worn_001](https://polyhaven.com/a/concrete_floor_worn_001)) — **Dimitrios Savva, Rico Cilliers** (CC0 1.0). World-scaled `3.4m` tile.
- `rusty_metal` (`rusty_metal_02`, [polyhaven.com/a/rusty_metal_02](https://polyhaven.com/a/rusty_metal_02)) — **Rob Tuytel** (CC0 1.0). JPEG-compressed (`q=78`).
- `boxcar_metal` (`green_metal_rust`, [polyhaven.com/a/green_metal_rust](https://polyhaven.com/a/green_metal_rust)) — **Rob Tuytel** (CC0 1.0). JPEG-compressed (`q=78`).
- Additional **Poly Haven** CC0 1.0 sets: `concrete_wall_008`, `brushed_concrete_03`, `brick_4`, `metal_grate_rusty`, `weathered_brown_planks`, `cobblestone_04`.

### Audio (`public/audio/`, CC BY 4.0 / CC0 1.0)
- *"Oculus Audio Pack 01"* by **Oculus VR, LLC** via [facebookincubator/Meta-open-sound](https://github.com/facebookincubator/Meta-open-sound) (**CC BY 4.0**, including `hound_death_2.ogg`).
- *"Beast Snarling"* (`hound_death_1.ogg`) by **Christopherderp** ([Freesound #342204](https://freesound.org/s/342204/), **CC0 1.0**).
- Curated CC0 recordings via [Deases/GunLib](https://github.com/Deases/GunLib) (Freesound CC0 authors: `elliotlp`, `qubodup`, `LeMudCrab`, `lumikon`, `serøutōnin--deprivəd`, `GFL7`, `IdkMrGarcia`, `MultiMax2121`, `Themiwa100`, `Jaszunio15`, `waxsocks`; `remington_shot.ogg` excluded due to CC BY-NC 4.0).
- [PanderMusubi/sound-effects-library-weapons](https://github.com/PanderMusubi/sound-effects-library-weapons) (**CC0 1.0**).
- [Robj1925/free-sfx-library](https://github.com/Robj1925/free-sfx-library) (**CC0 1.0**).

### Fonts & Libraries
- **Fonts (SIL OFL 1.1 / Apache 2.0):** `Rubik Dirt`, `Staatliches`, `Special Elite`, `Oswald`, `Barlow Condensed`, `JetBrains Mono` via Google Fonts.
- **Libraries:** `three` (MIT), `postprocessing` (Zlib), `n8ao` (CC0), `three.quarks` (MIT), `@dimforge/rapier3d-compat` (Apache-2.0), `resonance-audio` (Apache-2.0), `meshoptimizer` (MIT), `three-mesh-bvh` (MIT), `yuka` (MIT), `nipplejs` (MIT).

</details>
