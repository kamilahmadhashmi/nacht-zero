<div align="center">

<a href="https://nacht-zero.vercel.app/">
  <img src="docs/readme/banners/hero-black-archive.jpg" alt="NACHT ZERO — Incident Archive Sector 04: Ashen Depot" width="100%" />
</a>

<br /><br />

<a href="https://nacht-zero.vercel.app/"><img src="docs/readme/buttons/btn-play.svg" alt="Play Now on Vercel" height="46" /></a>&nbsp;
<a href="https://kamilahmadhashmi.github.io/nacht-zero/"><img src="docs/readme/buttons/btn-mirror.svg" alt="Play Mirror on GitHub Pages" height="46" /></a>&nbsp;
<a href="#gameplay-footage"><img src="docs/readme/buttons/btn-footage.svg" alt="Gameplay Footage" height="46" /></a>&nbsp;
<a href="#controls"><img src="docs/readme/buttons/btn-controls.svg" alt="Controls" height="46" /></a>&nbsp;
<a href="#under-the-hood"><img src="docs/readme/buttons/btn-arch.svg" alt="Engineering Specs" height="46" /></a>&nbsp;
<a href="https://github.com/kamilahmadhashmi/nacht-zero/issues"><img src="docs/readme/buttons/btn-issue.svg" alt="Report an Issue" height="46" /></a>

<br /><br />

<sub><b>INCIDENT DOSSIER 07</b> &nbsp;·&nbsp; SOLO &amp; 2–4 PLAYER CO-OP &nbsp;·&nbsp; THREE.JS · RAPIER3D · WEB AUDIO &nbsp;·&nbsp; <b>MADE BY KAMIL</b></sub>

</div>

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 01 · The Incident

> The evacuation ended at **03:17**.  
> The emergency broadcasts continued for another six hours.  
> Something inside the depot is still answering.

**NACHT ZERO** is a round-based survival-horror FPS set inside **Ashen Depot** (`Quarantine Transfer Facility 04`), a decommissioned late-1980s railway quarantine complex. It runs directly in desktop and mobile browsers — no downloads, no plugins, no accounts — with solo and 2–4 player co-op over WebSockets.

