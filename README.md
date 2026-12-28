<div align="center">

<img src=".github/screenshots/title.png" alt="NACHT ZERO — Survival Horror FPS Title Screen" width="100%" />

# **NACHT ZERO**

**Hold the line. They do not stop.**

An independent browser-based 3D first-person zombie survival horror game built in **TypeScript**, **Three.js**, **Vite**, and **Web Audio API**.

<p>
  <a href="https://nacht-zero.vercel.app/"><img src="https://img.shields.io/badge/PLAY-VERCEL-0a0a0a?style=for-the-badge&logo=vercel&logoColor=white" alt="Play on Vercel" /></a>
  <a href="https://kamilahmadhashmi.github.io/nacht-zero/"><img src="https://img.shields.io/badge/PLAY-GITHUB_PAGES-991b1b?style=for-the-badge&logo=githubpages&logoColor=white" alt="Play on GitHub Pages" /></a>
  <img src="https://img.shields.io/badge/Three.js-0.172-18181b?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js 0.172" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-1f2937?style=for-the-badge&logo=typescript&logoColor=38bdf8" alt="TypeScript 5.7" />
  <img src="https://img.shields.io/badge/Vitest-23%2F23_PASS-14532d?style=for-the-badge&logo=vitest&logoColor=4ade80" alt="23 of 23 Vitest checks passing" />
</p>

