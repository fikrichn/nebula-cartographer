// All content data for Nebula Cartographer: the map, the 12 worlds, the 8 ship
// systems, the 6 missions, the discovery log texts, and the seeded generators
// for the 40 anomalies and the drifting asteroids. No game logic lives here.

import { mulberry32, randomInRange } from './rng.js';

export const MAP_WIDTH = 4200;
export const MAP_HEIGHT = 3000;
export const WORLD_SEED = 20261204;

export const THRUST_FUEL_PER_SECOND = 0.9;
export const SURVEY_FUEL_COST = 2;
export const JUMP_BASE_COST = 6;
export const JUMP_COST_DIVISOR = 55;
export const LOW_FUEL_THRESHOLD = 20;
export const RESCUE_REFUEL = 40;
export const BASE_FUEL_CAPACITY = 100;
export const BASE_HULL = 100;
export const BASE_SCAN_RANGE = 90;
export const BASE_SURVEY_SECONDS = 2.5;
export const MAX_SHIP_SPEED = 320;
export const JUMP_ARRIVAL_DISTANCE = 130;
export const DOCK_RADIUS = 90;
export const DOCK_LATCH_RADIUS = 160;
export const LOG_CAPACITY = 60;

// Halcyon Base: home. Docking here refuels the skiff for free and opens the
// upgrade bay. It is not counted among the 12 chartable worlds.
export const HALCYON_BASE = {
  id: 'base',
  name: 'Halcyon Base',
  kind: 'Home station',
  x: 320,
  y: 1500,
  radius: 60,
  color: '#ffd166',
};

