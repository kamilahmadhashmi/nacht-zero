# NACHT ZERO — Project Nightmare: Audio Design Report

## Core Audio Architecture (Preserved & Expanded)
Built on native **Web Audio API** + **Google Resonance Audio** (`src/audio/AudioEngine.ts`, `src/audio/ProceduralDrone.ts`, `src/audio/WeaponAudioProfiles.ts`) with:
- **5 Independent Buses:** `master`, `sfx`, `ambience`, `ui`, `music` + global mute.
- **Peak Safety / Normalization:** Master `DynamicsCompressorNode` (`threshold -8 dB`, `knee 14`, `ratio 8`, `attack 2ms`, `release 120ms`) prevents hearing-damaging jumpscare spikes during heavy encounters.
- **Spatialization:** `PannerNode` (`panningModel = 'HRTF'`, inverse distance rolloff) paired with **8-zone Resonance Audio room profiles** and closed-door low-pass occlusion (`920 Hz`).

## New Psychological Horror Audio Layers
1. **Deliberate Silence (`dead_silence`):** Smoothly ducks ambient machinery/hum beds to near-silence (`0.08×` gain) for `3.5–5.5s` via `setAmbienceDuck()`, amplifying the player's own breathing before triggering a distant spatialized metallic reply.
2. **Directional Anticipation Events (`walking_knocks`, `hatch_rattle`, `partition_breath`, `rail_release`, `return_signal`):** Spatialized behind/beside the listener using existing CC0/CC-BY-4.0 impulse, wood-knock, breath, and radio assets — zero external samples added, zero extra download size.
3. **Mimic False Cues:** `THE MIMIC` (`runner`) can emit delayed spatial knocks/footsteps when closing distance in darkness to blur environmental cues with live threats.
4. **Attention-Reactive Audio:** `interrupted_footsteps` and `partition_breath` attenuate/stop when the player turns toward the sound origin.
5. **Accessibility & Safety:** Separate volume sliders for Master, SFX, Ambience/Drone, Environment, and UI feedback, plus Horror Intensity scaling (`Full (18+)` / `Moderate` / `Reduced`).

*Verification status:* Bus wiring, event hooks, and peak limiter parameters are verified in code/tests. Subjective headphone mixing review remains **NOT VERIFIED** on physical studio headphones in this headless environment.