**Play Live:** [nacht-zero.vercel.app](https://nacht-zero.vercel.app/) · [kamilahmadhashmi.github.io/nacht-zero](https://kamilahmadhashmi.github.io/nacht-zero/)

Created by **[Kamil Ahmad Hashmi](https://github.com/kamilahmadhashmi)**

</div>

---

## Table of Contents

- [Gameplay Preview](#gameplay-preview)
- [Core Systems](#core-systems)
- [Enemies & AI](#enemies--ai)
- [Co-op Multiplayer](#co-op-multiplayer)
- [Weapons & Combat](#weapons--combat)
- [Ashen Depot & Economy](#ashen-depot--economy)
- [Controls](#controls)
- [Architecture & Tech Stack](#architecture--tech-stack)
- [Performance & Asset Footprint](#performance--asset-footprint)
- [Run Locally](#run-locally)
- [Project Structure](#project-structure)
- [Roadmap](#roadmap)
- [Inspiration & Credits](#inspiration--credits)
- [License & Repository Notes](#license--repository-notes)

---

## Gameplay Preview

<p align="center">
  <img src=".github/screenshots/gameplay.gif" alt="Live gameplay capture inside Ashen Depot showing movement, grenade throw, and Round 5 fog transition" width="88%" />
</p>

| In-Game HUD (`[H]` Health Kits & `[G]` Grenades) | PS2 Survival-Horror vs Modern Crisp Mode |
| :---: | :---: |
| <img src=".github/screenshots/hud.png" alt="Ashen Depot HUD showing health bar, points, round tally, Ironhand M11, health kit badge, and grenade pips" width="100%" /> | <img src=".github/screenshots/visual-modes.png" alt="Side-by-side comparison of default PS2 Survival-Horror mode and Modern Crisp mode" width="100%" /> |
| *Minimal tactical HUD with live FPS counter, zone status, `[H] + 5` kits, and `[G]` grenade pips* | *Fused single-pass PS2 shader (Bayer dithering, scanlines, chroma bleed, internal resolution scaling) selectable in Settings* |

---

## Core Systems

| System | Implementation |
| :--- | :--- |
| **Rendering & Atmosphere** | `pmndrs/postprocessing` composer, `N8AO` contact shadows, custom height-fog shader patch (`src/render/HeightFogShader.ts`), lightning silhouette flashes (`LightningSystem.ts`), low-HP/damage dread effects, and toggleable **PS2 Survival-Horror** mode (`Ps2Effect.ts`, default). |
| **Round Progression & Fog** | Persistent slate-blue bunker fog on every round. Every **5th round (5, 10, 15, ...)** smoothly escalates to **3x fog density**, dimmer flickering lighting, colder ambience, and packs of **Blind Stalkers (Hounds)**. |
| **Physics & Gore** | `@dimforge/rapier3d-compat` WASM rigid-body physics (`PhysicsWorld.ts`) for grenade bank-shots and flying shattered barricade planks, paired with `three.quarks` batched particles (`QuarksVfx.ts`), pooled impacts (`ParticleSystem.ts`), viscera/bone gibs, and floor blood pools. |
| **Spatial Audio** | **102 studio-recorded `.ogg` files (`5.16 MB`)** across 5 independent buses (`master`, `sfx`, `ambience`, `ui`, `music`), pause low-pass ducking, dual indoor/outdoor convolution reverbs, HRTF 3D panning, **Google Resonance Audio** room reverb & closed-door occlusion, procedural Round-5 sub-bass drones (`ProceduralDrone.ts`), and **9 unique weapon firing profiles**. See [`AUDIO_IMPLEMENTATION_REPORT.md`](./AUDIO_IMPLEMENTATION_REPORT.md). |
| **Title Screen & UI** | Distressed 35mm horror presentation with SVG `<feTurbulence>` eroded typography, animated film grain & projector scratches, live 3D orbit camera over Ashen Depot, and decoupled DOM controller (`HudController.ts`). |
| **Mobile Support** | Built-in twin-stick touch controls via `nipplejs` (`TouchControls.ts`). |

---

## Enemies & AI

Navigation uses a dynamic grid flow-field (`src/world/Pathfinder.ts`) that blocks locked doors until purchased and prevents spawns behind sealed sectors, combined with `yuka` crowd separation (`SeparationBehavior`) and flanking offsets so hordes split around pillars and the railyard boxcar.

<p align="center">
  <img src=".github/screenshots/horde.png" alt="Six animated horror zombie variants from the 13-model roster" width="96%" />
</p>

| Archetype | Behavior & Threat Profile |
| :--- | :--- |
| **Walkers & Variants** (`soldier`, `walker`, `nurse`, `woman`, `worker`, `prisoner`, `office`) | Standard horde that strips barricade planks one by one and executes a **3-phase window climb/vault** (`src/game/ZombieModels.ts`) with tracked head hitboxes and mid-vault death drops. |
| **Runner / Rotten** | Fast sprinters unlocked from Round 2 (`0.85x` HP, up to `1.38x` base speed). |
| **Crawler** | Low-profile ambusher unlocked from Round 2 (`0.8x` HP, `1.12x` speed). |
| **Bloated** | Heavy sponge unlocked from Round 3 (`1.45x` HP, `0.72x` speed). |
| **Brute** | Armored tank unlocked from Round 4 (`3.1x` HP, `1.35x` hit damage, wide `1.8m` reach). |
| **Blind Stalker (Hound)** | Spawns in packs every **5th round** (`0.72x` HP, up to **`7.4 m/s`** sprint, **`1.28x`** hit damage, `0.68s` attack cooldown, `1.68m` lunge reach, `0.24s` readable windup, predatory acceleration & weave). **Completely immune to the Boiler Arc Gate** and plays its own unique dying growl/roar audio (`hound_death_1.ogg` / `hound_death_2.ogg`) exactly once on death. |

<p align="center">
  <img src=".github/screenshots/stalker.png" alt="Blind Stalker creature animations: run, attack, and death" width="90%" />
</p>

---

## Co-op Multiplayer

Zero-setup **2–4 player cross-network co-op** runs directly from static hosting (Vercel or GitHub Pages) over a custom, zero-dependency **MQTT 3.1.1-over-WSS** relay client (`src/net/MqttWsRelay.ts`, primary `wss://broker.hivemq.com:8884/mqtt`, fallback `wss://broker.emqx.io:8084/mqtt`). No account, port forwarding, or backend server required.

- **Lobby Flow:** Open **CO-OP**, host generates a 5-character squad code; teammates enter the code to sync into the live round.
- **Rules:** Host-authoritative zombies (`12 Hz` snapshot sync), friendly fire **off**, cheat codes **disabled** in co-op, downed bleedout + hold-`E` teammate revive, and clean disconnect via MQTT Last Will if the host drops.
- **Operator Avatar:** Remote squadmates render as the **Grab3D Modern Infantry Soldier** (`public/models/player_operator.glb`, CC0 1.0 — **`705 KB`**, `22,314 tris`, **1 mesh / 1 draw call**), animated with mocap `walk`/`run` legs and procedural two-handed weapon-ready upper-body poses (`aimOperatorBone`) matched to each teammate's live equipped firearm.

<p align="center">
  <img src=".github/screenshots/operator.png" alt="Rigged CC0 military operator co-op avatar showing rifle 3/4 front, side profile, and raised pistol stance" width="92%" />
</p>

---

## Weapons & Combat

All 9 weapons are wall-buyable inside Ashen Depot, upgradeable at Pack-a-Punch, and backed by unique primary firing recordings (enforced by Vitest in `tests/core.test.ts`). First-person viewmodels feature cached procedural PBR battle-scarred military sleeves, stitched wrist lacerations, blood-stained right-arm bandage, and a glowing tritium left-wrist watch (`src/game/ArmTextures.ts`).

<p align="center">
  <img src=".github/screenshots/weapons.png" alt="Upgraded PBR firearm models held by battle-scarred tactical arms" width="100%" />
</p>

| Weapon | Class | Mag / Reserve | Damage (Head) | Wall / Ammo | PaP Form | PaP Damage / Ammo |
| :--- | :--- | :---: | :---: | :---: | :--- | :---: |
| **IRONHAND M11** | Pistol | `8 / 80` | `32` (`2.5x`) | `200 / 100` | `DUALBREAKER` | `165` (explosive) / `2250` |
| **STAHL K98** | Bolt Rifle | `5 / 45` | `118` (`3.2x`) | `250 / 125` | `THUNDERBOLT` | `380` / `2250` |
| **VIPER MP-40** | SMG | `32 / 192` | `44` (`2.4x`) | `500 / 250` | `TEMPEST-X` | `115` / `2250` |
| **TRENCHER M97** | Shotgun | `6 / 42` | `34 x 8` (`1.85x`) | `750 / 375` | `HELLSWEEPER` | `62 x 12` / `2250` |
| **VALKYRIE STG** | Assault Rifle | `30 / 180` | `66` (`2.6x`) | `900 / 450` | `ARCHANGEL` | `165` / `2250` |
| **BUZZSAW 71** | Drum-Mag SMG | `71 / 355` | `42` (`2.5x`) | `1250 / 625` | `ANNIHILATOR` | `105` / `2250` |
| **WRAITH MG-42** | LMG | `100 / 400` | `78` (`2.4x`) | `1750 / 875` | `LEVIATHAN` | `195` / `2250` |
| **SOLARIS RAY-X** | Wonder Weapon | `20 / 140` | `340` (splash) | `3000 / 1500` | `SOLARIS MK-II` | `720` (splash) / `2500` |
| **TESLA-9 VOLT** | Wonder Weapon | `4 / 24` | `9999` (5-chain) | `4250 / 2125` | `STORMFORGE DG-3` | `9999` (9-chain) / `2750` |

<p align="center">
  <img src=".github/screenshots/arms.png" alt="Close-up of battle-scarred tactical arms, bloodied bandage, and tritium wrist watch on Buzzsaw 71" width="90%" />
</p>

---

## Ashen Depot & Economy

**Ashen Depot** (`depot`) connects **Loading Bay 04** (starting interior with 3 barricaded windows and figure-8 steel columns) to the open **Ashen Switchyard** (2 breach windows, central freight boxcar, Mystery Box, Pack-a-Punch Forge, and high-tier wall-buys).

| Interactable | Cost | Effect |
| :--- | :---: | :--- |
| **West Rail Gate** | `375 PTS` | Unlocks blast door to Ashen Switchyard |
| **East Freight Debris** | `500 PTS` | Clears debris passage to Ashen Switchyard |
| **Boiler Arc Gate** (`depot_east_gate`) | `500 PTS` | Activates door-frame electric bars (`18s` active, `18s` cooldown). Kills normal zombies; **hounds are immune** |
| **First-Aid Kit** (`[H]`, start `5`, max `5`) | `50 PTS` | Instant restore to max health |
| **Frag Grenade** (`[G]`, start `2`, max `5`) | `50 PTS` | Physical bouncing grenade with fuse spark & radial blast |
| **Mystery Box** | `475 PTS` | Weighted random weapon roll excluding held weapons |
| **Pack-a-Punch Forge** | `2500 PTS` | Upgrades active weapon (requires main power ON) |
| **Perks** (`5` total) | `250 – 1500 PTS` | **Lazarus Serum** (`250`, self-revive max 3), **Brass Overdrive** (`1000`, +35% ROF / +25% DMG), **Marathon Elixir** (`1000`, +25% sprint & stamina), **Ironblood Tonic** (`1250`, `100 → 250` max HP), **Quicksilver Brew** (`1500`, 50% faster reload) |

<p align="center">
  <img src=".github/screenshots/arc-trap.png" alt="Active Boiler Arc Gate electric bars mounted flush inside the Ashen Depot doorway frame" width="60%" />
</p>

**Difficulty Modes:** `RECRUIT` (`0.62x` HP, `0.78x` speed, `22` hit dmg, `1.4x` points), `SOLDIER` (`1.0x`, `50` hit dmg, default), `NIGHTMARE` (`1.35x` HP, `1.15x` speed, `55` hit dmg, `+6` spawn cap bonus).

---

## Controls

| Action | Key |
| :--- | :--- |
| Move | `W` `A` `S` `D` |
| Aim | Mouse (Pointer Lock) or `Arrow Keys` / `J` `L` |
| Fire | `Left Click` or `Enter` |
| Aim Down Sights | `Right Click` |
| Sprint | `Shift` |
| Jump / Crouch / Slide | `Space` / `C` (`Ctrl`) |
| Reload | `R` |
| Interact / Buy / Repair / Revive | `E` (hold to revive teammate) |
| Knife / Melee | `F` or `V` |
| Throw Grenade | `G` (single press; repeat-guarded) |
| Use Health Pack | `H` (single press; repeat-guarded) |
| Switch Weapon | `1`, `2`, `Q`, or Mouse Wheel |
| Pause / Resume | `Esc` or `P` |

<details>
<summary><b>Solo Cheat Codes (disabled during co-op multiplayer)</b></summary>

| Code | Effect |
| :--- | :--- |
| `kamil` | Adds `+9,999,999` points |
| `5008` | Toggles God Mode (invincible, full heal, unlimited stamina) |
| `hound` | Skips directly to **Round 5** (3x fog + Blind Stalkers) |

</details>

---

## Architecture & Tech Stack

```mermaid
flowchart TD
  Main["src/main.ts"] --> Engine["src/game/GameEngine.ts"]
  Engine --> Assets["AssetLibrary.ts (GLB + Meshopt)"]
  Engine --> Render["RenderPipeline.ts (N8AO + PS2 + PostFX)"]
  Engine --> Audio["AudioEngine.ts (HRTF + Resonance + Drone)"]
  Engine --> World["MapBuilder.ts + Pathfinder.ts"]
  Engine --> Physics["PhysicsWorld.ts (Rapier WASM)"]
  Engine --> Net["CoopManager.ts + MqttWsRelay.ts"]
  Engine --> HUD["HudController.ts + TouchControls.ts"]
```

| Category | Packages (`package.json`) |
| :--- | :--- |
| **3D & Post-FX** | `three` `0.172`, `postprocessing` `6.39`, `n8ao` `2.1`, `three.quarks` `0.16`, `three-mesh-bvh` `0.10` |
| **Physics & AI** | `@dimforge/rapier3d-compat` `0.21`, `yuka` `0.7` |
| **Audio** | Web Audio API + `resonance-audio` `1.0` |
| **Compression & Input** | `meshoptimizer` `1.3`, `nipplejs` `1.0` |
| **Networking** | Zero-dependency MQTT 3.1.1-over-WSS client (`src/net/MqttWsRelay.ts`) |
| **Tooling & Tests** | `vite` `6.0`, `typescript` `5.7`, `vitest` `2.1` |

---

## Performance & Asset Footprint

Measured directly from the local repository and `vite build` output:

- **3D Models (`public/models/`):** `21` `.glb` files — **`17.04 MB`** total (`EXT_meshopt_compression` + quantized buffers; `player_operator.glb` simplified from `13.57 MB` to **`705 KB`** with 1024px WebP textures).
- **Audio (`public/audio/`):** `102` `.ogg` files — **`5.16 MB`** total, decoded progressively after first user interaction.
- **Production Bundle (`vite build`):**
  - `index` app chunk: `483.72 kB` (`157.59 kB` gzip)
  - `three-core`: `646.26 kB` (`165.93 kB` gzip)
  - `postfx`: `282.48 kB` (`122.70 kB` gzip)
  - `quarks`: `149.76 kB` (`34.49 kB` gzip)
  - `resonance-audio` (lazy): `128.92 kB` (`38.99 kB` gzip)
  - `yuka`: `42.50 kB` (`11.45 kB` gzip)
  - `rapier` WASM: `4,336.69 kB` (`1,645.15 kB` gzip)
- **Laptop Optimizations:** Default **PS2 mode** renders at reduced internal resolution (`540p`/`460p`/`380p`), template-level height-fog shader patching avoids per-spawn shader recompilation, staggered **1-GLB-per-frame GPU pre-warming** prevents Round 1–5 spawn hitches, `powerMode` throttles work in menus/paused/hidden tabs, and voice/particle pools cap active allocations.

---

## Run Locally

```bash
git clone https://github.com/kamilahmadhashmi/nacht-zero.git
cd nacht-zero
npm ci
npm run dev        # Local dev server (http://127.0.0.1:5173/)
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm test           # Run 23 Vitest unit tests
npm run build      # Typecheck + production bundle to dist/
npm run preview    # Preview built dist/ at http://localhost:4173/
```

Every push to `main` runs `typecheck → test → build` and auto-deploys to **GitHub Pages** via [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) and to **Vercel** (`https://nacht-zero.vercel.app/`).

---

## Project Structure

```text
nacht-zero/
├── .github/
│   ├── screenshots/              # Verified gameplay captures & GIF
│   └── workflows/deploy.yml      # GitHub Pages CI/CD pipeline
├── public/
│   ├── audio/                    # 102 CC0 / CC BY 4.0 spatial OGG files (5.16 MB)
│   ├── models/                   # 13 zombie/stalker GLBs + operator GLB + 7 weapon GLBs
│   └── textures/                 # PBR brick, concrete, steel, wood & mud maps
├── src/
│   ├── audio/                    # AudioEngine, WeaponAudioProfiles, ProceduralDrone
│   ├── game/                     # GameEngine, AssetLibrary, ArmTextures, WeaponModels,
│   │                             # ZombieModels, GrenadeModel, ParticleSystem, QuarksVfx,
│   │                             # PhysicsWorld, constants, storage, types
│   ├── net/                      # CoopManager, CoopProtocol, MqttWsRelay
│   ├── render/                   # RenderPipeline, Ps2Effect, HeightFogShader, LightningSystem
│   ├── styles/                   # main.css (title screen, 35mm grain, HUD, mobile)
│   ├── types/                    # Ambient declarations (n8ao, resonance-audio, yuka)
│   ├── ui/                       # HudController, TouchControls
│   ├── world/                    # MapData, MapBuilder, Pathfinder, TextureFactory
│   └── main.ts                   # Entrypoint
├── tests/
│   ├── coop.test.ts              # 8 Vitest checks (protocol, squad wipe, targeting)
│   └── core.test.ts              # 15 Vitest checks (AI, doors, traps, fog, audio, hounds)
├── AUDIO_IMPLEMENTATION_REPORT.md
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Roadmap

- Expand per-floor surface audio mapping (`metal` / `wood` footstep and shell-casing banks are already preloaded and ready in `AudioEngine.ts`).
- Add per-stride zombie footsteps and dragging audio synced to skeletal animation cycles.
- Add dedicated pump-shotgun and MG-42 live-fire recordings if CC0 equivalents become available (existing `remington_shot.ogg` remains excluded due to CC BY-NC 4.0).
- Complete a human listening/mixing pass on headphones for automatic-fire blend tuning in `WeaponAudioProfiles.ts`.
- Add a repository `LICENSE` file and `CONTRIBUTING.md` guidelines.

---

## VISUAL ASSETS & OPEN-SOURCE INSPIRATION

Every added environment prop and photoscanned material in the **PROJECT NIGHTMARE** visual overhaul is **CC0 1.0 Public Domain**, optimized via `@gltf-transform/cli` (`EXT_meshopt_compression` + 512px WebP textures, **`~1.13 MB`** total across all 9 props) and PIL JPEG optimization for integrated-GPU performance.

### CC0 1.0 Environment Props (`public/models/props/`)

| Asset | Source URL | Creator(s) | License | Integration & Modifications |
| :--- | :--- | :--- | :--- | :--- |
| `prop_barrel.glb` (`Barrel_01`) | [polyhaven.com/a/Barrel_01](https://polyhaven.com/a/Barrel_01) | Jorge Camacho | CC0 1.0 | Loading Bay corners & Switchyard flanks (replaces primitive red cylinders); simplified `0.35`, 512px WebP + meshopt (`112.7 KB`) |
| `prop_crate.glb` (`wooden_crate_01`) | [polyhaven.com/a/wooden_crate_01](https://polyhaven.com/a/wooden_crate_01) | James Ray Cock | CC0 1.0 | Corner cargo stacks matching static crate colliders; simplified `0.45`, 512px WebP + meshopt (`110.8 KB`) |
| `prop_powerbox.glb` (`power_box_01`) | [polyhaven.com/a/power_box_01](https://polyhaven.com/a/power_box_01) | Rico Cilliers, Yann Kervran | CC0 1.0 | Mounted beside divider wall, Arc Trap switch & central H-columns; simplified `0.35`, 512px WebP + meshopt (`167.8 KB`) |
| `prop_lamp_hanging.glb` (`hanging_industrial_lamp`) | [polyhaven.com/a/hanging_industrial_lamp](https://polyhaven.com/a/hanging_industrial_lamp) | Kuutti Siitonen | CC0 1.0 | Overhead caged industrial lamp fixtures clearing central HVAC duct; simplified `0.35`, 512px WebP + meshopt (`167.4 KB`) |
| `prop_cctv.glb` (`security_camera_01`) | [polyhaven.com/a/security_camera_01](https://polyhaven.com/a/security_camera_01) | Alexander Otterbeck, Yann Kervran | CC0 1.0 | Wall-mounted above locked sector doors & bay corner, tilted downward; simplified `0.4`, 512px WebP + meshopt (`106.3 KB`) |
| `prop_shelves.glb` (`steel_frame_shelves_01`) | [polyhaven.com/a/steel_frame_shelves_01](https://polyhaven.com/a/steel_frame_shelves_01) | James Ray Cock | CC0 1.0 | Flush warehouse shelving along non-blocking side walls; simplified `0.4`, 512px WebP + meshopt (`65.3 KB`) |
| `prop_ammo_box.glb` (`ammo_box`) | [polyhaven.com/a/ammo_box](https://polyhaven.com/a/ammo_box) | DanKit | CC0 1.0 | Military ammo tins on crates & shelves near wall-buys; simplified `0.4`, 512px WebP + meshopt (`63.0 KB`) |
| `prop_med_box.glb` (`medical_box`) | [polyhaven.com/a/medical_box](https://polyhaven.com/a/medical_box) | Ulan Cabanilla | CC0 1.0 | Vintage medical crate beneath `[H]` Health Kit wall-buy; simplified `0.4`, 512px WebP + meshopt (`101.7 KB`) |
| `prop_barrier.glb` (`concrete_road_barrier`) | [polyhaven.com/a/concrete_road_barrier](https://polyhaven.com/a/concrete_road_barrier) | Amal Kumar | CC0 1.0 | Weathered jersey barriers along Switchyard flanks; simplified `0.08`, 512px WebP + meshopt (`128.9 KB`) |
| `prop_extinguisher.glb` (`korean_fire_extinguisher_01`) | [polyhaven.com/a/korean_fire_extinguisher_01](https://polyhaven.com/a/korean_fire_extinguisher_01) | UM JOORIN | CC0 1.0 | Seated on floor in front of riveted H-beam column plinths; simplified `0.25`, 512px WebP + meshopt (`195.2 KB`, `2,576 tris`) |
| `prop_jerrycan.glb` (`metal_jerrycan_green`) | [polyhaven.com/a/metal_jerrycan_green](https://polyhaven.com/a/metal_jerrycan_green) | Ulan Cabanilla | CC0 1.0 | Military fuel cans beside barrels & derailed freight boxcar; simplified `0.28`, 512px WebP + meshopt (`145.1 KB`, `2,697 tris`) |
| `prop_generator.glb` (`portable_generator`) | [polyhaven.com/a/portable_generator](https://polyhaven.com/a/portable_generator) | James Ray Cock | CC0 1.0 | Diesel generator beside Main Power disconnect panel; simplified `0.25`, 512px WebP + meshopt (`237.7 KB`) |
| `prop_compressor.glb` (`old_military_compressor`) | [polyhaven.com/a/old_military_compressor](https://polyhaven.com/a/old_military_compressor) | Brian Speight | CC0 1.0 | Weathered olive military compressor on West bay wall; simplified `0.16`, 512px WebP + meshopt (`261.7 KB`) |
| `prop_tool_chest.glb` (`metal_tool_chest`) | [polyhaven.com/a/metal_tool_chest](https://polyhaven.com/a/metal_tool_chest) | Yann Kervran, John Hutcheson | CC0 1.0 | Heavy steel mechanic drawer chest on East bay wall; simplified `0.35`, 512px WebP + meshopt (`129.2 KB`) |
| `prop_tyre.glb` (`old_tyre`) | [polyhaven.com/a/old_tyre](https://polyhaven.com/a/old_tyre) | MP | CC0 1.0 | Worn rubber tyres beside freight boxcar & Switchyard flanks; simplified `0.25`, 512px WebP + meshopt (`101.5 KB`) |
| `prop_mil_crate.glb` (`old_military_crate`) | [polyhaven.com/a/old_military_crate](https://polyhaven.com/a/old_military_crate) | Jack Mavar | CC0 1.0 | Olive military supply crates grounding corners & Switchyard; simplified `0.40`, 512px WebP + meshopt (`153.1 KB`) |
| `prop_wheelchair.glb` (`wheelchair_01`) | [polyhaven.com/a/wheelchair_01](https://polyhaven.com/a/wheelchair_01) | Garreth Dean | CC0 1.0 | Abandoned wheelchair inside Quarantine Ward; simplified `0.16`, 512px WebP + meshopt (`163.3 KB`) |
| `prop_hospital_bed.glb` (`old_bed_frame`) | [polyhaven.com/a/old_bed_frame](https://polyhaven.com/a/old_bed_frame) | Luca B | CC0 1.0 | Rusty institutional bed frame inside Quarantine Ward; simplified `0.22`, 512px WebP + meshopt (`190.8 KB`) |
| `prop_office_desk.glb` (`metal_office_desk`) | [polyhaven.com/a/metal_office_desk](https://polyhaven.com/a/metal_office_desk) | Ulan Cabanilla | CC0 1.0 | Steel desk inside Dispatch Office; simplified `0.35`, 512px WebP + meshopt (`76.6 KB`) |
| `prop_radio.glb` (`vintage_radio_transceiver`) | [polyhaven.com/a/vintage_radio_transceiver](https://polyhaven.com/a/vintage_radio_transceiver) | Mateusz Sadek | CC0 1.0 | Military radio transceiver on Dispatch desk; simplified `0.28`, 512px WebP + meshopt (`405.0 KB`) |
| `prop_welding_cart.glb` (`portable_welding_cart`) | [polyhaven.com/a/portable_welding_cart](https://polyhaven.com/a/portable_welding_cart) | Georgii Gorbunov | CC0 1.0 | Welding cart inside Generator Hall; simplified `0.20`, 512px WebP + meshopt (`139.3 KB`) |
| `prop_filing_cabinet.glb` (`drawer_cabinet`) | [polyhaven.com/a/drawer_cabinet](https://polyhaven.com/a/drawer_cabinet) | Ulan Cabanilla | CC0 1.0 | Metal filing cabinet inside Dispatch Office; simplified `0.35`, 512px WebP + meshopt (`128.0 KB`) |
| `prop_floodlight.glb` (`flood_lights`) | [polyhaven.com/a/flood_lights](https://polyhaven.com/a/flood_lights) | James Ray Cock | CC0 1.0 | Portable maintenance floodlight in Ashen Switchyard; simplified `0.24`, 512px WebP + meshopt (`487.7 KB`) |

### CC0 1.0 Photoscanned PBR Textures (`public/textures/`)

| Texture Set | Source URL | Creator(s) | License | Integration & Modifications |
| :--- | :--- | :--- | :--- | :--- |
| `floor_worn` (`concrete_floor_worn_001`) | [polyhaven.com/a/concrete_floor_worn_001](https://polyhaven.com/a/concrete_floor_worn_001) | Dimitrios Savva, Rico Cilliers | CC0 1.0 | Loading Bay 04 cracked industrial concrete floor with world-scaled meter UVs (`3.4m` tile) |
| `rusty_metal` (`rusty_metal_02`) | [polyhaven.com/a/rusty_metal_02](https://polyhaven.com/a/rusty_metal_02) | Rob Tuytel | CC0 1.0 | Overhead steel trusses, conduit pipes, window security bars, boxcar ribs/rails; JPEG-compressed (`q=78`) |
| `boxcar_metal` (`green_metal_rust`) | [polyhaven.com/a/green_metal_rust](https://polyhaven.com/a/green_metal_rust) | Rob Tuytel | CC0 1.0 | Corrugated weathered rail freight boxcar body in Ashen Switchyard; JPEG-compressed (`q=78`) |

### Procedural Architecture & Storytelling (`src/world/WorldDetail.ts`)
- World-scaled box/plane UV projection (`applyWorldBoxUVs`, `applyWorldPlaneUVs`) eliminating stretched brick/concrete across walls while preserving `0..1` UVs on stenciled blast doors.
- Instanced concrete baseboard curbing & dado rails, riveted H-beam columns with concrete plinths/hazard collars/gusset knee-braces, steel door surrounds with emergency beacons, overhead HVAC ducting, sagging catenary cables, fluorescent tube fixtures, detailed freight boxcar on twin rails & timber sleepers, distant industrial skyline silhouettes, thin glossy rainwater sheen puddles, blood drag trails, oil stains, and wall moisture leak streaks.

---

## Inspiration & Credits

this project is an **independent original implementation** built from scratch in TypeScript and Three.js without copying proprietary source code or assets. Publicly documented survival mechanics (points economy, perks, Mystery Box, Pack-a-Punch, power-ups, barricades, and round progression) informed the design.

*Verification note:* Automated live navigation to `https://nzp.gay/` encountered `net::ERR_CONNECTION_RESET` in the build environment.

### Third-Party Assets & Libraries
- **Military Operator Model (CC0 1.0):** `"Modern Infantry Soldier (Rigged)"` (`player_operator.glb`) by **Grab3D** ([grab3d.com](https://grab3d.com/dl/soldier-rigged/soldier-rigged.glb)), simplified & compressed via `@gltf-transform/cli`.
- **Zombie Characters & Blind Stalker (CC BY 4.0):** 13 rigged models by **vinish.dev** ([zombies](https://vinish.dev/free-3d-models/zombies), [monsters](https://vinish.dev/free-3d-models/monsters)), decimated via `@gltf-transform/cli`.
- **Weapon Models (CC0 1.0 / CC BY 4.0, via [zees-games/fc-weapons](https://github.com/zees-games/fc-weapons)):**
  - `pistol_2.glb`, `rifle_2.glb` — **Mateusz Sadek** (Poly Haven, **CC0 1.0**).
  - `rifle_1.glb` — **Lamoot** (OpenGameArt, **CC0 1.0**).
  - `smg_1.glb` — **Gintoki1234** (Sketchfab, **CC BY 4.0**).
  - `shotgun_1.glb` — **8sianDude** (Sketchfab, **CC BY 4.0**).
  - `shotgun_2.glb` — **chipmunkman** (Sketchfab, **CC BY 4.0**).
  - `smg_buzzsaw.glb` — **Naudaff3D** (Sketchfab, **CC BY 4.0**).
- **Environment Textures (CC0 1.0):** [Poly Haven](https://polyhaven.com/) (`concrete_wall_008`, `brushed_concrete_03`, `brick_4`, `metal_grate_rusty`, `weathered_brown_planks`, `cobblestone_04`).
- **Audio (CC BY 4.0 / CC0 1.0):**
  - `"Oculus Audio Pack 01"` by **Oculus VR, LLC** via [facebookincubator/Meta-open-sound](https://github.com/facebookincubator/Meta-open-sound) (**CC BY 4.0**, including `hound_death_2.ogg`).
  - `"Beast Snarling"` (`hound_death_1.ogg`) by **Christopherderp** ([Freesound #342204](https://freesound.org/s/342204/), **CC0 1.0**).
  - Curated CC0 weapon/foley recordings via [Deases/GunLib](https://github.com/Deases/GunLib) (Freesound CC0 authors: `elliotlp`, `qubodup`, `LeMudCrab`, `lumikon`, `serøutōnin--deprivəd`, `GFL7`, `IdkMrGarcia`, `MultiMax2121`, `Themiwa100`, `Jaszunio15`, `waxsocks`; `remington_shot.ogg` excluded due to CC BY-NC 4.0), [PanderMusubi/sound-effects-library-weapons](https://github.com/PanderMusubi/sound-effects-library-weapons) (**CC0 1.0**), and [Robj1925/free-sfx-library](https://github.com/Robj1925/free-sfx-library) (**CC0 1.0**).
- **Fonts (SIL OFL 1.1 / Apache 2.0):** `Rubik Dirt`, `Staatliches`, `Special Elite`, `Oswald`, `Barlow Condensed`, `JetBrains Mono` via Google Fonts.
- **Libraries:** `three` (MIT), `postprocessing` (Zlib), `n8ao` (CC0), `three.quarks` (MIT), `@dimforge/rapier3d-compat` (Apache-2.0), `resonance-audio` (Apache-2.0), `meshoptimizer` (MIT), `three-mesh-bvh` (MIT), `yuka` (MIT), `nipplejs` (MIT).

---

## License & Repository Notes

- **Project License:** No top-level `LICENSE` file is currently committed (`package.json` is `"private": true`). Third-party models, textures, and audio remain under their respective CC0 1.0 / CC BY 4.0 licenses listed above.
- **Suggested GitHub Repo Metadata:**
  - *Description:* `Browser-based 3D zombie survival horror FPS built with Three.js, TypeScript, Rapier WASM, HRTF spatial audio, PS2 mode, and zero-setup WSS co-op.`
  - *Topics:* `threejs` `typescript` `fps` `zombie-survival` `survival-horror` `webgl` `vite` `rapier` `web-audio` `multiplayer` `ps2-aesthetic`
- **Recommended Files to Add:** `LICENSE` (e.g., MIT for original code), `CONTRIBUTING.md`, and removing unused `.github/screenshots/buzzsaw.png` once superseded if you want a smaller media folder.
