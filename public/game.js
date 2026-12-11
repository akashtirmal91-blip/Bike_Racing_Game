/**
 * NEON APEX - High-Speed Cyber Bike Racer
 * Modularized into CONFIG, StorageModule (local fallback + settings/trophies),
 * FirebaseService (Anonymous Auth + Cloud Firestore leaderboard), AudioModule,
 * GameStateModule, RendererModule, and UIModule.
 */
import { FirebaseService } from './firebase-service.js';

(() => {
  'use strict';

  /* =========================================================
     1. CONFIG & CONSTANTS
     ========================================================= */
  const CONFIG = {
    CANVAS_WIDTH: 960,
    CANVAS_HEIGHT: 600,
    LANES: [-0.74, -0.25, 0.25, 0.74],
    ROAD_BOUND: 0.88,
    PLAYER_HALF_W: 0.095,
    NEAR_MISS_MARGIN: 0.165,
    BASE_CRUISE_KMH: 138,
    MIN_SPEED_KMH: 92,
    THROTTLE_BONUS_KMH: 78,
    NITRO_BONUS_KMH: 118,
    SPEED_SCALING_PER_KM: 19,
    MAX_CRUISE_KMH: 255,
    NITRO_DRAIN_PER_SEC: 36,
    NITRO_PASSIVE_REGEN: 4.5,
    NITRO_NEAR_MISS_GAIN: 16,
    COMBO_WINDOW_SEC: 3.4,
    NEAR_MISS_BASE_PTS: 150,
    MAX_LEADERBOARD_ENTRIES: 10,
    STORAGE_KEYS: {
      RIDER_NAME: 'neon_apex_rider_v1',
      PERSONAL_BESTS: 'neon_apex_pb_map_v1',
      LEADERBOARD: 'neon_apex_local_board_v1',
      TROPHIES: 'neon_apex_trophies_v1',
      SETTINGS: 'neon_apex_settings_v1'
    }
  };

  const TROPHIES = [
    {
      id: 'first_ignition',
      icon: '🏍️',
      title: 'First Ignition',
      desc: 'Reach 0.30 km in a single run',
      check: (s) => s.distanceKm >= 0.3
    },
    {
      id: 'speed_demon',
      icon: '⚡',
      title: 'Speed Demon',
      desc: 'Hit 250 km/h on the highway',
      check: (s) => s.maxSpeedKmh >= 250
    },
    {
      id: 'hyperdrive',
      icon: '🔥',
      title: 'Hyperdrive 330',
      desc: 'Break 330 km/h with Nitro Boost',
      check: (s) => s.maxSpeedKmh >= 330
    },
    {
      id: 'needle_threader',
      icon: '🎯',
      title: 'Thread the Needle',
      desc: 'Score 5 near-misses in one run',
      check: (s) => s.nearMisses >= 5
    },
    {
      id: 'ghost_rider',
      icon: '👻',
      title: 'Ghost Rider',
      desc: 'Score 15 near-misses in one run',
      check: (s) => s.nearMisses >= 15
    },
    {
      id: 'highway_legend',
      icon: '🛣️',
      title: 'Highway Legend',
      desc: 'Ride 4.00 km in one run',
      check: (s) => s.distanceKm >= 4.0
    },
    {
      id: 'neon_ace',
      icon: '💎',
      title: 'Neon Ace',
      desc: 'Score 8,000+ points in one run',
      check: (s) => s.score >= 8000
    },
    {
      id: 'apex_overlord',
      icon: '👑',
      title: 'Apex Overlord',
      desc: 'Score 20,000+ points in one run',
      check: (s) => s.score >= 20000
    }
  ];

  const VEHICLE_TYPES = [
    { kind: 'coupe', label: 'Coupe', halfW: 0.135, bodyColor: '#ff2aa5', trimColor: '#00f0ff', speedMin: 72, speedMax: 112, heightScale: 0.88 },
    { kind: 'sedan', label: 'Sedan', halfW: 0.145, bodyColor: '#2d7dff', trimColor: '#72f7ff', speedMin: 68, speedMax: 104, heightScale: 0.96 },
    { kind: 'van', label: 'Cyber Van', halfW: 0.16, bodyColor: '#9b3bff', trimColor: '#ffd447', speedMin: 60, speedMax: 92, heightScale: 1.18 },
    { kind: 'semi', label: 'Heavy Rig', halfW: 0.18, bodyColor: '#ff6b2b', trimColor: '#ffe082', speedMin: 52, speedMax: 78, heightScale: 1.45 },
    { kind: 'interceptor', label: 'Interceptor', halfW: 0.14, bodyColor: '#11162b', trimColor: '#ff3366', speedMin: 92, speedMax: 128, heightScale: 0.92 }
  ];

  /* =========================================================
     2. STORAGE MODULE (localStorage adapter — Firebase-ready)
     ========================================================= */
  const StorageModule = (() => {
    function readJSON(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_err) {
        return fallback;
      }
    }

    function writeJSON(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch (_err) {
        // Ignore storage quota or restricted-mode errors gracefully
      }
    }

    function getRiderName() {
      try {
        return window.localStorage.getItem(CONFIG.STORAGE_KEYS.RIDER_NAME) || '';
      } catch (_err) {
        return '';
      }
    }

    function setRiderName(name) {
      const cleaned = name.trim().toUpperCase().slice(0, 14);
      try {
        window.localStorage.setItem(CONFIG.STORAGE_KEYS.RIDER_NAME, cleaned);
      } catch (_err) {
        // No-op
      }
      return cleaned;
    }

    function getSettings() {
      return readJSON(CONFIG.STORAGE_KEYS.SETTINGS, { muted: false });
    }

    function saveSettings(settings) {
      writeJSON(CONFIG.STORAGE_KEYS.SETTINGS, settings);
    }

    function getPersonalBestsMap() {
      return readJSON(CONFIG.STORAGE_KEYS.PERSONAL_BESTS, {});
    }

    function getRiderBest(riderName) {
      const map = getPersonalBestsMap();
      return map[riderName] || { score: 0, distanceKm: 0, maxSpeedKmh: 0, nearMisses: 0 };
    }

    function getLeaderboard() {
      const list = readJSON(CONFIG.STORAGE_KEYS.LEADERBOARD, []);
      return Array.isArray(list) ? list : [];
    }

    function getUnlockedTrophies() {
      return readJSON(CONFIG.STORAGE_KEYS.TROPHIES, {});
    }

    function unlockTrophy(trophyId, riderName) {
      const unlocked = getUnlockedTrophies();
      if (unlocked[trophyId]) return false;
      unlocked[trophyId] = {
        unlockedAt: Date.now(),
        rider: riderName || 'RIDER'
      };
      writeJSON(CONFIG.STORAGE_KEYS.TROPHIES, unlocked);
      return true;
    }

    /**
     * Persists a completed run locally.
     * In a future Firebase step, this method can also submit to Firestore.
     */
    function saveRunResult(riderName, stats) {
      const rider = (riderName || 'RIDER').toUpperCase();
      const pbMap = getPersonalBestsMap();
      const prevBest = pbMap[rider] || { score: 0, distanceKm: 0, maxSpeedKmh: 0, nearMisses: 0 };
      const isNewPersonalBest = stats.score > prevBest.score;

      pbMap[rider] = {
        score: Math.max(prevBest.score, stats.score),
        distanceKm: Math.max(prevBest.distanceKm, Number(stats.distanceKm.toFixed(2))),
        maxSpeedKmh: Math.max(prevBest.maxSpeedKmh, Math.round(stats.maxSpeedKmh)),
        nearMisses: Math.max(prevBest.nearMisses, stats.nearMisses)
      };
      writeJSON(CONFIG.STORAGE_KEYS.PERSONAL_BESTS, pbMap);

      const board = getLeaderboard();
      if (stats.score > 0) {
        board.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          rider,
          score: Math.round(stats.score),
          distanceKm: Number(stats.distanceKm.toFixed(2)),
          maxSpeedKmh: Math.round(stats.maxSpeedKmh),
          nearMisses: stats.nearMisses,
          createdAt: Date.now()
        });
        board.sort((a, b) => b.score - a.score || b.distanceKm - a.distanceKm);
        writeJSON(
          CONFIG.STORAGE_KEYS.LEADERBOARD,
          board.slice(0, CONFIG.MAX_LEADERBOARD_ENTRIES)
        );
      }

      return {
        isNewPersonalBest,
        personalBest: pbMap[rider],
        leaderboard: getLeaderboard()
      };
    }

    function resetAllLocalData() {
      try {
        window.localStorage.removeItem(CONFIG.STORAGE_KEYS.PERSONAL_BESTS);
        window.localStorage.removeItem(CONFIG.STORAGE_KEYS.LEADERBOARD);
        window.localStorage.removeItem(CONFIG.STORAGE_KEYS.TROPHIES);
      } catch (_err) {
        // No-op
      }
    }

    return {
      getRiderName,
      setRiderName,
      getSettings,
      saveSettings,
      getRiderBest,
      getLeaderboard,
      getUnlockedTrophies,
      unlockTrophy,
      saveRunResult,
      resetAllLocalData
    };
  })();

  /* =========================================================
     3. AUDIO MODULE (Synthesized Web Audio API)
     ========================================================= */
  const AudioModule = (() => {
    let ctx = null;
    let masterGain = null;
    let engineOsc1 = null;
    let engineOsc2 = null;
    let engineFilter = null;
    let engineGain = null;
    let engineRunning = false;
    let muted = StorageModule.getSettings().muted === true;
    let nitroCooldown = 0;

    function ensureContext() {
      if (ctx) return ctx;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.42;
      masterGain.connect(ctx.destination);
      return ctx;
    }

    function unlock() {
      const c = ensureContext();
      if (!c) return;
      if (c.state === 'suspended') {
        c.resume().catch(() => {});
      }
    }

    function setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      StorageModule.saveSettings({ muted });
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.03);
      }
    }

    function isMuted() {
      return muted;
    }

    function startEngine() {
      const c = ensureContext();
      if (!c || engineRunning) return;
      unlock();

      engineFilter = c.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 220;
      engineFilter.Q.value = 2.4;

      engineGain = c.createGain();
      engineGain.gain.value = 0.001;

      engineOsc1 = c.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 54;

      engineOsc2 = c.createOscillator();
      engineOsc2.type = 'triangle';
      engineOsc2.frequency.value = 108;

      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);

      engineOsc1.start();
      engineOsc2.start();
      engineRunning = true;
      engineGain.gain.setTargetAtTime(0.14, c.currentTime, 0.08);
    }

    function updateEngine(speedKmh, nitroActive, dt) {
      if (nitroCooldown > 0) nitroCooldown = Math.max(0, nitroCooldown - dt);
      if (!engineRunning || !ctx) return;

      const t = Math.max(0, Math.min(1, (speedKmh - 80) / 260));
      const baseFreq = 52 + t * 92 + (nitroActive ? 34 : 0);
      const filterFreq = 210 + t * 880 + (nitroActive ? 650 : 0);
      const targetGain = nitroActive ? 0.2 : 0.12 + t * 0.06;

      engineOsc1.frequency.setTargetAtTime(baseFreq, ctx.currentTime, 0.05);
      engineOsc2.frequency.setTargetAtTime(baseFreq * 2.01, ctx.currentTime, 0.05);
      engineFilter.frequency.setTargetAtTime(filterFreq, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.06);

      if (nitroActive && nitroCooldown <= 0) {
        playNitroPulse();
        nitroCooldown = 0.28;
      }
    }

    function stopEngine() {
      if (!engineRunning || !ctx) return;
      try {
        engineGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
        const o1 = engineOsc1;
        const o2 = engineOsc2;
        setTimeout(() => {
          try {
            o1.stop();
            o2.stop();
          } catch (_err) {
            // Already stopped
          }
        }, 80);
      } catch (_err) {
        // Ignore cleanup errors
      }
      engineRunning = false;
      engineOsc1 = null;
      engineOsc2 = null;
      engineFilter = null;
      engineGain = null;
    }

    function createNoiseBuffer(durationSec) {
      const c = ensureContext();
      if (!c) return null;
      const sampleCount = Math.floor(c.sampleRate * durationSec);
      const buffer = c.createBuffer(1, sampleCount, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    function playNitroPulse() {
      const c = ensureContext();
      if (!c || muted) return;
      const now = c.currentTime;

      const noiseSrc = c.createBufferSource();
      noiseSrc.buffer = createNoiseBuffer(0.32);

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(380, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.25);
      filter.Q.value = 1.6;

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      noiseSrc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.31);
    }

    function playNearMiss(combo = 1) {
      const c = ensureContext();
      if (!c || muted) return;
      unlock();
      const now = c.currentTime;

      // Dopplered wind whoosh
      const noiseSrc = c.createBufferSource();
      noiseSrc.buffer = createNoiseBuffer(0.26);
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1500, now);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.24);
      filter.Q.value = 2.2;

      const whooshGain = c.createGain();
      whooshGain.gain.setValueAtTime(0.01, now);
      whooshGain.gain.linearRampToValueAtTime(0.32, now + 0.05);
      whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      noiseSrc.connect(filter);
      filter.connect(whooshGain);
      whooshGain.connect(masterGain);
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.26);

      // Bonus ping rising with combo
      const ping = c.createOscillator();
      const pingGain = c.createGain();
      const baseHz = 540 + Math.min(combo, 8) * 65;
      ping.type = 'sine';
      ping.frequency.setValueAtTime(baseHz, now + 0.02);
      ping.frequency.exponentialRampToValueAtTime(baseHz * 1.45, now + 0.16);
      pingGain.gain.setValueAtTime(0.16, now + 0.02);
      pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      ping.connect(pingGain);
      pingGain.connect(masterGain);
      ping.start(now + 0.02);
      ping.stop(now + 0.23);
    }

    function playCrash() {
      const c = ensureContext();
      if (!c || muted) return;
      unlock();
      const now = c.currentTime;

      // Noise explosion
      const noiseSrc = c.createBufferSource();
      noiseSrc.buffer = createNoiseBuffer(0.65);
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, now);
      filter.frequency.exponentialRampToValueAtTime(120, now + 0.62);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);

      noiseSrc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.65);

      // Sub impact thump
      const sub = c.createOscillator();
      const subGain = c.createGain();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(135, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.42);
      subGain.gain.setValueAtTime(0.45, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      sub.connect(subGain);
      subGain.connect(masterGain);
      sub.start(now);
      sub.stop(now + 0.46);
    }

    function playTrophyUnlock() {
      const c = ensureContext();
      if (!c || muted) return;
      unlock();
      const now = c.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        const t0 = now + idx * 0.065;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.14, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(t0);
        osc.stop(t0 + 0.23);
      });
    }

    function playClick() {
      const c = ensureContext();
      if (!c || muted) return;
      unlock();
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.065);
    }

    return {
      unlock,
      setMuted,
      isMuted,
      startEngine,
      updateEngine,
      stopEngine,
      playNearMiss,
      playCrash,
      playTrophyUnlock,
      playClick
    };
  })();

  /* =========================================================
     4. GAME STATE & PHYSICS MODULE
     ========================================================= */
  const GameStateModule = (() => {
    const state = {
      mode: 'nickname', // nickname | start | playing | paused | gameover | trophies
      riderName: '',
      elapsed: 0,
      scrollOffset: 0,
      roadCurvePhase: 0,
      roadCurve: 0,
      player: {
        x: 0.25,
        vx: 0,
        lean: 0,
        speedKmh: CONFIG.BASE_CRUISE_KMH,
        nitro: 100,
        nitroActive: false,
        nitroDepletedLock: false
      },
      run: {
        score: 0,
        distanceKm: 0,
        maxSpeedKmh: 0,
        nearMisses: 0,
        combo: 1,
        comboTimer: 0,
        newlyUnlockedTrophies: []
      },
      traffic: [],
      scenery: [],
      particles: [],
      popups: [],
      spawnTimer: 0.5,
      shakeAmount: 0,
      flashAlpha: 0,
      flashColor: '#ff2aa5'
    };

    const callbacks = {
      onTrophyUnlocked: null,
      onGameOver: null
    };

    function setCallbacks(cbs) {
      Object.assign(callbacks, cbs);
    }

    function initScenery() {
      state.scenery = [];
      for (let i = 0; i < 16; i++) {
        const z = i / 16;
        state.scenery.push(
          { side: -1, z, kind: i % 3 === 0 ? 'palm' : 'pylon', hue: i % 2 === 0 ? '#00f0ff' : '#ff2aa5' },
          { side: 1, z, kind: i % 3 === 0 ? 'palm' : 'pylon', hue: i % 2 === 0 ? '#ff2aa5' : '#00f0ff' }
        );
      }
    }

    function resetRun() {
      state.scrollOffset = 0;
      state.roadCurvePhase = 0;
      state.roadCurve = 0;
      state.player = {
        x: 0.25,
        vx: 0,
        lean: 0,
        speedKmh: CONFIG.BASE_CRUISE_KMH,
        nitro: 100,
        nitroActive: false,
        nitroDepletedLock: false
      };
      state.run = {
        score: 0,
        distanceKm: 0,
        maxSpeedKmh: CONFIG.BASE_CRUISE_KMH,
        nearMisses: 0,
        combo: 1,
        comboTimer: 0,
        newlyUnlockedTrophies: []
      };
      state.traffic = [];
      state.particles = [];
      state.popups = [];
      state.spawnTimer = 0.35;
      state.shakeAmount = 0;
      state.flashAlpha = 0;
      initScenery();
      seedInitialTraffic();
    }

    function seedInitialTraffic() {
      spawnTrafficRow(0.58);
      spawnTrafficRow(0.86);
    }

    function spawnTrafficRow(initialZ = 1.04) {
      const difficulty = Math.min(1, state.run.distanceKm / 4.5);
      const maxCarsInRow = difficulty > 0.55 ? 3 : 2;
      const desiredCount = Math.random() < 0.32 + difficulty * 0.42 ? maxCarsInRow : 1;

      // Filter lanes that do not collide near the spawn horizon
      const availableLanes = CONFIG.LANES.filter((laneX) => {
        return !state.traffic.some(
          (c) => Math.abs(c.x - laneX) < 0.22 && Math.abs(c.z - initialZ) < 0.22
        );
      });

      if (availableLanes.length <= 1) return; // Always keep at least 1 lane clear

      // Shuffle available lanes
      for (let i = availableLanes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [availableLanes[i], availableLanes[j]] = [availableLanes[j], availableLanes[i]];
      }

      const spawnCount = Math.min(desiredCount, availableLanes.length - 1);
      for (let i = 0; i < spawnCount; i++) {
        const type = VEHICLE_TYPES[Math.floor(Math.random() * VEHICLE_TYPES.length)];
        const speedJitter = type.speedMin + Math.random() * (type.speedMax - type.speedMin);
        const trafficSpeedKmh = speedJitter + difficulty * 28;
        state.traffic.push({
          x: availableLanes[i],
          z: initialZ + Math.random() * 0.04,
          halfW: type.halfW,
          type,
          speedKmh: trafficSpeedKmh,
          nearMissed: false,
          sirenPhase: Math.random() * Math.PI * 2
        });
      }
    }

    function addPopup(text, xNorm, zNorm, color = '#2cff9e') {
      state.popups.push({
        text,
        x: xNorm,
        z: zNorm,
        yOffset: 0,
        life: 1.05,
        maxLife: 1.05,
        color
      });
    }

    function spawnNitroParticles(dt) {
      const rate = state.player.nitroActive ? 4 : 1;
      for (let i = 0; i < rate; i++) {
        if (!state.player.nitroActive && Math.random() > dt * 28) continue;
        state.particles.push({
          x: state.player.x + (Math.random() - 0.5) * 0.05,
          z: -0.015,
          vx: (Math.random() - 0.5) * 0.14,
          vz: -0.35 - Math.random() * 0.35,
          size: state.player.nitroActive ? 7 + Math.random() * 7 : 3 + Math.random() * 3,
          life: state.player.nitroActive ? 0.32 : 0.2,
          maxLife: state.player.nitroActive ? 0.32 : 0.2,
          color: state.player.nitroActive
            ? Math.random() < 0.5 ? '#00f0ff' : '#ff2aa5'
            : '#ff944d'
        });
      }
    }

    function spawnCrashBurst() {
      for (let i = 0; i < 42; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.2 + Math.random() * 1.1;
        state.particles.push({
          x: state.player.x,
          z: 0.01,
          vx: Math.cos(angle) * speed * 0.6,
          vz: Math.sin(angle) * speed * 0.35,
          size: 5 + Math.random() * 10,
          life: 0.45 + Math.random() * 0.45,
          maxLife: 0.9,
          color: ['#ff2aa5', '#ffd447', '#ff6b2b', '#00f0ff'][i % 4]
        });
      }
    }

    function evaluateTrophies() {
      for (const trophy of TROPHIES) {
        if (trophy.check(state.run)) {
          const isNew = StorageModule.unlockTrophy(trophy.id, state.riderName);
          if (isNew) {
            state.run.newlyUnlockedTrophies.push(trophy);
            AudioModule.playTrophyUnlock();
            if (callbacks.onTrophyUnlocked) {
              callbacks.onTrophyUnlocked(trophy);
            }
          }
        }
      }
    }

    function updateIdle(dt) {
      state.elapsed += dt;
      state.scrollOffset = (state.scrollOffset + dt * 2.4) % 1;
      state.roadCurvePhase += dt * 0.45;
      state.roadCurve = Math.sin(state.roadCurvePhase) * 0.22;

      for (const item of state.scenery) {
        item.z -= dt * 0.55;
        if (item.z < -0.05) item.z += 1.05;
      }
    }

    function updatePlaying(dt, input) {
      state.elapsed += dt;
      const p = state.player;
      const run = state.run;

      // 1. Road curvature & subtle centrifugal drift
      state.roadCurvePhase += dt * (0.35 + Math.min(0.45, run.distanceKm * 0.08));
      state.roadCurve = Math.sin(state.roadCurvePhase) * 0.32;

      // 2. Speed & Nitro physics
      const distanceBonus = Math.min(
        CONFIG.MAX_CRUISE_KMH - CONFIG.BASE_CRUISE_KMH,
        run.distanceKm * CONFIG.SPEED_SCALING_PER_KM
      );
      let targetSpeed = CONFIG.BASE_CRUISE_KMH + distanceBonus;

      if (input.up) targetSpeed += CONFIG.THROTTLE_BONUS_KMH;
      if (input.down) targetSpeed = Math.max(CONFIG.MIN_SPEED_KMH, targetSpeed - 72);

      if (input.nitro && p.nitro > 1 && !p.nitroDepletedLock) {
        p.nitroActive = true;
        targetSpeed += CONFIG.NITRO_BONUS_KMH;
        p.nitro = Math.max(0, p.nitro - CONFIG.NITRO_DRAIN_PER_SEC * dt);
        if (p.nitro <= 0.5) {
          p.nitroDepletedLock = true;
        }
      } else {
        p.nitroActive = false;
        p.nitro = Math.min(100, p.nitro + CONFIG.NITRO_PASSIVE_REGEN * dt);
        if (p.nitro > 18) p.nitroDepletedLock = false;
      }

      const accelRate = p.nitroActive ? 5.2 : 3.2;
      p.speedKmh += (targetSpeed - p.speedKmh) * Math.min(1, dt * accelRate);
      run.maxSpeedKmh = Math.max(run.maxSpeedKmh, p.speedKmh);

      // 3. Lateral steering (keyboard/button OR pointer target)
      let steerAxis = 0;
      if (input.left) steerAxis -= 1;
      if (input.right) steerAxis += 1;

      if (steerAxis === 0 && input.pointerActive && input.pointerTargetX !== null) {
        const diff = input.pointerTargetX - p.x;
        if (Math.abs(diff) > 0.015) {
          steerAxis = Math.max(-1, Math.min(1, diff * 4.5));
        }
      }

      const steerAgility = 2.65 + (p.speedKmh / 350) * 0.6;
      const targetVx = steerAxis * steerAgility;
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 13);

      // Gentle curve pull adds lively highway feel
      p.x += (p.vx - state.roadCurve * 0.08) * dt;
      p.x = Math.max(-CONFIG.ROAD_BOUND, Math.min(CONFIG.ROAD_BOUND, p.x));

      const targetLean = Math.max(-0.42, Math.min(0.42, p.vx * 0.16));
      p.lean += (targetLean - p.lean) * Math.min(1, dt * 14);

      // 4. Distance, Score & Combo timers
      const kmDelta = (p.speedKmh / 3600) * dt * 2.25; // arcade pacing multiplier
      run.distanceKm += kmDelta;
      const speedMult = 1 + (p.speedKmh - 120) / 140 + (p.nitroActive ? 0.5 : 0);
      run.score += kmDelta * 1250 * Math.max(1, speedMult);

      if (run.comboTimer > 0) {
        run.comboTimer -= dt;
        if (run.comboTimer <= 0) {
          run.combo = 1;
        }
      }

      // 5. Scroll road & scenery
      const roadProgressRate = (p.speedKmh / 140) * dt * 2.8;
      state.scrollOffset = (state.scrollOffset + roadProgressRate) % 1;

      for (const item of state.scenery) {
        item.z -= (p.speedKmh / 180) * dt * 0.95;
        if (item.z < -0.04) item.z += 1.04;
      }

      // 6. Traffic spawning (density ramps up smoothly)
      const densityFactor = Math.min(1, run.distanceKm / 4.2);
      const maxVehicles = Math.floor(5 + densityFactor * 7);
      state.spawnTimer -= dt * (p.speedKmh / 150);
      if (state.spawnTimer <= 0 && state.traffic.length < maxVehicles) {
        spawnTrafficRow(1.03);
        state.spawnTimer = Math.max(0.36, 0.92 - densityFactor * 0.48);
      }

      // 7. Traffic movement, near-miss, & collision
      for (let i = state.traffic.length - 1; i >= 0; i--) {
        const car = state.traffic[i];
        car.sirenPhase += dt * 9;
        const relKmh = Math.max(28, p.speedKmh - car.speedKmh);
        const zStep = (relKmh / 245) * dt * 0.78;
        const prevZ = car.z;
        car.z -= zStep;

        // Collision check around player's Z plane
        const inPlayerZ = car.z <= 0.042 && car.z >= -0.042;
        const hitDist = car.halfW + CONFIG.PLAYER_HALF_W;
        const dx = Math.abs(p.x - car.x);

        if (inPlayerZ && dx < hitDist * 0.86) {
          // Crash!
          triggerCrash();
          return;
        }

        // Near-miss check when vehicle sweeps right past the player
        if (!car.nearMissed && prevZ > 0.02 && car.z <= 0.02) {
          if (dx >= hitDist * 0.86 && dx <= hitDist + CONFIG.NEAR_MISS_MARGIN) {
            car.nearMissed = true;
            run.nearMisses += 1;
            run.combo = Math.min(5, run.combo + 0.5);
            run.comboTimer = CONFIG.COMBO_WINDOW_SEC;
            const bonus = Math.round(CONFIG.NEAR_MISS_BASE_PTS * run.combo);
            run.score += bonus;
            p.nitro = Math.min(100, p.nitro + CONFIG.NITRO_NEAR_MISS_GAIN);
            state.flashAlpha = 0.16;
            state.flashColor = '#00f0ff';
            addPopup(`+${bonus} NEAR MISS!`, p.x, 0.09, '#2cff9e');
            AudioModule.playNearMiss(Math.round(run.combo * 2));
          }
        }

        if (car.z < -0.14) {
          state.traffic.splice(i, 1);
        }
      }

      // 8. Particles & popups
      spawnNitroParticles(dt);

      for (let i = state.particles.length - 1; i >= 0; i--) {
        const pt = state.particles[i];
        pt.x += pt.vx * dt;
        pt.z += pt.vz * dt;
        pt.life -= dt;
        if (pt.life <= 0) state.particles.splice(i, 1);
      }

      for (let i = state.popups.length - 1; i >= 0; i--) {
        const pop = state.popups[i];
        pop.yOffset -= dt * 42;
        pop.life -= dt;
        if (pop.life <= 0) state.popups.splice(i, 1);
      }

      // 9. Camera shake & screen flash decay
      if (p.nitroActive) {
        state.shakeAmount = Math.max(state.shakeAmount, 3.2);
      } else {
        state.shakeAmount = Math.max(0, state.shakeAmount - dt * 14);
      }
      state.flashAlpha = Math.max(0, state.flashAlpha - dt * 0.9);

      // 10. Audio & Trophy check
      AudioModule.updateEngine(p.speedKmh, p.nitroActive, dt);
      evaluateTrophies();
    }

    function triggerCrash() {
      state.mode = 'gameover';
      state.player.nitroActive = false;
      state.shakeAmount = 14;
      state.flashAlpha = 0.55;
      state.flashColor = '#ff2aa5';
      spawnCrashBurst();
      AudioModule.stopEngine();
      AudioModule.playCrash();
      evaluateTrophies();

      if (callbacks.onGameOver) {
        callbacks.onGameOver({
          score: Math.round(state.run.score),
          distanceKm: state.run.distanceKm,
          maxSpeedKmh: state.run.maxSpeedKmh,
          nearMisses: state.run.nearMisses,
          newlyUnlockedTrophies: [...state.run.newlyUnlockedTrophies]
        });
      }
    }

    function updateGameOverEffects(dt) {
      state.shakeAmount = Math.max(0, state.shakeAmount - dt * 22);
      state.flashAlpha = Math.max(0, state.flashAlpha - dt * 1.4);
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const pt = state.particles[i];
        pt.x += pt.vx * dt;
        pt.z += pt.vz * dt;
        pt.life -= dt;
        if (pt.life <= 0) state.particles.splice(i, 1);
      }
    }

    return {
      state,
      setCallbacks,
      initScenery,
      resetRun,
      updateIdle,
      updatePlaying,
      updateGameOverEffects
    };
  })();

  /* =========================================================
     5. RENDERER MODULE (HTML5 2D Canvas Perspective Engine)
     ========================================================= */
  const RendererModule = (() => {
    const HORIZON_RATIO = 0.36;
    const PLAYER_Y_RATIO = 0.855;

    /**
     * Projects normalized road coordinates (laneX in [-1..1], z in [0..1])
     * into screen pixel coordinates with perspective scaling and road curve.
     */
    function projectRoad(laneX, z, state, W, H) {
      const clampedZ = Math.max(-0.18, Math.min(1.05, z));
      const depth = 1 / (1 + clampedZ * 4.4);
      const minDepth = 1 / (1 + 1.0 * 4.4);
      const p = (depth - minDepth) / (1 - minDepth); // 1 at player z=0, 0 at horizon z=1

      const horizonY = H * HORIZON_RATIO;
      const playerY = H * PLAYER_Y_RATIO;
      const y = horizonY + (playerY - horizonY) * p;

      const cameraFollow = -state.player.x * 58 * p;
      const curveOffset = state.roadCurve * 155 * (1 - p) * (1 - p);
      const roadCenterX = W * 0.5 + cameraFollow + curveOffset;

      const halfWidth = (W * 0.036) + (W * 0.37) * p;
      const x = roadCenterX + laneX * halfWidth;

      return { x, y, p, roadCenterX, halfWidth };
    }

    function drawSkyAndHorizon(ctx, state, W, H) {
      const horizonY = H * HORIZON_RATIO;

      // Sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, '#050212');
      skyGrad.addColorStop(0.55, '#19083a');
      skyGrad.addColorStop(1, '#58125b');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, horizonY + 4);

      // Stars
      ctx.fillStyle = 'rgba(210, 245, 255, 0.72)';
      for (let i = 0; i < 38; i++) {
        const sx = ((i * 197 + 43) % W);
        const sy = ((i * 89 + 19) % (horizonY - 26));
        const twinkle = 0.5 + 0.5 * Math.sin(state.elapsed * 2.2 + i);
        ctx.globalAlpha = 0.25 + twinkle * 0.65;
        ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1.5, i % 4 === 0 ? 2 : 1.5);
      }
      ctx.globalAlpha = 1;

      // Synthwave retro sun
      const sunX = W * 0.5 + state.roadCurve * 60 - state.player.x * 18;
      const sunY = horizonY - 12;
      const sunR = 76;

      const sunGlow = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 2.1);
      sunGlow.addColorStop(0, 'rgba(255, 86, 178, 0.55)');
      sunGlow.addColorStop(1, 'rgba(255, 86, 178, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY);
      sunGrad.addColorStop(0, '#ffe66d');
      sunGrad.addColorStop(0.55, '#ff7b3b');
      sunGrad.addColorStop(1, '#ff2aa5');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR);

      // Sun scanline cutouts
      ctx.fillStyle = '#330a3f';
      for (let s = 0; s < 6; s++) {
        const sliceY = sunY - 8 - s * 11;
        ctx.fillRect(sunX - sunR, sliceY, sunR * 2, 2 + s * 0.6);
      }
      ctx.restore();

      // Distant Cyber-Skyline silhouettes
      ctx.fillStyle = '#110628';
      const cityShift = -state.player.x * 26 + state.roadCurve * 45;
      for (let i = -2; i < 24; i++) {
        const bw = 34 + (i * 17 % 24);
        const bh = 24 + ((i * 37) % 48);
        const bx = i * 44 + (cityShift % 44);
        ctx.fillRect(bx, horizonY - bh, bw, bh + 2);
        // Neon roof accent
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 240, 255, 0.45)' : 'rgba(255, 42, 165, 0.45)';
        ctx.fillRect(bx + 2, horizonY - bh, bw - 4, 2);
        ctx.fillStyle = '#110628';
      }

      // Ground plane below horizon
      const groundGrad = ctx.createLinearGradient(0, horizonY, 0, H);
      groundGrad.addColorStop(0, '#180736');
      groundGrad.addColorStop(0.4, '#0c0521');
      groundGrad.addColorStop(1, '#05020f');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, horizonY, W, H - horizonY);

      // Horizon laser line
      ctx.strokeStyle = '#ff2aa5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(W, horizonY);
      ctx.stroke();

      // Perspective ground grid lines outside road
      ctx.strokeStyle = 'rgba(255, 42, 165, 0.2)';
      ctx.lineWidth = 1;
      for (let g = 1; g <= 7; g++) {
        const gz = ((g / 7 - state.scrollOffset * 0.28) % 1 + 1) % 1;
        const proj = projectRoad(0, gz, state, W, H);
        ctx.beginPath();
        ctx.moveTo(0, proj.y);
        ctx.lineTo(W, proj.y);
        ctx.stroke();
      }
    }

    function drawHighway(ctx, state, W, H) {
      const steps = 26;
      const slicePts = [];
      for (let i = 0; i <= steps; i++) {
        const z = i / steps;
        slicePts.push(projectRoad(0, z, state, W, H));
      }

      // Draw road surface strip by strip (far to near)
      for (let i = steps; i > 0; i--) {
        const far = slicePts[i];
        const near = slicePts[i - 1];
        const segPhase = ((i / steps) + state.scrollOffset * 0.45) % 0.16;
        const stripeAlt = segPhase < 0.08;

        // Rumble shoulder
        const rumbleWFar = far.halfWidth * 1.1;
        const rumbleWNear = near.halfWidth * 1.1;
        ctx.fillStyle = stripeAlt ? '#ff2aa5' : '#00f0ff';
        ctx.beginPath();
        ctx.moveTo(far.roadCenterX - rumbleWFar, far.y);
        ctx.lineTo(far.roadCenterX + rumbleWFar, far.y);
        ctx.lineTo(near.roadCenterX + rumbleWNear, near.y);
        ctx.lineTo(near.roadCenterX - rumbleWNear, near.y);
        ctx.closePath();
        ctx.fill();

        // Asphalt strip
        ctx.fillStyle = stripeAlt ? '#131029' : '#0f0c22';
        ctx.beginPath();
        ctx.moveTo(far.roadCenterX - far.halfWidth, far.y);
        ctx.lineTo(far.roadCenterX + far.halfWidth, far.y);
        ctx.lineTo(near.roadCenterX + near.halfWidth, near.y);
        ctx.lineTo(near.roadCenterX - near.halfWidth, near.y);
        ctx.closePath();
        ctx.fill();

        // Dashed lane dividers (3 inner lines for 4 lanes)
        if (stripeAlt) {
          ctx.fillStyle = 'rgba(0, 240, 255, 0.72)';
          for (const laneDiv of [-0.5, 0, 0.5]) {
            const xFar = far.roadCenterX + laneDiv * far.halfWidth;
            const xNear = near.roadCenterX + laneDiv * near.halfWidth;
            const wFar = Math.max(1, far.halfWidth * 0.015);
            const wNear = Math.max(1.5, near.halfWidth * 0.018);
            ctx.beginPath();
            ctx.moveTo(xFar - wFar, far.y);
            ctx.lineTo(xFar + wFar, far.y);
            ctx.lineTo(xNear + wNear, near.y);
            ctx.lineTo(xNear - wNear, near.y);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    function drawScenery(ctx, state, W, H) {
      const sorted = [...state.scenery].sort((a, b) => b.z - a.z);
      for (const item of sorted) {
        if (item.z < -0.02 || item.z > 0.98) continue;
        const laneX = item.side * 1.36;
        const pt = projectRoad(laneX, item.z, state, W, H);
        const scale = Math.max(0.08, pt.p);

        ctx.save();
        ctx.translate(pt.x, pt.y);

        if (item.kind === 'pylon') {
          const poleH = 86 * scale;
          const poleW = Math.max(2, 5 * scale);
          ctx.fillStyle = '#1f1645';
          ctx.fillRect(-poleW * 0.5, -poleH, poleW, poleH);
          ctx.fillStyle = item.hue;
          ctx.shadowColor = item.hue;
          ctx.shadowBlur = 12 * scale;
          ctx.fillRect(-poleW * 1.4, -poleH, poleW * 2.8, Math.max(2, 5 * scale));
        } else {
          // Neon synthwave palm silhouette
          const trunkH = 95 * scale;
          ctx.strokeStyle = '#1c0f38';
          ctx.lineWidth = Math.max(2, 7 * scale);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(item.side * 12 * scale, -trunkH * 0.5, item.side * 5 * scale, -trunkH);
          ctx.stroke();

          ctx.strokeStyle = item.hue;
          ctx.lineWidth = Math.max(1.5, 3 * scale);
          const topX = item.side * 5 * scale;
          const topY = -trunkH;
          for (let f = -2; f <= 2; f++) {
            ctx.beginPath();
            ctx.moveTo(topX, topY);
            ctx.quadraticCurveTo(
              topX + f * 18 * scale,
              topY - 14 * scale,
              topX + f * 30 * scale,
              topY + 12 * scale
            );
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    function drawTrafficVehicle(ctx, car, state, W, H) {
      if (car.z < -0.1 || car.z > 1.02) return;
      const pt = projectRoad(car.x, car.z, state, W, H);
      const scale = Math.max(0.06, pt.p);
      const carW = car.halfW * 2 * pt.halfWidth;
      const carH = carW * 0.62 * car.type.heightScale;

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 2 * scale, carW * 0.54, Math.max(2, 8 * scale), 0, 0, Math.PI * 2);
      ctx.fill();

      // Underglow
      ctx.shadowColor = car.type.trimColor;
      ctx.shadowBlur = 10 * scale;

      // Main chassis
      const bodyTop = -carH;
      ctx.fillStyle = car.type.bodyColor;
      ctx.beginPath();
      ctx.roundRect(-carW * 0.5, bodyTop, carW, carH * 0.84, 5 * scale);
      ctx.fill();

      // Cabin / roof
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0c0b1e';
      ctx.beginPath();
      ctx.roundRect(-carW * 0.36, bodyTop - carH * 0.24, carW * 0.72, carH * 0.36, 4 * scale);
      ctx.fill();

      // Neon trim stripe
      ctx.fillStyle = car.type.trimColor;
      ctx.fillRect(-carW * 0.46, bodyTop + carH * 0.35, carW * 0.92, Math.max(1.5, 3 * scale));

      // Taillights
      ctx.fillStyle = '#ff2a55';
      ctx.shadowColor = '#ff2a55';
      ctx.shadowBlur = 8 * scale;
      const lightW = carW * 0.18;
      const lightH = Math.max(2, carH * 0.14);
      ctx.fillRect(-carW * 0.44, bodyTop + carH * 0.48, lightW, lightH);
      ctx.fillRect(carW * 0.44 - lightW, bodyTop + carH * 0.48, lightW, lightH);

      // Interceptor flashing siren bar
      if (car.type.kind === 'interceptor') {
        const flashLeft = Math.sin(car.sirenPhase) > 0;
        ctx.fillStyle = flashLeft ? '#ff2a55' : '#00f0ff';
        ctx.fillRect(-carW * 0.22, bodyTop - carH * 0.32, carW * 0.2, Math.max(2, 5 * scale));
        ctx.fillStyle = flashLeft ? '#00f0ff' : '#ff2a55';
        ctx.fillRect(carW * 0.02, bodyTop - carH * 0.32, carW * 0.2, Math.max(2, 5 * scale));
      }

      // Wheels
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#05050a';
      ctx.fillRect(-carW * 0.48, -carH * 0.16, carW * 0.16, carH * 0.2);
      ctx.fillRect(carW * 0.32, -carH * 0.16, carW * 0.16, carH * 0.2);

      ctx.restore();
    }

    function drawPlayerBike(ctx, state, W, H) {
      const p = state.player;
      const pt = projectRoad(p.x, 0, state, W, H);
      const bob = Math.sin(state.elapsed * 26) * (p.nitroActive ? 2.4 : 1.1);

      ctx.save();
      ctx.translate(pt.x, pt.y + bob);

      // Bike shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.beginPath();
      ctx.ellipse(0, 10, 34, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Apply bike lean angle
      ctx.rotate(p.lean);

      // Twin Nitro Exhaust Flames
      const flameLen = p.nitroActive ? 42 + Math.random() * 26 : 12 + Math.random() * 8;
      for (const exOffset of [-10, 10]) {
        const flameGrad = ctx.createLinearGradient(exOffset, 4, exOffset, 4 + flameLen);
        flameGrad.addColorStop(0, '#ffffff');
        flameGrad.addColorStop(0.35, p.nitroActive ? '#00f0ff' : '#ff9f43');
        flameGrad.addColorStop(1, 'rgba(255, 42, 165, 0)');
        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(exOffset - 5, 2);
        ctx.lineTo(exOffset + 5, 2);
        ctx.lineTo(exOffset, 6 + flameLen);
        ctx.closePath();
        ctx.fill();
      }

      // Rear Tire
      ctx.fillStyle = '#090a14';
      ctx.beginPath();
      ctx.roundRect(-10, -20, 20, 34, 7);
      ctx.fill();

      // Neon Rim Glow
      ctx.strokeStyle = p.nitroActive ? '#00f0ff' : '#ff2aa5';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = p.nitroActive ? '#00f0ff' : '#ff2aa5';
      ctx.shadowBlur = 14;
      ctx.strokeRect(-7, -14, 14, 22);
      ctx.shadowBlur = 0;

      // Bike Fairing / Body
      ctx.fillStyle = '#18143a';
      ctx.beginPath();
      ctx.moveTo(-24, -14);
      ctx.lineTo(0, -56);
      ctx.lineTo(24, -14);
      ctx.lineTo(14, 4);
      ctx.lineTo(-14, 4);
      ctx.closePath();
      ctx.fill();

      // Cyan Wing Stripes
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-20, -16);
      ctx.lineTo(0, -48);
      ctx.lineTo(20, -16);
      ctx.stroke();

      // Rider Torso & Jacket
      ctx.fillStyle = '#11162c';
      ctx.beginPath();
      ctx.ellipse(0, -44, 15, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      // Neon Jacket Spine Strip
      ctx.fillStyle = '#ff2aa5';
      ctx.fillRect(-2.5, -58, 5, 26);

      // Rider Helmet
      ctx.fillStyle = '#f2f7ff';
      ctx.beginPath();
      ctx.arc(0, -68, 12.5, 0, Math.PI * 2);
      ctx.fill();

      // Glowing Cyber Visor
      ctx.fillStyle = p.nitroActive ? '#ffd447' : '#00f0ff';
      ctx.beginPath();
      ctx.roundRect(-8, -72, 16, 6, 3);
      ctx.fill();

      ctx.restore();
    }

    function drawParticlesAndPopups(ctx, state, W, H) {
      for (const pt of state.particles) {
        const proj = projectRoad(pt.x, pt.z, state, W, H);
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, pt.size * Math.max(0.3, proj.p), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const pop of state.popups) {
        const proj = projectRoad(pop.x, pop.z, state, W, H);
        const alpha = Math.max(0, pop.life / pop.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 18px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = pop.color;
        ctx.shadowColor = pop.color;
        ctx.shadowBlur = 12;
        ctx.fillText(pop.text, proj.x, proj.y - 70 + pop.yOffset);
        ctx.restore();
      }
    }

    function drawSpeedLines(ctx, state, W, H) {
      const speed = state.player.speedKmh;
      if (speed < 185 && !state.player.nitroActive) return;

      const intensity = state.player.nitroActive
        ? 0.9
        : Math.min(0.65, (speed - 185) / 150);
      const count = state.player.nitroActive ? 28 : 16;
      const cx = W * 0.5;
      const cy = H * 0.42;

      ctx.save();
      ctx.strokeStyle = state.player.nitroActive
        ? 'rgba(0, 240, 255, 0.55)'
        : 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = state.player.nitroActive ? 2.2 : 1.4;
      ctx.globalAlpha = intensity;

      for (let i = 0; i < count; i++) {
        const angle = ((i / count) * Math.PI * 2) + Math.sin(state.elapsed * 9 + i) * 0.04;
        const innerR = 175 + ((i * 53 + state.elapsed * 700) % 140);
        const len = state.player.nitroActive ? 95 : 55;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR * 0.72);
        ctx.lineTo(cx + Math.cos(angle) * (innerR + len), cy + Math.sin(angle) * (innerR + len) * 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }

    function render(ctx, state) {
      const W = CONFIG.CANVAS_WIDTH;
      const H = CONFIG.CANVAS_HEIGHT;

      ctx.save();
      if (state.shakeAmount > 0.2) {
        const sx = (Math.random() - 0.5) * state.shakeAmount;
        const sy = (Math.random() - 0.5) * state.shakeAmount;
        ctx.translate(sx, sy);
      }

      drawSkyAndHorizon(ctx, state, W, H);
      drawHighway(ctx, state, W, H);
      drawScenery(ctx, state, W, H);

      // Sort traffic far-to-near so closer cars overlap farther cars cleanly
      const sortedTraffic = [...state.traffic].sort((a, b) => b.z - a.z);
      for (const car of sortedTraffic) {
        drawTrafficVehicle(ctx, car, state, W, H);
      }

      drawPlayerBike(ctx, state, W, H);
      drawParticlesAndPopups(ctx, state, W, H);
      drawSpeedLines(ctx, state, W, H);

      // Subtle CRT/arcade vignette + hit flash
      if (state.flashAlpha > 0.01) {
        ctx.fillStyle = state.flashColor;
        ctx.globalAlpha = state.flashAlpha;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    return { render };
  })();

  /* =========================================================
     6. UI & INPUT MODULE
     ========================================================= */
  const UIModule = (() => {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');

    const el = {
      mainLayout: document.querySelector('.main-layout'),
      inGameHud: document.getElementById('inGameHud'),
      touchControls: document.getElementById('touchControls'),
      hudRiderName: document.getElementById('hudRiderName'),
      hudPersonalBest: document.getElementById('hudPersonalBest'),
      trophyCountBadge: document.getElementById('trophyCountBadge'),
      hudScore: document.getElementById('hudScore'),
      hudCombo: document.getElementById('hudCombo'),
      hudDistance: document.getElementById('hudDistance'),
      hudNearMisses: document.getElementById('hudNearMisses'),
      hudSpeed: document.getElementById('hudSpeed'),
      hudNitroFill: document.getElementById('hudNitroFill'),
      trophyToast: document.getElementById('trophyToast'),
      toastIcon: document.getElementById('toastIcon'),
      toastTitle: document.getElementById('toastTitle'),
      nicknameScreen: document.getElementById('nicknameScreen'),
      nicknameForm: document.getElementById('nicknameForm'),
      nicknameInput: document.getElementById('nicknameInput'),
      nicknameError: document.getElementById('nicknameError'),
      startScreen: document.getElementById('startScreen'),
      startRiderName: document.getElementById('startRiderName'),
      startBestScore: document.getElementById('startBestScore'),
      startBestDist: document.getElementById('startBestDist'),
      startTrophyProgress: document.getElementById('startTrophyProgress'),
      pauseScreen: document.getElementById('pauseScreen'),
      gameOverScreen: document.getElementById('gameOverScreen'),
      newRecordBanner: document.getElementById('newRecordBanner'),
      goScore: document.getElementById('goScore'),
      goDistance: document.getElementById('goDistance'),
      goTopSpeed: document.getElementById('goTopSpeed'),
      goNearMisses: document.getElementById('goNearMisses'),
      goUnlockedWrap: document.getElementById('goUnlockedWrap'),
      goUnlockedList: document.getElementById('goUnlockedList'),
      trophiesScreen: document.getElementById('trophiesScreen'),
      trophyGrid: document.getElementById('trophyGrid'),
      leaderboardList: document.getElementById('leaderboardList'),
      miniTrophyStrip: document.getElementById('miniTrophyStrip'),
      topbarCloudPill: document.getElementById('topbarCloudPill'),
      cloudStatusPill: document.getElementById('cloudStatusPill'),
      cloudModeNote: document.getElementById('cloudModeNote'),
      leaderboardSubtitle: document.getElementById('leaderboardSubtitle'),
      hudUidValue: document.getElementById('hudUidValue'),
      muteBtn: document.getElementById('muteBtn'),
      muteIcon: document.getElementById('muteIcon'),
      muteLabel: document.getElementById('muteLabel')
    };

    const input = {
      left: false,
      right: false,
      up: false,
      down: false,
      nitro: false,
      pointerActive: false,
      pointerTargetX: null
    };

    let toastTimer = null;
    let returnScreenFromTrophies = 'start';

    function hideAllModals() {
      el.nicknameScreen.classList.add('hidden');
      el.startScreen.classList.add('hidden');
      el.pauseScreen.classList.add('hidden');
      el.gameOverScreen.classList.add('hidden');
      el.trophiesScreen.classList.add('hidden');
    }

    function setScreen(mode) {
      GameStateModule.state.mode = mode;
      hideAllModals();

      const isPlaying = mode === 'playing';
      el.inGameHud.classList.toggle('hidden', !isPlaying && mode !== 'paused');
      el.touchControls.classList.toggle('hidden', !isPlaying);

      if (mode === 'nickname') {
        el.nicknameScreen.classList.remove('hidden');
        el.nicknameInput.value = GameStateModule.state.riderName || '';
        setTimeout(() => el.nicknameInput.focus(), 40);
      } else if (mode === 'start') {
        refreshSummaryPanels();
        el.startScreen.classList.remove('hidden');
      } else if (mode === 'paused') {
        el.pauseScreen.classList.remove('hidden');
      } else if (mode === 'gameover') {
        el.gameOverScreen.classList.remove('hidden');
      } else if (mode === 'trophies') {
        renderTrophyGrid();
        el.trophiesScreen.classList.remove('hidden');
      }
    }

    function syncMuteButton() {
      const muted = AudioModule.isMuted();
      el.muteBtn.classList.toggle('muted', muted);
      el.muteBtn.setAttribute('aria-pressed', String(muted));
      el.muteIcon.textContent = muted ? '🔇' : '🔊';
      el.muteLabel.textContent = muted ? 'MUTED' : 'AUDIO ON';
    }

    function syncCloudStatus({ status, detail, uid }) {
      const isCloud = status === 'cloud';
      const label = isCloud ? 'CLOUD' : 'OFFLINE';
      const cls = isCloud ? 'status-pill status-cloud' : 'status-pill status-offline';

      el.topbarCloudPill.textContent = label;
      el.topbarCloudPill.className = cls;
      el.topbarCloudPill.title = detail || label;

      el.cloudStatusPill.textContent = label;
      el.cloudStatusPill.className = cls;

      el.cloudModeNote.textContent = isCloud ? 'Firestore Live' : 'Local Fallback';
      el.leaderboardSubtitle.textContent = isCloud
        ? 'Top 10 global riders on Cloud Firestore (real-time).'
        : 'Offline mode — showing local runs. Gameplay & local scores preserved.';

      if (uid) {
        el.hudUidValue.textContent = `${uid.slice(0, 10)}…`;
        el.hudUidValue.title = uid;
      } else {
        el.hudUidValue.textContent = 'OFFLINE';
        el.hudUidValue.title = detail || 'Not authenticated';
      }

      refreshSummaryPanels();
    }

    function refreshSummaryPanels() {
      const rider = GameStateModule.state.riderName || 'RIDER';
      const localPb = StorageModule.getRiderBest(rider);
      const isCloud = FirebaseService.getStatus() === 'cloud';
      const cloudBest = FirebaseService.getCloudBestScore();
      const displayBestScore = isCloud && cloudBest !== null ? cloudBest : localPb.score;
      const unlocked = StorageModule.getUnlockedTrophies();
      const unlockedCount = Object.keys(unlocked).length;

      el.hudRiderName.textContent = rider;
      el.hudPersonalBest.textContent = displayBestScore.toLocaleString();
      el.trophyCountBadge.textContent = `${unlockedCount}/${TROPHIES.length}`;

      el.startRiderName.textContent = rider;
      el.startBestScore.textContent = displayBestScore.toLocaleString();
      el.startBestDist.textContent = `${localPb.distanceKm.toFixed(2)} km`;
      el.startTrophyProgress.textContent = `${unlockedCount} / ${TROPHIES.length}`;

      renderLeaderboard();
      renderMiniTrophies(unlocked);
    }

    function formatCloudDate(ms) {
      if (!ms) return 'Live sync';
      try {
        return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      } catch (_err) {
        return 'Synced';
      }
    }

    function renderLeaderboard() {
      const isCloud = FirebaseService.getStatus() === 'cloud';
      el.leaderboardList.innerHTML = '';

      if (isCloud) {
        const cloudBoard = FirebaseService.getTopLeaderboard();
        const myUid = FirebaseService.getUid();

        if (cloudBoard.length === 0) {
          const empty = document.createElement('li');
          empty.className = 'lb-empty';
          empty.textContent = 'No global runs recorded yet. Hit IGNITE & RACE to claim #1!';
          el.leaderboardList.appendChild(empty);
          return;
        }

        cloudBoard.forEach((entry, idx) => {
          const li = document.createElement('li');
          li.className = 'lb-item';
          if (idx === 0) li.classList.add('top-1');
          const isMe = myUid && entry.uid === myUid;
          if (isMe) li.classList.add('current-rider');

          const rank = document.createElement('span');
          rank.className = 'lb-rank';
          rank.textContent = `#${idx + 1}`;

          const info = document.createElement('div');
          info.className = 'lb-rider';
          const nameEl = document.createElement('strong');
          nameEl.textContent = entry.playerName;
          if (isMe) {
            const you = document.createElement('span');
            you.className = 'you-tag';
            you.textContent = 'YOU';
            nameEl.appendChild(you);
          }

          const metaEl = document.createElement('span');
          metaEl.textContent = `${formatCloudDate(entry.updatedAtMs)} • ID ${entry.uid.slice(0, 6)}`;
          info.append(nameEl, metaEl);

          const score = document.createElement('span');
          score.className = 'lb-score';
          score.textContent = Number(entry.bestScore).toLocaleString();

          li.append(rank, info, score);
          el.leaderboardList.appendChild(li);
        });
        return;
      }

      // Offline fallback: local runs
      const board = StorageModule.getLeaderboard();
      const activeRider = GameStateModule.state.riderName;

      if (board.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'lb-empty';
        empty.textContent = 'Offline mode: no local runs yet. Hit IGNITE & RACE!';
        el.leaderboardList.appendChild(empty);
        return;
      }

      board.forEach((entry, idx) => {
        const li = document.createElement('li');
        li.className = 'lb-item';
        if (idx === 0) li.classList.add('top-1');
        if (entry.rider === activeRider) li.classList.add('current-rider');

        const rank = document.createElement('span');
        rank.className = 'lb-rank';
        rank.textContent = `#${idx + 1}`;

        const info = document.createElement('div');
        info.className = 'lb-rider';
        const nameEl = document.createElement('strong');
        nameEl.textContent = entry.rider;
        const metaEl = document.createElement('span');
        metaEl.textContent = `${Number(entry.distanceKm).toFixed(2)} km • ${entry.maxSpeedKmh} km/h • ${entry.nearMisses} NM`;
        info.append(nameEl, metaEl);

        const score = document.createElement('span');
        score.className = 'lb-score';
        score.textContent = Number(entry.score).toLocaleString();

        li.append(rank, info, score);
        el.leaderboardList.appendChild(li);
      });
    }

    function renderMiniTrophies(unlockedMap) {
      el.miniTrophyStrip.innerHTML = '';
      TROPHIES.slice(0, 4).forEach((t) => {
        const pill = document.createElement('span');
        const isUnlocked = Boolean(unlockedMap[t.id]);
        pill.className = `mini-trophy-pill${isUnlocked ? '' : ' locked'}`;
        pill.title = `${t.title}: ${t.desc}`;
        pill.textContent = `${t.icon} ${t.title}`;
        el.miniTrophyStrip.appendChild(pill);
      });
    }

    function renderTrophyGrid() {
      const unlocked = StorageModule.getUnlockedTrophies();
      el.trophyGrid.innerHTML = '';
      TROPHIES.forEach((t) => {
        const isUnlocked = Boolean(unlocked[t.id]);
        const card = document.createElement('div');
        card.className = `trophy-card${isUnlocked ? ' unlocked' : ''}`;

        const icon = document.createElement('div');
        icon.className = 'trophy-badge-icon';
        icon.textContent = isUnlocked ? t.icon : '🔒';

        const info = document.createElement('div');
        info.className = 'trophy-info';
        const title = document.createElement('strong');
        title.textContent = t.title;
        const desc = document.createElement('span');
        desc.textContent = t.desc;
        info.append(title, desc);

        card.append(icon, info);
        el.trophyGrid.appendChild(card);
      });
    }

    function showTrophyToast(trophy) {
      el.toastIcon.textContent = trophy.icon;
      el.toastTitle.textContent = trophy.title;
      el.trophyToast.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        el.trophyToast.classList.add('hidden');
      }, 2800);
      refreshSummaryPanels();
    }

    function updateLiveHud() {
      const { player, run } = GameStateModule.state;
      el.hudScore.textContent = Math.round(run.score).toLocaleString();
      el.hudCombo.textContent = run.combo > 1
        ? `x${run.combo.toFixed(1)} COMBO!`
        : player.nitroActive ? 'NITRO SURGE!' : 'CRUISING';
      el.hudDistance.innerHTML = `${run.distanceKm.toFixed(2)} <small>km</small>`;
      el.hudNearMisses.textContent = `NEAR MISS: ${run.nearMisses}`;
      el.hudSpeed.innerHTML = `${Math.round(player.speedKmh)} <small>km/h</small>`;
      el.hudNitroFill.style.width = `${Math.max(0, Math.min(100, player.nitro))}%`;
    }

    function startRace() {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      AudioModule.unlock();
      AudioModule.playClick();
      resetInputs();
      GameStateModule.resetRun();
      AudioModule.startEngine();
      setScreen('playing');
    }

    function pauseRace() {
      if (GameStateModule.state.mode !== 'playing') return;
      AudioModule.stopEngine();
      resetInputs();
      setScreen('paused');
    }

    function resumeRace() {
      if (GameStateModule.state.mode !== 'paused') return;
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      AudioModule.unlock();
      AudioModule.startEngine();
      setScreen('playing');
    }

    function resetInputs() {
      input.left = false;
      input.right = false;
      input.up = false;
      input.down = false;
      input.nitro = false;
      input.pointerActive = false;
      input.pointerTargetX = null;
    }

    function handleGameOver(summary) {
      const riderName = GameStateModule.state.riderName;
      const localResult = StorageModule.saveRunResult(riderName, summary);
      const isCloud = FirebaseService.getStatus() === 'cloud';

      el.goScore.textContent = summary.score.toLocaleString();
      el.goDistance.textContent = `${summary.distanceKm.toFixed(2)} km`;
      el.goTopSpeed.textContent = `${Math.round(summary.maxSpeedKmh)} km/h`;
      el.goNearMisses.textContent = String(summary.nearMisses);

      // In cloud mode, wait for transactional Personal Best check before showing NEW PERSONAL BEST
      el.newRecordBanner.classList.toggle(
        'hidden',
        isCloud || !localResult.isNewPersonalBest || summary.score === 0
      );

      el.goUnlockedList.innerHTML = '';
      if (summary.newlyUnlockedTrophies.length > 0) {
        el.goUnlockedWrap.classList.remove('hidden');
        summary.newlyUnlockedTrophies.forEach((t) => {
          const pill = document.createElement('span');
          pill.className = 'unlocked-pill';
          pill.textContent = `${t.icon} ${t.title}`;
          el.goUnlockedList.appendChild(pill);
        });
      } else {
        el.goUnlockedWrap.classList.add('hidden');
      }

      refreshSummaryPanels();
      setScreen('gameover');

      if (summary.score > 0 && isCloud) {
        FirebaseService.submitBestScore(riderName, summary.score).then((cloudRes) => {
          if (cloudRes && cloudRes.isNewBest) {
            el.newRecordBanner.classList.remove('hidden');
          }
          refreshSummaryPanels();
        });
      }
    }

    function bindHoldButton(btn, key) {
      const activate = (e) => {
        e.preventDefault();
        e.stopPropagation();
        AudioModule.unlock();
        input[key] = true;
        btn.classList.add('active');
      };
      const release = (e) => {
        e.preventDefault();
        e.stopPropagation();
        input[key] = false;
        btn.classList.remove('active');
      };
      btn.addEventListener('pointerdown', activate);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    }

    function mapCanvasPointerToRoadX(clientX) {
      const rect = canvas.getBoundingClientRect();
      const rel = (clientX - rect.left) / Math.max(1, rect.width); // 0..1
      return Math.max(-CONFIG.ROAD_BOUND, Math.min(CONFIG.ROAD_BOUND, (rel - 0.5) * 2.2));
    }

    function bindEvents() {
      // Nickname form
      el.nicknameForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = el.nicknameInput.value.trim();
        if (val.length < 2) {
          el.nicknameError.textContent = 'Enter at least 2 characters.';
          return;
        }
        el.nicknameError.textContent = '';
        GameStateModule.state.riderName = StorageModule.setRiderName(val);
        AudioModule.unlock();
        AudioModule.playClick();
        setScreen('start');
      });

      document.querySelectorAll('.preset-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          el.nicknameInput.value = chip.dataset.callsign || 'BLAZE';
          el.nicknameError.textContent = '';
          el.nicknameInput.focus();
        });
      });

      document.getElementById('changeRiderBtn').addEventListener('click', () => {
        AudioModule.stopEngine();
        setScreen('nickname');
      });
      document.getElementById('startChangeRiderBtn').addEventListener('click', () => {
        setScreen('nickname');
      });

      document.getElementById('startRaceBtn').addEventListener('click', startRace);
      document.getElementById('restartBtn').addEventListener('click', startRace);
      document.getElementById('pauseRestartBtn').addEventListener('click', startRace);
      document.getElementById('pauseBtn').addEventListener('click', pauseRace);
      document.getElementById('resumeBtn').addEventListener('click', resumeRace);

      document.getElementById('quitToMenuBtn').addEventListener('click', () => {
        AudioModule.stopEngine();
        setScreen('start');
      });
      document.getElementById('goMenuBtn').addEventListener('click', () => {
        setScreen('start');
      });

      const openTrophies = () => {
        const currentMode = GameStateModule.state.mode;
        if (currentMode === 'playing') {
          pauseRace();
          returnScreenFromTrophies = 'paused';
        } else if (currentMode === 'paused' || currentMode === 'gameover' || currentMode === 'nickname') {
          returnScreenFromTrophies = currentMode;
        } else {
          returnScreenFromTrophies = 'start';
        }
        AudioModule.playClick();
        setScreen('trophies');
      };
      document.getElementById('trophiesBtn').addEventListener('click', openTrophies);
      document.getElementById('openTrophiesFromSide').addEventListener('click', openTrophies);
      document.getElementById('closeTrophiesBtn').addEventListener('click', () => {
        AudioModule.playClick();
        setScreen(returnScreenFromTrophies);
      });

      document.getElementById('leaderboardToggleBtn').addEventListener('click', () => {
        el.mainLayout.classList.toggle('board-collapsed');
        AudioModule.playClick();
      });

      el.muteBtn.addEventListener('click', () => {
        AudioModule.unlock();
        AudioModule.setMuted(!AudioModule.isMuted());
        syncMuteButton();
      });

      document.getElementById('clearLocalBtn').addEventListener('click', () => {
        StorageModule.resetAllLocalData();
        refreshSummaryPanels();
        AudioModule.playClick();
      });

      // On-screen mouse / touch controls
      bindHoldButton(document.getElementById('ctrlLeft'), 'left');
      bindHoldButton(document.getElementById('ctrlRight'), 'right');
      bindHoldButton(document.getElementById('ctrlGas'), 'up');
      bindHoldButton(document.getElementById('ctrlBrake'), 'down');
      bindHoldButton(document.getElementById('ctrlNitro'), 'nitro');

      // Direct canvas mouse/touch steering
      canvas.addEventListener('pointerdown', (e) => {
        if (GameStateModule.state.mode !== 'playing') return;
        AudioModule.unlock();
        input.pointerActive = true;
        input.pointerTargetX = mapCanvasPointerToRoadX(e.clientX);
      });
      window.addEventListener('pointermove', (e) => {
        if (!input.pointerActive || GameStateModule.state.mode !== 'playing') return;
        input.pointerTargetX = mapCanvasPointerToRoadX(e.clientX);
      });
      const stopPointerSteer = () => {
        input.pointerActive = false;
        input.pointerTargetX = null;
      };
      window.addEventListener('pointerup', stopPointerSteer);
      window.addEventListener('pointercancel', stopPointerSteer);

      // Keyboard controls
      window.addEventListener('keydown', (e) => {
        const mode = GameStateModule.state.mode;
        const code = e.code;

        // Avoid hijacking typing in nickname input
        if (mode === 'nickname' && document.activeElement === el.nicknameInput) {
          return;
        }

        if (code === 'KeyM') {
          AudioModule.unlock();
          AudioModule.setMuted(!AudioModule.isMuted());
          syncMuteButton();
          return;
        }

        if (code === 'KeyP' || code === 'Escape') {
          if (mode === 'playing') pauseRace();
          else if (mode === 'paused') resumeRace();
          return;
        }

        if (mode === 'gameover' && (code === 'KeyR' || code === 'Enter')) {
          e.preventDefault();
          startRace();
          return;
        }

        if (mode === 'start' && code === 'Enter') {
          e.preventDefault();
          startRace();
          return;
        }

        if (mode !== 'playing') return;

        if (code === 'ArrowLeft' || code === 'KeyA') {
          e.preventDefault();
          input.left = true;
        } else if (code === 'ArrowRight' || code === 'KeyD') {
          e.preventDefault();
          input.right = true;
        } else if (code === 'ArrowUp' || code === 'KeyW') {
          e.preventDefault();
          input.up = true;
        } else if (code === 'ArrowDown' || code === 'KeyS') {
          e.preventDefault();
          input.down = true;
        } else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          e.preventDefault();
          input.nitro = true;
        }
      });

      window.addEventListener('keyup', (e) => {
        const code = e.code;
        if (code === 'ArrowLeft' || code === 'KeyA') input.left = false;
        else if (code === 'ArrowRight' || code === 'KeyD') input.right = false;
        else if (code === 'ArrowUp' || code === 'KeyW') input.up = false;
        else if (code === 'ArrowDown' || code === 'KeyS') input.down = false;
        else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') input.nitro = false;
      });
    }

    function init() {
      GameStateModule.setCallbacks({
        onTrophyUnlocked: showTrophyToast,
        onGameOver: handleGameOver
      });

      GameStateModule.initScenery();
      bindEvents();
      syncMuteButton();

      FirebaseService.init({
        onStatusChange: syncCloudStatus,
        onLeaderboardChange: () => {
          renderLeaderboard();
        },
        onPersonalBestChange: () => {
          refreshSummaryPanels();
        }
      });

      const savedRider = StorageModule.getRiderName();
      if (savedRider) {
        GameStateModule.state.riderName = savedRider;
        refreshSummaryPanels();
        setScreen('start');
      } else {
        refreshSummaryPanels();
        setScreen('nickname');
      }

      let lastTime = performance.now();
      function frame(now) {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const mode = GameStateModule.state.mode;
        if (mode === 'playing') {
          GameStateModule.updatePlaying(dt, input);
          updateLiveHud();
        } else if (mode === 'gameover') {
          GameStateModule.updateGameOverEffects(dt);
        } else if (mode !== 'paused') {
          GameStateModule.updateIdle(dt);
        }

        RendererModule.render(ctx, GameStateModule.state);
        requestAnimationFrame(frame);
      }

      requestAnimationFrame(frame);
    }

    return { init };
  })();

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', UIModule.init);
  } else {
    UIModule.init();
  }
})();
