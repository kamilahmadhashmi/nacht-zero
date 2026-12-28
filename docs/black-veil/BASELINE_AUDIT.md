# NACHT ZERO — BLACK VEIL: Baseline Audit (`7a15e86`)

- **Date:** 2026-12-28
- **HEAD commit:** `7a15e86` (`feat: visual rescue - CC0 PBR sets, 5 industrial GLBs, rebuilt architecture & signs`)
- **Production URL:** `https://nacht-zero.vercel.app/` (serving `assets/index-9aBcOztk.js`)
- **Environment:** Windows 11, Node.js, Python 3.13 (`websockets`, `PIL`; `playwright` not installed), headless Chrome (`SwiftShader` software WebGL — **NOT** Radeon 780M hardware numbers). Blender is not installed in PATH.

## Codebase Inventory
- `src/world/`: `MapData.ts` (10 KB), `MapBuilder.ts` (39 KB), `WorldDetail.ts` (66 KB), `TextureFactory.ts` (36 KB), `Pathfinder.ts` (9 KB)
- `src/game/`: `GameEngine.ts` (172 KB), `AssetLibrary.ts` (18.8 KB), `ZombieModels.ts` (14.8 KB), `WeaponModels.ts` (31.9 KB), `HorrorDirector.ts` (8.5 KB), `ParticleSystem.ts`, `PhysicsWorld.ts`, `QuarksVfx.ts`
- `src/render/`: `RenderPipeline.ts`, `HeightFogShader.ts`, `LightningSystem.ts`, `Ps2Effect.ts`
- `src/audio/`: `AudioEngine.ts`, `ProceduralDrone.ts`, `WeaponAudioProfiles.ts`
- `src/net/`: `CoopManager.ts`, `CoopProtocol.ts`, `MqttWsRelay.ts`
- `src/ui/`: `HudController.ts`, `TouchControls.ts`

## Asset Audit (37 GLBs, 19.23 MB total)
- **Weapons (7 GLBs + operator):** `pistol_2` (7,119 tris), `shotgun_1` (5,794), `shotgun_2` (6,498), `smg_1` (9,678), `smg_buzzsaw` (17,759), `rifle_1` (14,106), `rifle_2` (8,326 — **2.2 MB**, largest asset!).
- **Operator:** `player_operator.glb` (688.8 KB, 22,314 tris, 1 mat, 24 bones, `run,walk`).
- **Zombies (13 GLBs, ALL rigged & animated, 0 missing clips):**
  - 11 bipedal + crawler (`66 bones`, `14k–22k tris`, `Idle/Walk/Run/Attack/Bite/Hit/Death/Scream` or `Crawl` for crawler).
  - `zombie_hound.glb` (`43 bones`, `14,875 tris`, `4 mats`, `Idle/Walk/Run/Attack/Roar/Die`).
  - **Material cost finding:** `zombie_worker` has 15 materials / 13 images; `zombie_soldier` has 13 materials; `zombie_office` has 12 materials.
- **Props (16 GLBs):** All CC0 Poly Haven, 63–262 KB each, 512px WebP + meshopt.

## Baseline Telemetry (from `7a15e86` headless SwiftShader captures)
- **Low preset (`coop_smoke.py`):** Host `461` draw calls / `69,894` tris / `20 FPS`; Client `459` draw calls / `69,834` tris / `60 FPS` (software WebGL!). **EXCEEDS** `≤ 180` Low target by **2.5×**.
- **High preset (`capture_angles.py`):** `20–22 FPS` SwiftShader, `0` console/page errors. Note: `window.__NACHT_ZERO__()` reported `drawCalls: 1 / triangles: 1` because `EffectComposer` clears `renderer.info` on final blit pass — **must measure pre-composer scene stats in dev hook**.
