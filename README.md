# NEON APEX — Cyber Highway Bike Racing Game

A high-speed retro-arcade / neon highway bike racing browser game built with **HTML5 Canvas**, **CSS**, and **vanilla JavaScript** (zero external game engines or frameworks).

## Features

- **Retro-Arcade / Neon Highway Visuals:** Dynamic curved perspective highway, striped synthwave sunset, cyber-skyline, scrolling neon palms and light pylons, 5 traffic vehicle types (including flashing Interceptor cruisers), radial speed lines, and twin nitro exhaust flames.
- **Bike Lean & Physics:** Smooth lateral steering with responsive bike tilt/lean physics, throttle/brake control, and Nitro Boost surge (330+ km/h).
- **Progressive Difficulty:** Base cruising speed and traffic density scale upward as your distance increases, while keeping at least one lane passable.
- **Scoring & Near-Miss Combos:** Distance and speed-multiplied scoring plus near-miss proximity bonuses (`+150` base points × combo multiplier) that also recharge Nitro.
- **Synthesized Web Audio API Sound Effects:** Dynamic dual-oscillator engine hum (pitch and lowpass filter track speed and nitro), nitro surge whoosh, combo-scaled near-miss chimes, crash impact, and trophy fanfare, with a persistent mute toggle.
- **Rider Profile, Trophies & Local Leaderboard:** Rider callsign entry screen, per-rider personal best tracking, 8 unlockable milestone trophies, and a clearly labeled **LOCAL ONLY** Top 10 leaderboard.

## Controls

| Action | Keyboard | Mouse / Touch |
| --- | --- | --- |
| **Steer & Lean** | `A` / `D` or `←` / `→` | Drag horizontally on the road or hold `◀` / `▶` pad buttons |
| **Throttle / Brake** | `W` / `S` or `↑` / `↓` | Hold `GAS` / `BRAKE` pad buttons |
| **Nitro Boost** | `Space` or `Shift` | Hold `⚡ NITRO` pad button |
| **Pause / Resume** | `P` or `Esc` | Click `⏸ PAUSE` |
| **Mute / Unmute Audio** | `M` | Click `🔊 AUDIO ON` / `🔇 MUTED` |
| **Instant Restart** | `R` or `Enter` (on Game Over) | Click `INSTANT RESTART ↻` |

## Project Structure & Code Architecture

```text
├── public/
│   ├── index.html   # Arcade shell, HUD, modals (nickname, start, pause, game over, trophies), local leaderboard
│   ├── style.css    # Neon synthwave theme, responsive layout, HUD meters, and on-screen controls
│   └── game.js      # Modularized game engine
├── .gitignore
└── README.md
```

Inside `public/game.js`, the code is organized into six decoupled modules so cloud features (such as Firebase Authentication and Firestore) can be added later without rewriting gameplay or rendering:

1. **`CONFIG` / `TROPHIES` / `VEHICLE_TYPES`** — Tuning constants (lane positions, speed caps, nitro rates, combo window) and the 8 milestone trophy definitions.
2. **`StorageModule`** — Persistence boundary handling rider name, per-rider personal bests, top 10 leaderboard entries, unlocked trophies, and audio settings.
3. **`AudioModule`** — Pure Web Audio API synthesizer with lazy `AudioContext` unlock, continuous speed-reactive engine oscillators, procedural noise bursts, and mute state management.
4. **`GameStateModule`** — Deterministic simulation state, bike lean/steering physics, fair traffic row spawning, near-miss and collision detection, particle emitters, and live trophy checks.
5. **`RendererModule`** — HTML5 2D Canvas renderer built around a shared `projectRoad(laneX, z, state, W, H)` perspective helper for road strips, scenery, traffic, player bike, particles, and speed lines.
6. **`UIModule`** — DOM event bindings, keyboard/pointer/touch input handling, modal screen routing, HUD updates, and the `requestAnimationFrame` loop.

## Current `localStorage` Implementation

All persistence is currently **local-only** in the browser via `StorageModule`:

| Key | Purpose |
| --- | --- |
| `neon_apex_rider_v1` | Active rider callsign (2–14 uppercase characters) |
| `neon_apex_pb_map_v1` | Map of per-rider personal best records (`score`, `distanceKm`, `maxSpeedKmh`, `nearMisses`) |
| `neon_apex_local_board_v1` | Top 10 local runs sorted by score and distance |
| `neon_apex_trophies_v1` | Map of unlocked milestone trophy IDs with timestamps and rider name |
| `neon_apex_settings_v1` | Audio preferences (`{ muted: boolean }`) |

## Running Locally

Serve the `public/` directory using any static web server, for example:

```bash
python -m http.server 4173 --directory public --bind 127.0.0.1
```

Then open `http://127.0.0.1:4173/` in your browser.