// The 12 chartable worlds. Yields are what one survey banks:
// fuel goes straight into the tank, minerals / artifacts / data into the hold.
export const WORLDS = [
  {
    id: 'glaciem', name: 'Glaciem', kind: 'Ice Moon', x: 900, y: 700, radius: 46,
    color: '#aee9ff', yield: { fuel: 25, minerals: 6, artifacts: 0, data: 4 },
    log: 'Glaciem: a moon of glacier ice, cracked in long blue lanes. The drill cores read pure water ice — fuel for the long way home.',
  },
  {
    id: 'pyrrhos', name: 'Pyrrhos', kind: 'Lava World', x: 1500, y: 2100, radius: 58,
    color: '#ff7a3c', yield: { fuel: 0, minerals: 18, artifacts: 0, data: 3 },
    log: 'Pyrrhos: basalt rivers run glowing between black ridges. The heat shimmer bends the survey beam, but the ore readings are the richest yet.',
  },
  {
    id: 'hollow-choir', name: 'The Hollow Choir', kind: 'Dead Station', x: 2100, y: 600, radius: 40,
    color: '#b8c4cc', yield: { fuel: 0, minerals: 8, artifacts: 1, data: 12 },
    log: 'The Hollow Choir: a station gone silent, its halls open to the stars. A sealed archive yields one relic and twelve data cores no one came back for.',
  },
  {
    id: 'vesper-ruins', name: 'Vesper Ruins', kind: 'Ancient Ruins', x: 2600, y: 1800, radius: 52,
    color: '#e8c87a', yield: { fuel: 0, minerals: 10, artifacts: 1, data: 8 },
    log: 'Vesper Ruins: step-pyramids rise out of the dust, older than any chart. A carved tablet and a small relic come aboard.',
  },
  {
    id: 'thalassa', name: 'Thalassa Deep', kind: 'Ocean World', x: 3200, y: 900, radius: 64,
    color: '#2e7fd9', yield: { fuel: 10, minerals: 8, artifacts: 0, data: 10 },
    log: 'Thalassa Deep: one ocean, no land, something vast moving far below. The sonar sketch alone is worth ten data cores.',
  },
  {
    id: 'cinderfield', name: 'Cinderfield', kind: 'Ash Plains', x: 1100, y: 2600, radius: 50,
    color: '#8a7f78', yield: { fuel: 0, minerals: 16, artifacts: 0, data: 2 },
    log: 'Cinderfield: impact glass and old metal under grey ash. The magnetometer sings over buried wreckage — sixteen mineral loads.',
  },
  {
    id: 'lumen-reef', name: 'Lumen Reef', kind: 'Crystal Reef', x: 3600, y: 2000, radius: 44,
    color: '#7ef0d4', yield: { fuel: 0, minerals: 6, artifacts: 1, data: 10 },
    log: 'Lumen Reef: crystal spires hum a low chord when the scanner passes. One shard breaks loose — a singing relic — and the harmonics fill ten data cores.',
  },
  {
    id: 'nadir-gate', name: 'Nadir Gate', kind: 'Derelict Gate', x: 3900, y: 1400, radius: 42,
    color: '#f2c14e', yield: { fuel: 0, minerals: 4, artifacts: 1, data: 14 },
    log: 'Nadir Gate: a ring-gate dialled to nowhere, its dials still warm. Fourteen data cores of transit records, and one gate key that fits nothing here.',
  },
  {
    id: 'frostbite', name: 'Frostbite Shelf', kind: 'Ice Shelf', x: 700, y: 1800, radius: 48,
    color: '#d6f2ff', yield: { fuel: 25, minerals: 4, artifacts: 0, data: 5 },
    log: 'Frostbite Shelf: nitrogen ice at minus two hundred and ten degrees. The tanks drink deep — twenty-five fuel — and the shelf groans as we leave.',
  },
  {
    id: 'sable-dunes', name: 'Sable Dunes', kind: 'Dust World', x: 2400, y: 2500, radius: 56,
    color: '#d9a066', yield: { fuel: 0, minerals: 14, artifacts: 0, data: 4 },
    log: 'Sable Dunes: dunes that migrate a metre a day, burying everything twice. Under the sand, a mineral seam fourteen loads deep.',
  },
  {
    id: 'orpheus-vault', name: 'Orpheus Vault', kind: 'Vault World', x: 3400, y: 300, radius: 46,
    color: '#b78cff', yield: { fuel: 0, minerals: 6, artifacts: 2, data: 9 },
    log: 'Orpheus Vault: a vault sealed from the inside, which raises questions nobody wants to ask. Two relics and nine data cores come out with us.',
  },
  {
    id: 'kestrels-rest', name: "Kestrel's Rest", kind: 'Comet Nursery', x: 1800, y: 1200, radius: 40,
    color: '#e8fff4', yield: { fuel: 20, minerals: 4, artifacts: 0, data: 8 },
    log: "Kestrel's Rest: young comets crowd the dark like fireflies. We skim twenty fuel off their tails and chart eight fresh orbits.",
  },
];

// Worlds that count as ice worlds for the Ice Harvest mission.
export const ICE_WORLD_IDS = ['glaciem', 'frostbite', 'kestrels-rest'];

// The 8 ship systems, bought at Halcyon Base with minerals and data.
// Every effect is real and changes how the skiff flies.
export const UPGRADES = [
  {
    id: 'tanks', name: 'Extended Tanks', cost: { minerals: 30, data: 0 },
    blurb: 'Max fuel 100 → 140. Room for one more jump into the dark.',
  },
  {
    id: 'scoop', name: 'Fuel Scoop', cost: { minerals: 25, data: 5 },
    blurb: 'Thrust fuel burn −40%. The drive sips instead of gulping.',
  },
  {
    id: 'drive', name: 'Efficient Drive', cost: { minerals: 20, data: 10 },
    blurb: 'Jump fuel cost −30%. Distant worlds stop feeling distant.',
  },
  {
    id: 'scanner', name: 'Deep Scanner', cost: { minerals: 15, data: 8 },
    blurb: 'Scan range 90 → 150. Survey from a safer distance.',
  },
  {
    id: 'racks', name: 'Cargo Racks', cost: { minerals: 25, data: 0 },
    blurb: 'Mineral yield ×1.5. Every rock pays better.',
  },
  {
    id: 'hull', name: 'Reinforced Hull', cost: { minerals: 30, data: 5 },
    blurb: 'Max hull 100 → 150, collision damage halved. Bumps stop hurting.',
  },
  {
    id: 'array', name: 'Survey Array', cost: { minerals: 20, data: 12 },
    blurb: 'Survey time 2.5s → 1.2s. In, logged, gone.',
  },
  {
    id: 'nav', name: 'Nav Computer', cost: { minerals: 10, data: 15 },
    blurb: 'Reveals anomaly names on the chart and points the HUD at the nearest uncharted one.',
  },
];

