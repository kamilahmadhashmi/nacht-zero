# NACHT ZERO — Audio Implementation & Weapon Identity Report

**Total Audio Payload:** `100` `.ogg` files · **`5.1 MB`** total inside `public/audio/` (progressively loaded & decoded asynchronously after first user interaction; graceful synthesis fallback if any sample is still loading).

---

## 1. Centralized Audio Engine Architecture (`src/audio/AudioEngine.ts`)

- **5 Independent Buses:** `master`, `sfx`, `ambience`, `ui`, `music` + `muted` toggle (`GameSettings` persisted in `localStorage` with backward-compatible `sanitizeSettings()` defaults).
- **Master Dynamics Limiter/Compressor:** `threshold -8 dB`, `knee 14`, `ratio 8`, `attack 2ms`, `release 120ms` prevents clipping during overlapping hordes, shotguns, and explosions.
- **Dual Convolution Reverbs (live cross-fade):**
  - Tight dampened **concrete bunker impulse** (`1.45s`, early concrete reflections) for indoor Command Bunker, Generator Armory, and Loading Bay 04.
  - Wide **outdoor night trench impulse** (`2.15s`) for Courtyard Trench and Ashen Switchyard.
  - Smoothly shifts via `setEnvironment(isIndoor, powerOn)` as you cross doorways.
- **True 3D HRTF Spatial Audio + Door Occlusion:**
  - `PannerNode` with `panningModel = 'HRTF'`, inverse distance rolloff, synced every frame to player `(x, y, z, yaw, pitch)` via `setListenerTransform()`.
  - Closed-door/wall occlusion lowpass filter (`920 Hz`) automatically muffles zombie vocals on the other side of locked doors.
- **Pause Low-Pass Ducking:** `pauseFilter` smoothly rolls down SFX/ambience (`620 Hz`, `0.32×` SFX gain) while keeping UI feedback crisp.
- **Voice Concurrency Governor & Cooldowns:** Caps simultaneous one-shots (`MAX_ACTIVE_VOICES = 34`, `MAX_ZOMBIE_VOICES = 5`) and enforces per-event cooldown gates (`step`, `jump`, `land`, `dryFire`, `bImp`, `zGroan`, `zHurt`, `zDeath`, `zAtk`, `zVault`, `err`).
- **Non-Repeating Take Selector:** Tracks last-played index per pool so footsteps, gear rustles, shell casings, groans, and impacts never repeat the exact same take consecutively.
- **Clean Disposal:** Tracks active scheduled nodes, clears environmental event timer, empties `buffers`, and closes `AudioContext` on unmount.

---

## 2. Unique Weapon Audio Comparison (ALL 9 Weapons)

Every weapon has a dedicated entry in `src/audio/WeaponAudioProfiles.ts` with a **unique primary firing recording** (enforced automatically by Vitest in `tests/core.test.ts`!).

| Weapon | Primary Firing Recording | Secondary Layer | Reload Recording | Mechanical / Dry Click | Sub-Bass & Filter | Shell Casing Delay | Distance (`ref`/`max` m) | Acoustic Identity |
|---|---|---|---|---|---|---|---|---|
| **IRONHAND M11** | `ironhand_shot.ogg` (`deagle_shot`, CC0) | — | `ironhand_reload.ogg` (CC0) | `mech_click_on.ogg` / `mech_click_off.ogg` | `112 Hz` / `11.5 kHz` | `360ms` (surface-matched) | `6m / 55m` | Sharp, compact pistol snap |
| **STAHL K98** | `stahl_shot.ogg` (`awp_shot`, CC0) | — | `stahl_reload.ogg` (CC0) | `mech_lever_1.ogg` / `mech_click_off.ogg` | `86 Hz` / `10.5 kHz` | `580ms` | `9m / 85m` | Thunderous high-caliber crack + long tail |
| **VIPER MP-40** | `viper_shot.ogg` (`mp5_shot`, CC0) | — | `valkyrie_reload.ogg` (CC0) | `mech_lock_1.ogg` / `mech_click_off.ogg` | `128 Hz` / `12.2 kHz` | `280ms` | `6m / 50m` | Crisp, light, rapid SMG pop |
| **TRENCHER M97** | `trencher_shot.ogg` (`bang_04`, CC0) | `trencher_boom.ogg` (`cannon_03`, CC0) | `trencher_reload.ogg` (`remington_reload`, CC0) | `mech_lever_1.ogg` / `mech_click_off.ogg` | `68 Hz` / `8.8 kHz` | `520ms` | `8m / 70m` | Deep 12-gauge chest blast + heavy rack |
| **VALKYRIE STG** | `valkyrie_shot.ogg` (`ak47_shot`, CC0) | — | `valkyrie_reload.ogg` (CC0) | `valkyrie_click.ogg` (CC0) | `98 Hz` / `11.0 kHz` | `340ms` | `7m / 72m` | Punchy intermediate AR bark |
| **BUZZSAW 71** | `buzzsaw_shot.ogg` (`tommy_shot`, CC0) | `buzzsaw_ppsh.ogg` slice (`ppsh_P_22P`, CC0) | `mech_lock_2.ogg` (CC BY 4.0) | `mech_lock_1.ogg` / `mech_click_off.ogg` | `118 Hz` / `12.8 kHz` | `240ms` | `6m / 56m` | Frantic drum SMG chatter |
| **WRAITH MG-42** | `wraith_shot.ogg` (`cannon_01`, CC0) | `wraith_crack.ogg` (`bang_01`, CC0) | `wraith_reload.ogg` (`rpg_reload`, CC0) | `mech_lever_1.ogg` / `mech_click_off.ogg` | `64 Hz` / `8.6 kHz` | `420ms` | `9m / 82m` | Heavy thunderous suppression weight |
| **SOLARIS RAY-X** | `solaris_shot.ogg` (`LASRGun`, CC BY 4.0) | `plasma_hiss.ogg` slice (`smoke_hiss`, CC0) | `plasma_hiss.ogg` (CC0) | `mech_click_on.ogg` / `mech_click_off.ogg` | `142 Hz` / `14.0 kHz` | none | `8m / 68m` | Plasma capacitor discharge + vent hiss |
| **TESLA-9 VOLT** | `volt_thump.ogg` (`rpg_shot`, CC0) | `creepy_impact.ogg` slice (CC BY 4.0) | `elec_box.ogg` (CC BY 4.0) | `mech_click_on.ogg` / `mech_click_off.ogg` | `56 Hz` / `13.5 kHz` | none | `10m / 90m` | Electrostatic thunderclap + ionized coil |