- **Primary Deployment:** [nacht-zero.vercel.app](https://nacht-zero.vercel.app/)
- **Mirror (GitHub Pages):** [kamilahmadhashmi.github.io/nacht-zero](https://kamilahmadhashmi.github.io/nacht-zero/)
- **Content Advisory:** Intended for **mature audiences (18+)**. Includes psychological horror, fictional violence, unsettling spatial audio, and an in-game reduced-intensity mode (`ENTER · REDUCED`).

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 02 · Gameplay Footage

<div align="center">
  <img src="docs/readme/animations/gameplay-preview.gif" alt="NACHT ZERO real-time gameplay preview in Loading Bay 04 with approaching infected" width="88%" />
  <br />
  <sub><i>Captured directly from the production build — Loading Bay 04, active pursuit, real-time flashlight &amp; fog.</i></sub>
</div>

<br />

| Active Combat &amp; Escalation Montage | Main Power: Offline vs. Online |
| :---: | :---: |
| <img src="docs/readme/gameplay/montage-core.jpg" alt="2x2 gameplay montage: Loading Bay 04, active combat, round 5 escalation, and Containment Boxcar" width="100%" /> | <img src="docs/readme/gameplay/power-before-after.jpg" alt="Matched camera comparison in Loading Bay 04 with main power offline left and online right" width="100%" /> |
| <sub><i>Four states of an Ashen Depot run — 500 HP base, 9 weapons, round-5 fog escalation, steel boxcar.</i></sub> | <sub><i>Flipping the diesel generator illuminates the depot and enables perks, but opens both flanks.</i></sub> |

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 03 · Core Survival Mechanics

| System | Implementation |
| :--- | :--- |
| **Health &amp; Utility** | Start with **`500 HP`** (`750 HP` with Juggernog), **`5`** `[H]` medkits, **`2`** `[G]` frag grenades (max `5`), and `500 PTS`. |
| **Points &amp; Economy** | Earn points per hit, kill, headshot, and barrier repair. Spend them on wall weapons, gates (`375` / `500 PTS`), Mystery Box (`475 PTS`), perks, and Pack-a-Punch (`2,500 PTS`). |
| **Round-5 Escalation** | Every 5th round escalates atmospheric fog density and dispatches **Blind Stalkers** that ignore the **Boiler Arc Gate** electrical trap. |
| **Destructible Entry** | Zombies dismantle barricades plank by plank; repair windows with `E` to delay breaches and farm early points. |
| **Difficulty Tiers** | `RECRUIT`, `SOLDIER`, and `NIGHTMARE` adjust enemy aggression and survival pressure. Includes an `EXTINCTION (3-MIN)` intensity mode. |
| **Adaptive Visual Modes** | **PS2 Mode** (retro dithered CRT shading, cooler GPU load) or **Modern Crisp** (native resolution), switchable live in Settings. |

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 04 · Explore Ashen Depot

<div align="center">
  <img src="docs/readme/diagrams/ashen-depot-tactical-map.svg" alt="Tactical floor plan of Ashen Depot derived directly from src/world/MapData.ts" width="94%" />
  <br />
  <sub><i>Accurate sector layout derived from <code>src/world/MapData.ts</code>. Expansion routes lead beyond the north and west portals into the Sewers &amp; Bio-Containment Wing.</i></sub>
</div>

<br />

Each sector uses a dedicated lighting profile (`src/world/ZoneLighting.ts`) and distinct acoustic bed (`src/audio/DeadAirAcoustics.ts`):

| Sector | Role | Lighting &amp; Acoustic Identity |
| :--- | :--- | :--- |
| **Loading Bay 04** | Start terminal, barricades, south spawn | Cool sodium bay haze, concrete reverb, open sightlines |
| **Quarantine Ward 03** | `[H]` medkits, `[G]` grenades, decon arch | Clinical cold-green LED cut through damp tile mist |
| **Generator Hall** | Main Power switch, **Boiler Arc Gate** | Warm tungsten over oxidized steel, generator hum &amp; wind-down |
| **Dispatch Office** | Radio desk, evacuation ledgers | Muted amber desk glow, dry interior damping |
| **Containment Boxcar** | Walk-through hollow steel carriage | Tight beam inside rusted steel, metallic resonance |
| **Maintenance Tunnel** | Flanking lane, `VALKYRIE STG` wall-buy | Narrow steel conduit lighting, dripping ventilation |
| **Containment Chamber** | **Pack-a-Punch** upgrade forge | Cold sterile cyan reflection, dense chamber reverb |
| **Ashen Switchyard** | Exterior rail yard, Mystery Box, perks | Moonlit slate fog, open-air wind &amp; distant tracks |

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 05 · The Infected

<div align="center">
  <img src="docs/readme/creatures/infected-dossier.jpg" alt="Creature inspection dossier showing Walker, Nurse, Brute, and Blind Stalker" width="96%" />
  <br />
  <sub><i>Four of the facility's host archetypes — asymmetrical silhouettes, deteriorated clothing, and grounded attack reads.</i></sub>
</div>

<br />

| Archetype | Threat Profile |
| :--- | :--- |
| **Walker** | Baseline infected; steady pursuit, dismantles window barricades, flanks through open doors. |
| **Runner / Nurse** | High-speed corridor pursuers that punish slow reloads and tunnel vision. |
| **Crawler** | Low-profile ambusher forcing downward aim discipline inside narrow rooms. |
| **Brute** | Heavy juggernaut silhouette capable of absorbing sustained gunfire before staggering. |
| **Blind Stalker (`hound`)** | Fast, aggressive apex pursuer introduced on escalation rounds. **Immune to Boiler Arc Gate electrical damage and stun**, with dedicated 3D spatial dying audio. |

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 06 · Weapons &amp; Equipment

<div align="center">
  <img src="docs/readme/weapons/armory-sheet.jpg" alt="In-game showcase of Ironhand M11, Trencher M97, Valkyrie STG, Buzzsaw MG, Solaris Ray-X, and Tesla-9 Volt" width="96%" />
</div>

<br />

Includes **9 playable weapons** — 7 optimized GLB firearms plus 2 procedural wonder weapons (`src/game/constants.ts`, `src/game/CombatFeel.ts` with individual recoil, inertia, reload transitions, and 5-zone hit reactions):

`IRONHAND M11` (`8/80`) · `STAHL` (`5/45`) · `VIPER` (`32/192`) · `TRENCHER M97` (`6/42`) · `VALKYRIE STG` (`30/180`) · `BUZZSAW MG` (`71/355`) · `WRAITH` (`100/400`) · `SOLARIS RAY-X` (`20/140`) · `TESLA-9 VOLT` (`4/24`)

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 07 · Psychological Horror &amp; Spatial Audio

Built to remain unsettling **even with every enemy removed**:

- **Contextual Horror Director (`HorrorDirector.ts`, `WatchingFacility.ts`):** Coordinates observation-window figures, phantom footsteps, sealed-boxcar impacts, object displacement (strictly blocked while inside camera frustum), phantom non-progression doors behind the player, and distorted institutional broadcasts.
- **Dead Air Acoustics (`DeadAirAcoustics.ts`):** Eight distinct facility acoustic spaces using **Google Resonance Audio** FOA room reverb + Web Audio HRTF `PannerNode`, closed-door low-pass occlusion, a 34-voice virtualization cap, and dynamic ambient silence (`-16.6 dB` settled attenuation verified in `NZ-009B`).
- **2-Stage Master Limiter (`AudioEngine.ts`):** Keeps gunshots, explosions, and overlapping creature vocals controlled without clipping (`peak < 0 dBFS`).
- **Accessibility:** Independent volume sliders (`Master`, `Combat/SFX`, `Creature`, `Ambience`, `Environment`, `UI`), `Reduced Audio Intensity`, `Directional Sound Captions`, `Brightness` (`65%–145%`), `Reduced Flashing`, and `Reduced Motion`.

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 08 · Multiplayer (2–4 Players Co-op)

Static hosting cannot run UDP game servers, and WebRTC frequently stalls behind strict NATs. NACHT ZERO implements a **zero-dependency MQTT 3.1.1-over-WSS client** (`src/net/MqttWsRelay.ts`, `src/net/CoopManager.ts`, `src/net/CoopProtocol.ts`) with host-authoritative simulation:

```mermaid
flowchart LR
  C1["Client 1 (Browser)"] -- "pose, shot, hit (WSS)" --> B["MQTT Broker<br/>HiveMQ / EMQX"]
  C2["Client 2–3"] -- "pose, shot, hit (WSS)" --> B
  B --> H["Host Authoritative Sim"]
  H -- "zsnap, round, hb (2s)" --> B
  B --> C1
  B --> C2
```

- **Host:** Open **CO-OP → HOST SQUAD** and share the 5-character room code.
- **Join:** Open **CO-OP**, enter the code, and press **JOIN**.
- **Rules:** Friendly fire disabled, cheats locked off, phase-aware disconnect watchdog (`25s` during map load, `7s` during active play), Last Will disconnects, and hold `E` to revive downed squadmates.

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 09 · Controls

<details>
<summary><b>Keyboard, Mouse &amp; Mobile Touch Controls</b></summary>

| Action | Desktop | Mobile Touch (`844×390`+) |
| :--- | :--- | :--- |
| Move | `W` `A` `S` `D` | Left virtual thumbstick (`nipplejs`) |
| Aim | Mouse (Pointer Lock) or `Arrows` / `J` `L` | Right touch-look zone + drag-to-aim on `FIRE` |
| Fire / ADS | `Left Click` / `Right Click` | `FIRE` button |
| Sprint / Jump | `Shift` / `Space` | `RUN` (hold) / `JMP` |
| Crouch / Slide | `C` or `Ctrl` | `C` (toggle) |
| Reload / Melee | `R` / `F` (`V`) | `R` / `F` |
| Interact / Repair / Revive | `E` (hold to revive) | `E` (hold to revive) |
| Grenade / Health Kit | `G` / `H` | `G` / `H` |
| Switch Weapon | `1`, `2`, `Q`, or Wheel | `Q` |
| Pause / Release Cursor | `Esc` or `P` | — |

Touch controls activate strictly on `(pointer: coarse) and (hover: none)` devices with CSS safe-area insets and configurable `Touch Sensitivity` (`0.5×–2.0×`).

</details>

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 10 · Screenshot Gallery

<div align="center">
  <img src="docs/readme/environments/gallery-sectors.jpg" alt="All 8 sectors of Ashen Depot captured at 1080p" width="96%" />
  <br />
  <sub><i>All eight core sectors of Ashen Depot — captured from the live production build.</i></sub>
</div>

<br />

| Redesigned Main Menu | Round-5 Escalation (Fog + Blind Stalker) | Mobile Landscape HUD (`844×390`) |
| :---: | :---: | :---: |
| <img src="docs/readme/gameplay/main-menu-live.jpg" alt="Main menu over live 3D Loading Bay 04" width="100%" /> | <img src="docs/readme/gameplay/round5-escalation.jpg" alt="Round 5 fog escalation and Blind Stalker encounter" width="100%" /> | <img src="docs/readme/gameplay/mobile-hud.jpg" alt="Mobile landscape 844x390 twin-stick touch controls" width="100%" /> |

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 11 · Under the Hood

```mermaid
flowchart TB
  subgraph Client["Browser Runtime (TypeScript + Vite)"]
    UI["HudController · TouchControls<br/>Dossier UI / Accessibility"]
    ENG["GameEngine (Fixed Tick)<br/>CombatFeel · Wave &amp; Perk Sim"]
    HOR["HorrorDirector<br/>TensionModel · WatchingFacility"]
    REN["Three.js + RenderPipeline<br/>ZoneLighting · Ps2Effect · PostFX"]
    PHY["Rapier3D WASM<br/>Colliders &amp; Raycasts"]
    NAV["Yuka + Flow-Field Pathfinder<br/>Dynamic Doors &amp; Obstacle Avoidance"]
    AUD["AudioEngine + Resonance Audio<br/>DeadAirAcoustics · 34-Voice Limiter"]
    NET["CoopManager + MqttWsRelay<br/>Host-Authoritative WSS Sync"]
  end
  UI <--> ENG
  ENG --> HOR & REN & PHY & NAV & AUD & NET
```

- **Rendering &amp; GPU Hygiene:** Static mesh batching (`StaticBatcher.ts`) with interactive exclusions, `three-mesh-bvh` bullet raycasting, `EXT_meshopt_compression` + WebP GLB streaming (`AssetLibrary.ts`), per-frame shader prewarming (`prewarmStep()`), skeleton dirty-upload tracking, and `1×`/`2×`/`4×` distance-based animation LOD (`ZombieAnimController.ts`).
- **AutoQualityGovernor (`AutoQuality.ts`):** Defaults to adaptive **`Auto (Recommended)`** with a **`60 FPS`** cap. Starts at `medium`/`720p`, steps resolution/quality down after sustained overload, and applies rollback lockouts to prevent thrashing.
- **Asset Delivery (`vercel.json`, `vite.config.ts`):** Hashed JS/CSS bundles cached `max-age=31536000, immutable`; models/textures/audio served with `stale-while-revalidate=604800`; HTML revalidates (`max-age=0, must-revalidate`); `base: './'` supports both Vercel and GitHub Pages.
- **Automated Testing:** **`15` Vitest test files (`101` tests)** covering core mechanics, wave pacing, horror director anti-repetition, combat feel, dead-air acoustics, skeleton dirty marking, co-op protocol/watchdog, expansion rooms, and auto-quality logic.

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 12 · Verified Performance

Measured on real integrated GPU hardware (**`AMD Radeon(TM) Graphics`, Direct3D11 vs_5_0 ps_5_0**) against production bundle `./assets/index-Cgo-z78l.js`, **3 runs × 300 frames** per active-combat scenario (`1280×720` viewport, active pursuing enemies):

| Visual Style | `0` Enemies | `8` Active | `16` Active | `24` Active |
| :--- | :---: | :---: | :---: | :---: |
| **PS2 Mode** | **`67.6 FPS`** (`14.8 ms`) | **`55.2 FPS`** (`18.1 ms`) | **`38.5 FPS`** (`26.0 ms`) | **`34.4 FPS`** (`29.1 ms`) |
| **Modern Crisp** (`1280×720`) | **`58.5 FPS`** (`17.1 ms`) | **`42.0 FPS`** (`23.8 ms`) | **`35.2 FPS`** (`28.4 ms`) | **`32.5 FPS`** (`30.8 ms`) |

*Honest note:* Live Vercel deployment also measured **`59.9 FPS`** median (`16.7 ms`, P95 `17.2 ms`) on the same Radeon GPU. High enemy counts in native `1280×720` Modern mode are fill-rate limited on integrated graphics; keep **Auto** + **PS2 Mode** enabled on older laptops.

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 13 · Run Locally

Requires **Node.js 22+** and npm. No `.env` file or API keys required.

```bash
git clone https://github.com/kamilahmadhashmi/nacht-zero.git
cd nacht-zero
npm ci
npm run dev        # http://127.0.0.1:5173/
npm run typecheck  # tsc --noEmit
npm test           # 101 Vitest tests across 15 files
npm run build      # production bundle -> dist/
npm run preview    # http://localhost:4173/
```

<details>
<summary><b>Project Structure</b></summary>

```text
nacht-zero/
├── index.html                    # Entry shell, dossier UI & dialogs
├── vite.config.ts                # Manual chunks & base: './' (GH Pages)
├── vercel.json                   # Immutable & SWR CDN caching rules
├── src/
│   ├── audio/                    # AudioEngine, DeadAirAcoustics, ProceduralDrone
│   ├── game/                     # GameEngine, CombatFeel, AssetLibrary, AutoQuality,
│   │                             #   HorrorDirector, ParticleSystem, constants, types
│   ├── horror/                   # EventRegistry, TensionModel, WatchingFacility
│   ├── net/                      # CoopManager, CoopProtocol, MqttWsRelay
│   ├── render/                   # RenderPipeline, Ps2Effect, HeightFog, OrganicShader
│   ├── styles/                   # main.css (dossier theme & mobile landscape layout)
│   ├── ui/                       # HudController, TouchControls (nipplejs)
│   └── world/                    # MapData, MapBuilder, WorldDetail, WorldExpansion,
│                                 #   ZoneLighting, BlackAnatomy, StaticBatcher, Pathfinder
├── public/                       # Compressed runtime GLBs, PBR textures & 102 .ogg audio
├── tests/                        # 15 Vitest suites (101 automated checks)
└── docs/readme/                  # Documentation-only assets (excluded from game bundle)
```

</details>

<details>
<summary><b>Solo Cheat Codes (disabled in co-op)</b></summary>

| Code | Effect |
| :--- | :--- |
| `kamil` | Adds `+9,999,999` points |
| `5008` | Toggles God Mode (invincible, full heal, unlimited stamina) |
| `hound` | Skips to Round 5 (`3×` fog + Blind Stalkers) |

</details>

<img src="docs/readme/branding/divider-archive.svg" alt="" width="100%" />

## 14 · Asset Credits &amp; Licensing

**Source code:** Created by **[Kamil Ahmad Hashmi](https://github.com/kamilahmadhashmi)** (`MADE BY KAMIL`). No top-level `LICENSE` file is currently committed (`package.json` is `"private": true`). All third-party assets remain under their respective licenses below.

<details>
<summary><b>Complete Third-Party Models, Textures, Audio &amp; Libraries</b></summary>

### Original Blender Kit Models (`public/models/kit/`, `arch/`, `anatomy/`, `infected/`)
Created with Blender 4.2.9 LTS (`CC0` / original project assets), including `kit_decon_arch.glb`, `kit_iso_curtain.glb`, `kit_transformer.glb`, `kit_rail_bogie.glb`, `kit_vent_fan.glb`, and modular horror architecture &amp; anatomy kits.

### Character &amp; Weapon Models
- **Military Operator (`player_operator.glb`, CC0 1.0):** *"Modern Infantry Soldier (Rigged)"* by **Grab3D** ([grab3d.com](https://grab3d.com/dl/soldier-rigged/soldier-rigged.glb)), simplified and compressed via `@gltf-transform/cli`.
- **Zombie Characters &amp; Blind Stalker (CC BY 4.0):** 13 rigged models by **vinish.dev** ([zombies](https://vinish.dev/free-3d-models/zombies), [monsters](https://vinish.dev/free-3d-models/monsters)), decimated via `@gltf-transform/cli`.
- **Weapon Models (CC0 1.0 / CC BY 4.0, via [zees-games/fc-weapons](https://github.com/zees-games/fc-weapons)):** Optimized to `512×512` WebP via `@gltf-transform/cli`.
  - `pistol_2.glb`, `rifle_2.glb` — **Mateusz Sadek** (Poly Haven, **CC0 1.0**).
  - `rifle_1.glb` — **Lamoot** (OpenGameArt, **CC0 1.0**).
  - `smg_1.glb` — **Gintoki1234** (Sketchfab, **CC BY 4.0**).
  - `shotgun_1.glb` — **8sianDude** (Sketchfab, **CC BY 4.0**).
  - `shotgun_2.glb` — **chipmunkman** (Sketchfab, **CC BY 4.0**).
  - `smg_buzzsaw.glb` — **Naudaff3D** (Sketchfab, **CC BY 4.0**).

### CC0 1.0 Environment Props (`public/models/props/`)
All simplified and compressed with `EXT_meshopt_compression` and `512px` WebP textures via `@gltf-transform/cli`.

| Asset | Source URL | Creator(s) | License |
| :--- | :--- | :--- | :--- |
| `prop_barrel.glb` (`Barrel_01`) | [polyhaven.com/a/Barrel_01](https://polyhaven.com/a/Barrel_01) | Jorge Camacho | CC0 1.0 |
| `prop_crate.glb` (`wooden_crate_01`) | [polyhaven.com/a/wooden_crate_01](https://polyhaven.com/a/wooden_crate_01) | James Ray Cock | CC0 1.0 |
| `prop_powerbox.glb` (`power_box_01`) | [polyhaven.com/a/power_box_01](https://polyhaven.com/a/power_box_01) | Rico Cilliers, Yann Kervran | CC0 1.0 |
| `prop_lamp_hanging.glb` (`hanging_industrial_lamp`) | [polyhaven.com/a/hanging_industrial_lamp](https://polyhaven.com/a/hanging_industrial_lamp) | Kuutti Siitonen | CC0 1.0 |
| `prop_cctv.glb` (`security_camera_01`) | [polyhaven.com/a/security_camera_01](https://polyhaven.com/a/security_camera_01) | Alexander Otterbeck, Yann Kervran | CC0 1.0 |
| `prop_shelves.glb` (`steel_frame_shelves_01`) | [polyhaven.com/a/steel_frame_shelves_01](https://polyhaven.com/a/steel_frame_shelves_01) | James Ray Cock | CC0 1.0 |
| `prop_ammo_box.glb` (`ammo_box`) | [polyhaven.com/a/ammo_box](https://polyhaven.com/a/ammo_box) | DanKit | CC0 1.0 |
| `prop_med_box.glb` (`medical_box`) | [polyhaven.com/a/medical_box](https://polyhaven.com/a/medical_box) | Ulan Cabanilla | CC0 1.0 |
| `prop_barrier.glb` (`concrete_road_barrier`) | [polyhaven.com/a/concrete_road_barrier](https://polyhaven.com/a/concrete_road_barrier) | Amal Kumar | CC0 1.0 |
| `prop_extinguisher.glb` (`korean_fire_extinguisher_01`) | [polyhaven.com/a/korean_fire_extinguisher_01](https://polyhaven.com/a/korean_fire_extinguisher_01) | UM JOORIN | CC0 1.0 |
| `prop_jerrycan.glb` (`metal_jerrycan_green`) | [polyhaven.com/a/metal_jerrycan_green](https://polyhaven.com/a/metal_jerrycan_green) | Ulan Cabanilla | CC0 1.0 |
| `prop_generator.glb` (`portable_generator`) | [polyhaven.com/a/portable_generator](https://polyhaven.com/a/portable_generator) | James Ray Cock | CC0 1.0 |
| `prop_compressor.glb` (`old_military_compressor`) | [polyhaven.com/a/old_military_compressor](https://polyhaven.com/a/old_military_compressor) | Brian Speight | CC0 1.0 |
| `prop_tool_chest.glb` (`metal_tool_chest`) | [polyhaven.com/a/metal_tool_chest](https://polyhaven.com/a/metal_tool_chest) | Yann Kervran, John Hutcheson | CC0 1.0 |
| `prop_tyre.glb` (`old_tyre`) | [polyhaven.com/a/old_tyre](https://polyhaven.com/a/old_tyre) | MP | CC0 1.0 |
| `prop_mil_crate.glb` (`old_military_crate`) | [polyhaven.com/a/old_military_crate](https://polyhaven.com/a/old_military_crate) | Jack Mavar | CC0 1.0 |
| `prop_wheelchair.glb` (`wheelchair_01`) | [polyhaven.com/a/wheelchair_01](https://polyhaven.com/a/wheelchair_01) | Garreth Dean | CC0 1.0 |
| `prop_hospital_bed.glb` (`old_bed_frame`) | [polyhaven.com/a/old_bed_frame](https://polyhaven.com/a/old_bed_frame) | Luca B | CC0 1.0 |
| `prop_office_desk.glb` (`metal_office_desk`) | [polyhaven.com/a/metal_office_desk](https://polyhaven.com/a/metal_office_desk) | Ulan Cabanilla | CC0 1.0 |
| `prop_radio.glb` (`vintage_radio_transceiver`) | [polyhaven.com/a/vintage_radio_transceiver](https://polyhaven.com/a/vintage_radio_transceiver) | Mateusz Sadek | CC0 1.0 |
| `prop_welding_cart.glb` (`portable_welding_cart`) | [polyhaven.com/a/portable_welding_cart](https://polyhaven.com/a/portable_welding_cart) | Georgii Gorbunov | CC0 1.0 |
| `prop_filing_cabinet.glb` (`drawer_cabinet`) | [polyhaven.com/a/drawer_cabinet](https://polyhaven.com/a/drawer_cabinet) | Ulan Cabanilla | CC0 1.0 |
| `prop_floodlight.glb` (`flood_lights`) | [polyhaven.com/a/flood_lights](https://polyhaven.com/a/flood_lights) | James Ray Cock | CC0 1.0 |

### CC0 1.0 Textures (`public/textures/`)
- `floor_worn` (`concrete_floor_worn_001`) — **Dimitrios Savva, Rico Cilliers** (CC0 1.0).
- `rusty_metal` (`rusty_metal_02`) &amp; `boxcar_metal` (`green_metal_rust`) — **Rob Tuytel** (CC0 1.0).
- Additional Poly Haven CC0 1.0 sets: `concrete_wall_008`, `brushed_concrete_03`, `brick_4`, `metal_grate_rusty`, `weathered_brown_planks`, `cobblestone_04`.

### Audio (`public/audio/`, CC BY 4.0 / CC0 1.0)
- *"Oculus Audio Pack 01"* by **Oculus VR, LLC** via [facebookincubator/Meta-open-sound](https://github.com/facebookincubator/Meta-open-sound) (**CC BY 4.0**, including `hound_death_2.ogg`).
- *"Beast Snarling"* (`hound_death_1.ogg`) by **Christopherderp** ([Freesound #342204](https://freesound.org/s/342204/), **CC0 1.0**).
- Curated CC0 recordings via [Deases/GunLib](https://github.com/Deases/GunLib) (`remington_shot.ogg` excluded due to CC BY-NC 4.0), [PanderMusubi/sound-effects-library-weapons](https://github.com/PanderMusubi/sound-effects-library-weapons) (CC0 1.0), and [Robj1925/free-sfx-library](https://github.com/Robj1925/free-sfx-library) (CC0 1.0).

### Fonts &amp; Libraries
- **Fonts (SIL OFL 1.1 / Apache 2.0):** `Rubik Dirt`, `Staatliches`, `Special Elite`, `Oswald`, `Barlow Condensed`, `JetBrains Mono`.
- **Libraries:** `three` (MIT), `postprocessing` (Zlib), `n8ao` (CC0), `three.quarks` (MIT), `@dimforge/rapier3d-compat` (Apache-2.0), `resonance-audio` (Apache-2.0), `meshoptimizer` (MIT), `three-mesh-bvh` (MIT), `yuka` (MIT), `nipplejs` (MIT).

</details>

<div align="center">
  <br />
  <sub><b>NACHT ZERO</b> — Created by <a href="https://github.com/kamilahmadhashmi"><b>Kamil Ahmad Hashmi</b></a> (<b>MADE BY KAMIL</b>) · <a href="https://nacht-zero.vercel.app/">Play Live</a> · <a href="https://github.com/kamilahmadhashmi/nacht-zero/issues">Report an Issue</a></sub>
</div>