// The 6 missions, tracked live. Rewards are banked the moment one completes.
export const MISSIONS = [
  {
    id: 'first-light', name: 'First Light', reward: { minerals: 10, data: 0 },
    blurb: 'Survey any world.',
  },
  {
    id: 'ice-harvest', name: 'Ice Harvest', reward: { minerals: 15, data: 5 },
    blurb: 'Survey all 3 ice worlds: Glaciem, Frostbite Shelf, Kestrel\u2019s Rest.',
  },
  {
    id: 'relic-hunter', name: 'Relic Hunter', reward: { minerals: 0, data: 10 },
    blurb: 'Recover 2 artifacts.',
  },
  {
    id: 'cartographer', name: 'Cartographer', reward: { minerals: 0, data: 15 },
    blurb: 'Chart 10 anomalies.',
  },
  {
    id: 'homeward', name: 'Homeward Bound', reward: { minerals: 20, data: 0 },
    blurb: 'Dock at Halcyon Base carrying 40+ minerals.',
  },
  {
    id: 'full-chart', name: 'Full Chart', reward: { minerals: 0, data: 25 },
    blurb: 'Chart all 12 worlds.',
  },
];

// The 8 expedition-event log entries. Each fires once per expedition.
export const EVENT_LOG_TEXTS = {
  firstJump: 'First jump: the drive folds the Veil and lets go. We are officially beyond the charts now.',
  firstSurvey: 'First survey complete. The log is open, the nebula is talking, and we are listening.',
  firstArtifact: 'First artifact aboard. It is older than the base, older than the charts, and it hums when nobody is looking.',
  lowFuel: 'LOW FUEL warning. The tank is under twenty. Every jump from here is a bet.',
  stranded: 'STRANDED: the tank hit zero. A rescue drone towed the skiff home and took half the minerals as its fee.',
  missionComplete: 'Mission complete. The reward is banked and the crew is grinning.',
  allWorlds: 'All 12 worlds charted. The Veil Nebula finally has a complete map — drawn by us.',
  expeditionClosed: 'Expedition closed at Halcyon Base. The charts go to the archive; the stories go to the crew.',
};

// Anomaly kinds: five kinds, each with its own log line and yield shape.
export const ANOMALY_KINDS = ['signal', 'derelict', 'energy', 'organic', 'temporal'];

export const ANOMALY_KIND_TEXT = {
  signal: 'A repeating signal with no sender. The pattern is almost a language.',
  derelict: 'A drifting wreck, cold and dark, its log core still warm.',
  energy: 'An energy bloom that bends the scanner needle and lights the hull.',
  organic: 'Something alive out here — slow, vast, and curious about the skiff.',
  temporal: 'A pocket where the clocks disagree. The log timestamps will need sorting.',
};

const ANOMALY_FIRST_WORDS = [
  'Hollow', 'Blind', 'Silent', 'Pale', 'Burning', 'Frozen', 'Drifting', 'Ancient',
  'Lost', 'Veiled', 'Iron', 'Glass', 'Whispering', 'Crimson', 'Amber', 'Starless',
  'Wandering', 'Sleeping', 'Broken', 'Gentle',
];

const ANOMALY_SECOND_WORDS = [
  'Heart', 'Seed', 'Choir', 'Lantern', 'Mirror', 'Tide', 'Crown', 'Song', 'Ember',
  'Veil', 'Anchor', 'Bloom', 'Signal', 'Door', 'Garden', 'Eye', 'Thread', 'Bell',
  'Shore', 'Key',
];

