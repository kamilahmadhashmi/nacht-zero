<div align="center">

<img src=".github/screenshots/title.png" alt="NACHT ZERO — Survival Horror FPS Title Screen" width="100%" />

# **NACHT ZERO**

**Hold the line. They do not stop.**

A gritty, browser-based 3D first-person zombie survival game built independently in **TypeScript**, **Three.js**, **Vite**, and **Web Audio API** — featuring **13 animated horror models**, a **rigged CC0 modern military operator co-op avatar (`player_operator.glb`, 705 KB meshopt+WebP)**, **all 7 ballistic guns upgraded to realistic PBR models (incl. PKP Pecheneg LMG & drum-mag auto)**, **`N8AO` contact shadows**, **`three-good-godrays` volumetric moonlight**, **`three.quarks` GPU particles + `DecalGeometry` splatters**, **`Rapier` WASM rigid-body physics**, **zero-setup MQTT-over-WSS 2–4 player cross-network co-op**, **`meshoptimizer` GLB compression**, and **100 real spatial audio recordings**.

<p>
  <a href="https://nacht-zero.vercel.app/"><img src="https://img.shields.io/badge/PLAY_LIVE-VERCEL-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Play Live on Vercel" /></a>
  <a href="https://kamilahmadhashmi.github.io/nacht-zero/"><img src="https://img.shields.io/badge/PLAY_LIVE-GITHUB_PAGES-b91c1c?style=for-the-badge&logo=githubpages&logoColor=white" alt="Play Live on GitHub Pages" /></a>
  <img src="https://img.shields.io/badge/Three.js-0.172-18181b?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-1f2937?style=for-the-badge&logo=typescript&logoColor=38bdf8" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6.x-1f2937?style=for-the-badge&logo=vite&logoColor=f59e0b" alt="Vite" />
  <img src="https://img.shields.io/badge/Vitest-21%2F21_PASS-14532d?style=for-the-badge&logo=vitest&logoColor=4ade80" alt="Tests Passing" />
</p>

