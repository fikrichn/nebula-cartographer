// Game state for Nebula Cartographer: one fresh expedition, its cargo,
// its charted worlds and anomalies, its log, and its score.

import {
  BASE_FUEL_CAPACITY,
  BASE_HULL,
  HALCYON_BASE,
  LOG_CAPACITY,
  WORLDS,
  buildAnomalies,
  buildAsteroids,
} from './data.js';

/** A brand-new expedition: the skiff sits at Halcyon Base, tanks full. */
export function createGameState() {
  return {
    // Sol clock: one Sol is one minute of expedition time.
    sol: 1,
    elapsedSeconds: 0,
    // The skiff.
    ship: {
      x: HALCYON_BASE.x + 130,
      y: HALCYON_BASE.y,
      vx: 0,
      vy: 0,
      angle: 0,
      thrusting: false,
    },
    fuel: BASE_FUEL_CAPACITY,
    maxFuel: BASE_FUEL_CAPACITY,
    hull: BASE_HULL,
    maxHull: BASE_HULL,
    invulnerableSeconds: 0,
    // Cargo.
    minerals: 0,
    artifacts: 0,
    data: 0,
    // Upgrades owned, by id.
    upgrades: new Set(),
    // Charted state.
    surveyedWorlds: new Set(),
    chartedAnomalies: new Set(),
    completedMissions: new Set(),
    iceWorldsSurveyed: new Set(),
    // The discovery log, newest first.
    log: [],
    logCount: 0,
    // Navigation.
    navTarget: null, // { kind: 'world' | 'anomaly' | 'base', id, x, y, name }
    // Survey in progress, or null.
    survey: null, // { kind, id, name, progress, seconds, totalSeconds }
    // Docking.
    docked: false,
    dockLatch: false,
    // End states.
    phase: 'title', // title | flying | summary | wrecked
    endedReason: '',
    // One-shot event flags, so each event log fires once.
    eventsFired: new Set(),
    // Stranding guard: only one rescue per fuel-out.
    stranded: false,
  };
}

/** How many worlds are charted. */
export function surveyedWorldCount(state) {
  return state.surveyedWorlds.size;
}

/** How many anomalies are charted. */
export function chartedAnomalyCount(state) {
  return state.chartedAnomalies.size;
}

/**
 * Add one entry to the discovery log (newest first). The log holds at most
 * 60 entries; the count shown in the HUD is the number of entries ever
 * written, capped at the capacity.
 */
export function addLogEntry(state, text, kind) {
  const entry = {
    sol: state.sol,
    text,
    kind: kind || 'discovery',
  };
  state.log.unshift(entry);
  if (state.log.length > LOG_CAPACITY) state.log.length = LOG_CAPACITY;
  state.logCount = Math.min(state.logCount + 1, LOG_CAPACITY);
  return entry;
}

/**
 * Fire a one-shot expedition event: write its log line once and remember it.
 * Returns true when the event fired now.
 */
export function fireEventOnce(state, eventId, text) {
  if (state.eventsFired.has(eventId)) return false;
  state.eventsFired.add(eventId);
  addLogEntry(state, text, 'event');
  return true;
}

/**
 * Final score: minerals x2 + artifacts x10 + data x5 + worlds x25 +
 * anomalies x5 + log entries x3 + missions x50.
 */
export function computeScore(state) {
  return (
    state.minerals * 2 +
    state.artifacts * 10 +
    state.data * 5 +
    state.surveyedWorlds.size * 25 +
    state.chartedAnomalies.size * 5 +
    state.logCount * 3 +
    state.completedMissions.size * 50
  );
}

/** The full score breakdown for the expedition summary screen. */
export function scoreBreakdown(state) {
  return [
    { label: 'Minerals', amount: state.minerals, per: 2, total: state.minerals * 2 },
    { label: 'Artifacts', amount: state.artifacts, per: 10, total: state.artifacts * 10 },
    { label: 'Data cores', amount: state.data, per: 5, total: state.data * 5 },
    { label: 'Worlds charted', amount: state.surveyedWorlds.size, per: 25, total: state.surveyedWorlds.size * 25 },
    { label: 'Anomalies charted', amount: state.chartedAnomalies.size, per: 5, total: state.chartedAnomalies.size * 5 },
    { label: 'Log entries', amount: state.logCount, per: 3, total: state.logCount * 3 },
    { label: 'Missions complete', amount: state.completedMissions.size, per: 50, total: state.completedMissions.size * 50 },
  ];
}

/** Build the fixed world content (anomalies + asteroids) for one session. */
export function buildWorldContent() {
  return {
    worlds: WORLDS,
    anomalies: buildAnomalies(),
    asteroids: buildAsteroids(),
  };
}