export const ANOMALY_COUNT = 40;
export const ASTEROID_ATTEMPTS = 26;
export const ASTEROID_KEEP_CLEAR = 220;

function distanceBetween(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Build the 40 anomalies deterministically from the world seed.
 * Names pair a first word with a second word on a stride that can never
 * repeat, kinds cycle through the five kinds, and positions keep clear of
 * the base, the worlds and each other.
 */
export function buildAnomalies() {
  const rand = mulberry32(WORLD_SEED);
  const anomalies = [];
  for (let i = 0; i < ANOMALY_COUNT; i++) {
    const first = ANOMALY_FIRST_WORDS[i % ANOMALY_FIRST_WORDS.length];
    const second = ANOMALY_SECOND_WORDS[(i * 7 + Math.floor(i / ANOMALY_FIRST_WORDS.length) * 3) % ANOMALY_SECOND_WORDS.length];
    const kind = ANOMALY_KINDS[i % ANOMALY_KINDS.length];
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 60; attempt++) {
      x = randomInRange(rand, 200, MAP_WIDTH - 200);
      y = randomInRange(rand, 200, MAP_HEIGHT - 200);
      const clearOfBase = distanceBetween(x, y, HALCYON_BASE.x, HALCYON_BASE.y) > ASTEROID_KEEP_CLEAR;
      const clearOfWorlds = WORLDS.every((w) => distanceBetween(x, y, w.x, w.y) > ASTEROID_KEEP_CLEAR);
      const clearOfOthers = anomalies.every((a) => distanceBetween(x, y, a.x, a.y) > 150);
      if (clearOfBase && clearOfWorlds && clearOfOthers) break;
    }
    const dataYield = 3 + Math.floor(rand() * 6);
    const mineralYield = rand() < 0.35 ? 2 + Math.floor(rand() * 5) : 0;
    anomalies.push({
      id: `anomaly-${i + 1}`,
      name: `${first} ${second}`,
      kind,
      x: Math.round(x),
      y: Math.round(y),
      yield: { fuel: 0, minerals: mineralYield, artifacts: 0, data: dataYield },
      log: `${first} ${second}: ${ANOMALY_KIND_TEXT[kind]}`,
    });
  }
  return anomalies;
}

/**
 * Build the drifting asteroids. 26 are attempted; the keep-clear zone
 * around the base and the worlds filters some out, so 21 actually land.
 */
export function buildAsteroids() {
  const rand = mulberry32(WORLD_SEED + 77);
  const asteroids = [];
  for (let i = 0; i < ASTEROID_ATTEMPTS; i++) {
    const x = randomInRange(rand, 150, MAP_WIDTH - 150);
    const y = randomInRange(rand, 150, MAP_HEIGHT - 150);
    const clearOfBase = distanceBetween(x, y, HALCYON_BASE.x, HALCYON_BASE.y) > ASTEROID_KEEP_CLEAR;
    const clearOfWorlds = WORLDS.every((w) => distanceBetween(x, y, w.x, w.y) > ASTEROID_KEEP_CLEAR);
    if (!clearOfBase || !clearOfWorlds) continue;
    asteroids.push({
      id: `rock-${asteroids.length + 1}`,
      x: Math.round(x),
      y: Math.round(y),
      radius: 10 + Math.floor(rand() * 9),
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 0.4,
      vx: (rand() - 0.5) * 14,
      vy: (rand() - 0.5) * 14,
    });
  }
  return asteroids;
}

/** Score ranks, best first, with the score a rank needs. */
export const RANKS = [
  { minScore: 1000, name: 'Legend of the Nebula' },
  { minScore: 600, name: 'Master of the Veil' },
  { minScore: 300, name: 'Journeyman Chartmaker' },
  { minScore: 0, name: 'Rookie Cartographer' },
];

/** Rank name for a final score. */
export function rankForScore(score) {
  for (const rank of RANKS) {
    if (score >= rank.minScore) return rank.name;
  }
  return RANKS[RANKS.length - 1].name;
}
