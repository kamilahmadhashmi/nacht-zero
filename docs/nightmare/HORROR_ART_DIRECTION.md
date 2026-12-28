# NACHT ZERO — Project Nightmare: Horror Art Direction

## Identity Statement
**NACHT ZERO** abandons conventional zombie-shooter framing for **mature (18+) fictional industrial-biological survival horror**: an abandoned quarantine rail complex where structural steel, stained concrete, and medical partitions are being overtaken by wet, pulsing, bone-spined biological anomalies.

## Core Pillars
1. **Cold Steel vs. Wet Necrotic Flesh** — Desaturated slate/charcoal industrial spaces (`#0b1118` shadows, sodium amber `#e6b67c`, sickly fluorescent `#86c8a8`) contrasted against low-roughness wet crimson/maroon tissue (`0.14–0.28` roughness) and bleached bone ridges.
2. **Silence Before Dread** — Heavy contrast and negative space; no neon cyberpunk accents, no generic full-screen red jumpscare overlays, no cartoon particles.
3. **Readable Silhouettes in Darkness** — Every nightmare entity owns a distinct vertical profile (`0.88 m` low four-limbed skitterer → `2.25 m` asymmetric fused Flesh Mass → `2.38 m` spindly concave-skulled Observer).
4. **Mature Content Control Without Dilution** — A clinical, one-time 18+ warning greets players on first load. **Horror Intensity** defaults to **`FULL (18+)`** (preserving the full artistic vision) with optional `MODERATE` and `REDUCED` settings in Settings to scale biological contamination clusters, visceral blood splatter, and dread FX intensity.

## Anti-AI-Slop Rejections
- Rejected generic bright green zombie skin, glowing neon outlines, floating cartoon blood sprites, uniform grey fog, and over-bloomed plastic shaders.
- Every new environmental mass (`entity_bio_growth.glb`) and entity (`entity_flesh_mass.glb`, `entity_observer.glb`, `entity_crawler.glb`) is custom-sculpted in **Blender 4.2.9 LTS** with organic displacement, exposed calcified bone, wet PBR roughness contrast, and animated GLSL subsurface pulse.

## Lighting & Atmosphere
- **Dynamic Headlamp Volumetric Cone** — Lightweight additive fade-cone attached to the player's headlamp catches drifting dust/fog without fragment-heavy raymarching.
- **Persistent Slate Bunker Fog + Round-5 3× Escalation** — Deepens into oppressive near-blindness every 5th round while practical sodium/surgical fixtures and emergency beacons anchor sightlines.
- **Selective Grading** — Cold desaturated shadows inside `SanitizeHdrPass` preserve oxidized crimson blood and amber signage while crushing sterile midtone flatness.