---

## 3. Complete Event Inventory Wired

- **Player Movement & Foley:** Stride-synced surface footsteps (`concrete` / `dirt` / `metal` / `wood` × `walk` / `sprint` / `crouch`), tactical gear/cloth rustle, jump effort, velocity-scaled landing thud, tactical slide whoosh + cloth, exhausted post-sprint & low-HP filtered breathing, low-HP heartbeat, hurt vocals, KIA death vocal.
- **Weapons & Combat:** Unique gunshot + sub-bass + Pack-a-Punch subtle shimmer, delayed surface-matched shell casing clinks, 3-stage reload (`out`/`in`/`rack`), dry-fire click, weapon switch/pickup gear+mech, knife swing + flesh hit + bone break, grenade throw + wall/floor bounces + distance-filtered explosion, bullet wall impacts (`metal` / `wood` / `concrete`).
- **Zombies (3D HRTF + Occlusion):** Archetype-specific `walker`/`soldier`, `runner`, `brute`, `bloated`/`crawler`, and `hound` groans (plus distant echoed variant past 14m), hurt reactions, attack lunges, death screams + delayed body collapse thud, headshot skull-cracks, wet flesh hits, bone-break kills, board-rip wood crunches, window-vault landing thuds.
- **World & Interactions:** Hydraulic steel blast doors vs wood debris clear, wood barricade hammer-and-nail repair, power lever throw + electrical box + turbine spool-up, Mystery Box lid + lock latch, Pack-a-Punch dual anvil forge clang, Perk/purchase mechanical confirmation, error click, round transition drone + hound bark, game-over sting + moody chord.
- **Ambience:** Indoor machine-room tone (`bunker_hum.ogg`, louder with power ON) cross-faded with outdoor night ambience (`night_exterior.ogg`) + subtle cold vent airflow + rare irregular 3D creaks (`wood_creak`, `metal_creak`, `chains_creak`, `creepy_impact`, `water_drops`) every `11–28s`.
- **UI (separate `ui` bus):** Minimal metallic `ui_confirm.ogg`, `ui_back.ogg`, `ui_error.ogg` — zero cheesy arcade beeps.

---

## 4. Licensing & Rejected Assets

- **Used:**
  - `Oculus Audio Pack 01` by Oculus VR, LLC — **CC BY 4.0** (attribution added in `README.md`).
  - `Deases/GunLib` verified **CC0 1.0** subset (Freesound CC0 authors credited in `README.md`).
  - `PanderMusubi/sound-effects-library-weapons` (`ppsh_P_22P.ogg`) — **CC0 1.0**.
  - `Robj1925/free-sfx-library` (`lavender-cc0-sounds/25-CC0-bang-sfx`, `redeclipse-ambience/water_drops.ogg`) — **CC0 1.0**.
- **Explicitly Rejected:**
  - `Deases/GunLib/sounds/remington_shot.ogg` (`Remington.wav` by `seanmorrissey96`) — rejected because individual license is **CC BY-NC 4.0 (NonCommercial)**.

---

## 5. Verification & Known Gaps

- **Automated Checks:** Verified via `npm run typecheck`, `npm test` (including new unique-weapon-audio & file-existence test), and `npm run build`.
- **Known Gaps / Future Polish:**
  - Live subjective listening pass across speakers/headphones (volume balance, exact automatic-fire blend of `BUZZSAW 71` / `WRAITH MG-42`, and exact perceived punch of `TRENCHER M97` / `WRAITH MG-42`) cannot be heard by an automated build and is marked **NOT VERIFIED** — tune `fireGain` / `layerGain` in `src/audio/WeaponAudioProfiles.ts` if any weapon feels too loud or quiet in play.
  - Per-floor `metal`/`wood` surface zones are currently mapped to `concrete` / `dirt` in `GameEngine.getSurfaceAt()`; `metal` and `wood` footstep/shell banks are already loaded and ready whenever floor tags expand.
  - Zombie footsteps/dragging loops are not yet triggered per stride cycle on active zombies.
  - `viper` (`MP-40`) currently shares `valkyrie_reload.ogg` for reload magazine movement (distinct firing & mechanical latch recordings), and `trencher`/`wraith` use layered CC0 impact/bang/cannon recordings rather than studio live-fire pump/MG-42 recordings because `remington_shot.ogg` was rejected for being CC BY-NC 4.0.