**Created by [Kamil Ahmad Hashmi](https://github.com/kamilahmadhashmi)**

</div>

---

## Visual Showcase

<p align="center">
  <img src=".github/screenshots/weapons.png" alt="Upgraded PBR weapon arsenal with battle-scarred military arms" width="100%" />
</p>
<p align="center"><em>All 6 upgraded PBR firearms with calibrated battle-scarred tactical arms: Service Pistol, Bolt-Action Sniper, MP5-A2, Remington 870, AK-47 &amp; PKP Pecheneg LMG</em></p>

| Battle-Scarred Military Arms | Drum-Mag Buzzsaw 71 vs Viper MP-40 |
| :---: | :---: |
| <img src=".github/screenshots/arms.png" alt="Battle-scarred military arms with blood-soaked bandage and glowing tritium watch" width="100%" /> | <img src=".github/screenshots/buzzsaw.png" alt="Buzzsaw 71 PBR drum-mag automatic compared against Viper MP-40" width="100%" /> |
| *Cordura ripstop sleeves, stitched fresh lacerations, blood-soaked right-arm bandage & glowing tritium left-wrist watch* | *Dedicated `smg_buzzsaw.glb` with articulated gloved hands locked onto both the pistol grip & vertical foregrip* |

| Door-Frame Electric Arc Traps | 13-Model Horror Roster & Blind Stalkers |
| :---: | :---: |
| <img src=".github/screenshots/arc-trap.png" alt="Door-frame mounted electric arc trap bars on Outpost Kalten and Ashen Depot" width="100%" /> | <img src=".github/screenshots/stalker.png" alt="Blind Stalker creature stalking through the bunker fog" width="100%" /> |
| *Steel jamb busbars, insulator collars & 5 dual-core plasma bars mounted flush inside the doorway* | *Every 5th round plunges the arena into 3× denser fog hunted by packs of Blind Stalkers* |

<p align="center">
  <img src=".github/screenshots/horde.png" alt="Expanded animated zombie horror roster" width="92%" />
</p>

---

## What Makes It Hit Hard

- **Ashen Depot (Arena)** — Wide industrial rail warehouse & open switchyard built for high-round figure-8 kiting, with **5 barricaded windows**, **2 unlockable sectors**, **all 9 wall-buys**, **50 PTS First-Aid & Grenade wall-buys**, **Pack-a-Punch Forge**, **Mystery Box**, and a **door-frame Boiler Arc Gate**.
- **Distressed 35mm Horror Title Screen** — Eroded `Rubik Dirt` & `Staatliches` / `Special Elite` typography driven by SVG `<feTurbulence>` displacement filters, hand-scratched 4-bar blood tally mark, animated 35mm film grain, drifting projector scratches, rising ash/embers, dim bulb flicker, and a live unobstructed 3D orbit over Ashen Depot.
- **13 Animated Horror GLBs + 3-Phase Window Vaulting** — Soldiers, walkers, runners, crawlers, armored brutes, bloated, rotten, nurse, woman, worker, prisoner, office worker, and **Blind Stalkers** — tearing planks off windows one by one before physically climbing and vaulting over the sill, with head hitbox tracking and mid-climb death drops.
- **Persistent Fog & Every-5th-Round Nightmare** — Thick slate-blue bunker fog with drifting ground-fog banks is the default atmosphere on every round. Every **5th round (5, 10, 15, ...)** smoothly escalates to **3× fog density**, dimmed flickering lights, colder horror ambience, and Blind Stalker packs.
- **Battle-Scarred Tactical Arms & Gore** — Cached procedural PBR olive cordura sleeves (mud, soot, dried blood, jagged fabric slashes), scarred/stitched exposed wrists, scuffed carbon gloves, blood-stained right-arm bandage, and a glowing tritium left-wrist field watch — paired with viscera/bone gib bursts and expanding floor blood pools.
- **100 Real Studio-Recorded Spatial Audio Files (`5.1 MB`)** — 5 independent buses (`Master / SFX / Ambience / UI / Drone`), mute toggle, pause low-pass ducking, dual indoor/outdoor convolution reverbs, HRTF 3D panning, closed-door occlusion, voice capping, cooldowns, and **9 completely unique weapon firing profiles**. Full breakdown in [`AUDIO_IMPLEMENTATION_REPORT.md`](./AUDIO_IMPLEMENTATION_REPORT.md).
- **Classic Survival Economy & Sustain** — Start with **5 Health Kits (`[H]`)** for instant max health and refill on the wall for **`100 PTS`**, flip the main breaker, drink **5 perks** (`Ironblood Tonic`, `Quicksilver Brew`, `Brass Overdrive`, `Lazarus Serum` solo self-revive, `Marathon Elixir`), spin the **Mystery Box (`950 PTS`)**, forge weapons at **Pack-a-Punch (`5000 PTS`)**, and trigger **5 spinning Power-Ups** (`Max Ammo`, `Insta-Kill`, `Double Points`, `Nuke`, `Carpenter`).

---

## Arsenal (All 9 Wall-Buyable + Pack-a-Punch)

| Weapon | Class | Wall Cost | Ammo | PaP Ammo | Pack-a-Punch Form |
| :--- | :--- | ---: | ---: | ---: | :--- |
| **IRONHAND M11** | Pistol | `400 PTS` | `200` | `4500` | `DUALBREAKER` |
| **STAHL K98** | Bolt Rifle | `500 PTS` | `250` | `4500` | `THUNDERBOLT` |
| **VIPER MP-40** | SMG | `1000 PTS` | `500` | `4500` | `TEMPEST-X` |
| **TRENCHER M97** | Shotgun | `1500 PTS` | `750` | `4500` | `HELLSWEEPER` |
| **VALKYRIE STG** | Assault Rifle | `1800 PTS` | `900` | `4500` | `ARCHANGEL` |
| **BUZZSAW 71** | Drum-Mag SMG | `2500 PTS` | `1250` | `4500` | `ANNIHILATOR` |
| **WRAITH MG-42** | LMG | `3500 PTS` | `1750` | `4500` | `LEVIATHAN` |
| **SOLARIS RAY-X** | Wonder Weapon | `6000 PTS` | `3000` | `5000` | `SOLARIS MK-II` |
| **TESLA-9 VOLT** | Wonder Weapon | `8500 PTS` | `4250` | `5500` | `STORMFORGE DG-3` |
| **First-Aid Kit** | Consumable (`5` default) | `100 PTS` | — | — | Instant max health (`[H]`) |

---

## Controls

| Action | Key |
| :--- | :--- |
| Move | `W` `A` `S` `D` |
| Aim | Mouse (Pointer Lock) or `Arrow Keys` / `J` `L` |
| Fire | `Left Click` or `Enter` |
| Aim Down Sights | `Right Click` |
| Sprint | `Shift` |
| Jump / Crouch | `Space` / `C` (`Ctrl`) |
| Reload | `R` |
| Interact / Buy / Repair | `E` |
| Knife / Melee | `F` or `V` |
| Frag Grenade | `G` |
| Use Health Kit | `H` |
| Switch Weapon | `1`, `2`, `Q`, or Mouse Wheel |
| Pause | `Esc` or `P` |

*Touch twin-stick controls (`nipplejs`) are also built in for mobile/tablet viewports.*

<details>
<summary><b>Cheat Codes (type in-game)</b></summary>

| Code | Effect |
| :--- | :--- |
| `kamil` | Adds `+9,999,999` points |
| `5008` | Toggles God Mode (invincible, full heal, unlimited stamina) |
| `hound` | Skips immediately to **Round 5** (3× fog + Blind Stalkers) |

</details>

---

## Project Structure

```text
nacht-zero/
├── index.html                    # Critical dark CSS, SVG horror filters, HUD & dialogs
├── public/
│   ├── audio/                    # 100 CC0 / CC BY 4.0 spatial OGG recordings (5.1 MB)
│   └── models/                   # 13 zombie/stalker GLBs + 1 military operator GLB + 7 weapon GLBs
├── src/
│   ├── audio/                    # 5-bus HRTF spatial engine & 9 weapon audio profiles
│   ├── game/                     # GameEngine, AssetLibrary, ArmTextures, WeaponModels,
│   │                             # ZombieModels (vaulting), ParticleSystem, constants, storage
│   ├── render/                   # ACES + postprocessing pipeline
│   ├── styles/                   # Horror title screen, 35mm grain, HUD & responsive CSS
│   ├── ui/                       # Decoupled HudController
│   └── world/                    # MapData, MapBuilder (arc traps, doors, props),
│                                 # TextureFactory, FlowFieldPathfinder
└── tests/
    └── core.test.ts              # 15 Vitest checks (AI, doors, traps, fog, audio, vaulting)
```

---

## Run Locally

```bash
git clone https://github.com/kamilahmadhashmi/nacht-zero.git
cd nacht-zero
npm install
npm run dev        # Start local dev server at http://127.0.0.1:5173/
npm run typecheck  # Strict TypeScript check
npm test           # Run 15 Vitest unit tests
npm run build      # Production build to dist/
```

Every push to `main` runs `typecheck → test → build` and auto-deploys to **GitHub Pages** via [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml).

---


### Third-Party CC0 / CC BY 4.0 Assets & Open-Source Libraries
- **Co-op Military Survivor Character Model (CC0 Public Domain):** `"Modern Infantry Soldier (Rigged)"` (`player_operator.glb`) by **Grab3D** ([grab3d.com](https://grab3d.com/dl/soldier-rigged/soldier-rigged.glb)), **CC0 1.0 Public Domain** — simplified (`22,314 tris`, `1` mesh / `1` draw call) & compressed via `@gltf-transform/cli` (`EXT_meshopt_compression` + WebP 1024px PBR textures, `13.57 MB → 705 KB`), paired with procedural two-handed tactical rifle/sidearm aiming overlay and mocap `walk`/`run` locomotion.
- **Zombie Characters, Blind Stalker & Animations (CC BY 4.0):** `"Zombie Soldier"`, `"Zombie Walker"`, `"Zombie Runner"`, `"Zombie Crawler"`, `"Zombie Brute"`, `"Zombie Bloated"`, `"Zombie Rotten"`, `"Zombie Nurse"`, `"Zombie Woman"`, `"Zombie Worker"`, `"Zombie Prisoner"`, `"Zombie Office Worker"`, and `"Blind Stalker"` by **vinish.dev** ([zombies](https://vinish.dev/free-3d-models/zombies), [monsters](https://vinish.dev/free-3d-models/monsters)), CC BY 4.0 — decimated to ~13k–17k tris via `@gltf-transform/cli`.
- **Weapon 3D Models (CC0 & CC BY 4.0, packaged via [zees-games/fc-weapons](https://github.com/zees-games/fc-weapons) & simplified via `@gltf-transform/cli`):**
  - `pistol_2.glb` (Service Pistol) & `rifle_2.glb` (Bolt-Action Rifle) — **Mateusz Sadek** (Poly Haven, **CC0 1.0**).
  - `rifle_1.glb` (High-Poly AK-47) — **Lamoot** (OpenGameArt, **CC0 1.0**).
  - `smg_1.glb` (MP5-A2) — **Gintoki1234** (Sketchfab, **CC BY 4.0**).
  - `shotgun_1.glb` (Remington 870 Police Magnum) — **8sianDude** (Sketchfab, **CC BY 4.0**).
  - `shotgun_2.glb` (PKP Pecheneg LMG) — **chipmunkman** (Sketchfab, **CC BY 4.0**).
  - `smg_buzzsaw.glb` (AA-12 Drum-Mag Automatic) — **Naudaff3D** (Sketchfab, **CC BY 4.0**).
- **Environment Textures (CC0 1.0):** [Poly Haven](https://polyhaven.com/) (`concrete_wall_008`, `brushed_concrete_03`, `brick_4`, `metal_grate_rusty`, `weathered_brown_planks`, `cobblestone_04`).
- **Audio — Foley, Footsteps, Impacts, Zombies, Ambience & UI (CC BY 4.0 / CC0 1.0):** `"Oculus Audio Pack 01"` by **Oculus VR, LLC** via [facebookincubator/Meta-open-sound](https://github.com/facebookincubator/Meta-open-sound), **CC BY 4.0** (including `hound_death_2.ogg` from `CREAMnstr_CreatureCreepy_OS_03.ogg`), and `"Beast Snarling"` (`hound_death_1.ogg`) by **Christopherderp** ([Freesound #342204](https://freesound.org/s/342204/), **CC0 1.0**).
- **Audio — Weapons & Explosions (CC0 1.0):** Curated CC0 recordings via [Deases/GunLib](https://github.com/Deases/GunLib) (Freesound CC0 authors: `elliotlp`, `qubodup`, `LeMudCrab`, `lumikon`, `serøutōnin--deprivəd`, `GFL7`, `IdkMrGarcia`, `MultiMax2121`, `Themiwa100`, `Jaszunio15`, `waxsocks`; `remington_shot.ogg` explicitly excluded due to CC BY-NC 4.0), [PanderMusubi/sound-effects-library-weapons](https://github.com/PanderMusubi/sound-effects-library-weapons) (`ppsh_P_22P.ogg`, CC0 1.0), and [Robj1925/free-sfx-library](https://github.com/Robj1925/free-sfx-library) (`lavender-cc0-sounds/25-CC0-bang-sfx` & `redeclipse-ambience/water_drops.ogg`, CC0 1.0).
- **Fonts (SIL OFL 1.1 / Apache 2.0):** `Rubik Dirt`, `Staatliches`, `Special Elite`, `Oswald`, `Barlow Condensed`, `JetBrains Mono` via Google Fonts.
- **Title Screen Design References:** Studied layout/atmosphere techniques from [rishipr/der-koloss-ce](https://github.com/rishipr/der-koloss-ce), [SBUplakankus/world-at-war-ui-toolkit](https://github.com/SBUplakankus/world-at-war-ui-toolkit), and [nzp-team/nzportable](https://github.com/nzp-team/nzportable).
- **Runtime Libraries:** `three` (MIT), `postprocessing` (Zlib), `n8ao` (CC0), `three-good-godrays` (MIT), `three.quarks` (MIT), `@dimforge/rapier3d-compat` (Apache-2.0), `resonance-audio` (Apache-2.0), `meshoptimizer` (MIT), `three-mesh-bvh` (MIT), `yuka` (MIT), `nipplejs` (MIT), plus a zero-dependency MQTT 3.1.1-over-WSS relay client (`src/net/MqttWsRelay.ts`).

*Verification note on live reference access:* During development, automated live browser navigation to `https://nzp.gay/` encountered a network `net::ERR_CONNECTION_RESET` in this environment. Public documentation of Nazi Zombies: Portable's survival mechanics (points economy, perks, Mystery Box, Pack-a-Punch, power-ups, barricades, and waypointing) informed the independent design.
