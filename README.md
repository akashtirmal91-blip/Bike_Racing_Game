# NEON APEX — Cyber Highway Bike Racing Game

**Live Site:** https://bike-racing-e79fd.web.app

A high-speed retro-arcade / neon highway bike racing browser game built with **HTML5 Canvas**, **CSS**, **vanilla JavaScript (ES Modules)**, and **Firebase** (Anonymous Authentication, Cloud Firestore, and Firebase Hosting) on the free Spark plan.

## Features

- **Retro-Arcade / Neon Highway Visuals:** Dynamic curved perspective highway, striped synthwave sunset, cyber-skyline, scrolling neon palms and light pylons, 5 traffic vehicle types (including flashing Interceptor cruisers), radial speed lines, and twin nitro exhaust flames.
- **Bike Lean & Physics:** Smooth lateral steering with responsive bike tilt/lean physics, throttle/brake control, and Nitro Boost surge (330+ km/h).
- **Progressive Difficulty:** Base cruising speed and traffic density scale upward as your distance increases, while keeping at least one lane passable.
- **Scoring & Near-Miss Combos:** Distance and speed-multiplied scoring plus near-miss proximity bonuses (`+150` base points × combo multiplier) that also recharge Nitro.
- **Synthesized Web Audio API Sound Effects:** Dynamic dual-oscillator engine hum (pitch and lowpass filter track speed and nitro), nitro surge whoosh, combo-scaled near-miss chimes, crash impact, and trophy fanfare, with a persistent mute toggle.
- **Global Cloud Leaderboard & Offline Fallback:**
  - **Firebase Anonymous Authentication** assigns each rider a unique, persistent UID.
  - **Cloud Firestore** stores the shared `leaderboard` collection (document ID = UID, fields: `playerName`, `bestScore`, `updatedAt`) and streams the **Top 10 global riders** in real time via `onSnapshot`.
  - **Transaction-Safe Personal Best Updates:** Uses `runTransaction` to create or update a rider's document **only** when their new score strictly exceeds their stored `bestScore`.
  - **Live `CLOUD` / `OFFLINE` Status:** Displays `CLOUD` when connected to Firebase/Firestore, or `OFFLINE` with automatic local gameplay and `localStorage` score fallback when disconnected.
- **Trophies & Rider Profile:** Rider callsign entry screen, 8 unlockable milestone trophies, and persistent audio preferences.

## Controls

| Action | Keyboard | Mouse / Touch |
| --- | --- | --- |
| **Steer & Lean** | `A` / `D` or `←` / `→` | Drag horizontally on the road or hold `◀` / `▶` pad buttons |
| **Throttle / Brake** | `W` / `S` or `↑` / `↓` | Hold `GAS` / `BRAKE` pad buttons |
| **Nitro Boost** | `Space` or `Shift` | Hold `⚡ NITRO` pad button |
| **Pause / Resume** | `P` or `Esc` | Click `⏸ PAUSE` |
| **Mute / Unmute Audio** | `M` | Click `🔊 AUDIO ON` / `🔇 MUTED` |
| **Instant Restart** | `R` or `Enter` (on Game Over) | Click `INSTANT RESTART ↻` |

## Project Structure & Cloud Architecture

```text
├── public/
│   ├── index.html            # Arcade shell, HUD, modals, CLOUD/OFFLINE status pills, leaderboard panel
│   ├── style.css             # Neon synthwave theme, responsive layout, HUD meters, and status badges
│   ├── firebase-service.js   # Firebase v13.5.0 ES module (Anonymous Auth, Firestore onSnapshot, runTransaction)
│   └── game.js               # Decoupled game modules (CONFIG, StorageModule, AudioModule, GameStateModule, RendererModule, UIModule)
├── firebase.json             # Firestore rules & index configuration
├── .firebaserc               # Default Firebase project alias (bike-racing-e79fd)
├── firestore.rules           # Strict Firestore security rules for /leaderboard/{userId}
├── firestore.indexes.json    # Firestore index configuration
├── .gitignore
└── README.md
```

### How Cloud Sync Works (Spark Plan Friendly)

1. **`FirebaseService` (`public/firebase-service.js`):**
   - Initializes Firebase JS SDK `v13.5.0` and signs the player in via `signInAnonymously(auth)` inside `onAuthStateChanged`.
   - Subscribes to a single real-time query (`query(collection(db, 'leaderboard'), orderBy('bestScore', 'desc'), limit(10))`) and the player's own `leaderboard/{uid}` document via `onSnapshot` — avoiding repeated polling reads.
   - At Game Over, `submitBestScore(playerName, score)` checks the known cloud best and executes `runTransaction` to write `{ playerName, bestScore, updatedAt: serverTimestamp() }` **only** if the new integer score strictly beats the player's existing Firestore `bestScore`.
   - Automatically switches between `CLOUD` and `OFFLINE` states on network or backend errors without interrupting gameplay.

2. **Firestore Security Rules (`firestore.rules`):**
   - `allow read: if request.auth != null;` — Only authenticated players (including anonymous riders) can read the leaderboard.
   - `allow create` / `allow update` — Restricted to `request.auth.uid == userId`, validating exact keys (`playerName`, `bestScore`, `updatedAt`), string length (`2..14`), positive integer score (`1..10,000,000`), `updatedAt == request.time`, and strictly increasing `bestScore` on update (`request.resource.data.bestScore > resource.data.bestScore`).
   - `allow delete: if false;` and default deny on all other collections.

3. **Local Persistence (`StorageModule` in `public/game.js`):**
   - Stores offline fallback runs, rider callsign (`neon_apex_rider_v1`), offline personal bests (`neon_apex_pb_map_v1`), unlocked trophies (`neon_apex_trophies_v1`), and mute preference (`neon_apex_settings_v1`) in `localStorage`. Old local scores are not auto-migrated to Firestore.

## Running Locally

Serve the `public/` directory using any static web server:

```bash
python -m http.server 4173 --directory public --bind 127.0.0.1
```

Then open `http://127.0.0.1:4173/` in your browser.

## Deploying to Firebase (Spark Plan)

1. Sign in to the Firebase CLI (`firebase login`) and verify project **`bike-racing-e79fd`** (`firebase use`).
2. Deploy Firestore security rules only:

```bash
firebase deploy --only firestore:rules --project bike-racing-e79fd
```

3. Deploy the static site to Firebase Hosting (`public/`):

```bash
firebase deploy --only hosting --project bike-racing-e79fd
```

Live Hosting URL: https://bike-racing-e79fd.web.app
