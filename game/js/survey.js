// Survey, missions, upgrades, rescue and ending for Nebula Cartographer:
// everything that turns flying around into a finished expedition.

import {
  EVENT_LOG_TEXTS,
  ICE_WORLD_IDS,
  MISSIONS,
  RESCUE_REFUEL,
  UPGRADES,
  WORLDS,
} from './data.js';
import { addLogEntry, fireEventOnce } from './state.js';
import { paySurveyFuel, scanRange, surveyDurationSeconds } from './physics.js';

/** Apply a yield to the hold: fuel tops the tank, the rest is cargo. */
export function applyYield(state, yield_) {
  const mineralGain = Math.round((yield_.minerals || 0) * (state.upgrades.has('racks') ? 1.5 : 1));
  state.minerals += mineralGain;
  state.artifacts += yield_.artifacts || 0;
  state.data += yield_.data || 0;
  if (yield_.fuel) {
    state.fuel = Math.min(state.maxFuel, state.fuel + yield_.fuel);
  }
  return mineralGain;
}

/** Find a world by id, or undefined. */
export function findWorld(worldId) {
  return WORLDS.find((w) => w.id === worldId);
}

/**
 * Start a survey of the current nav target (a world or an anomaly).
 * Needs the target inside scan range and 2 fuel to pay for the scan.
 * Returns true when the survey started.
 */
export function startSurvey(state, content) {
  const target = state.navTarget;
  if (!target || state.phase !== 'flying' || state.docked || state.survey) return false;
  if (target.kind === 'base') return false;
  const distance = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
  if (distance > scanRange(state)) return false;
  if (state.fuel < 2) return false;
  if (target.kind === 'world' && state.surveyedWorlds.has(target.id)) return false;
  if (target.kind === 'anomaly' && state.chartedAnomalies.has(target.id)) return false;
  paySurveyFuel(state);
  state.survey = {
    kind: target.kind,
    id: target.id,
    name: target.name,
    progress: 0,
    seconds: 0,
    totalSeconds: surveyDurationSeconds(state),
  };
  return true;
}

/**
 * Advance a survey one frame. Leaving scan range interrupts it.
 * Returns 'complete' when it finished, 'interrupted' when it broke off,
 * or '' while it is still running.
 */
export function updateSurvey(state, content, dt) {
  const survey = state.survey;
  if (!survey) return '';
  const target = state.navTarget;
  const distance = target ? Math.hypot(target.x - state.ship.x, target.y - state.ship.y) : Infinity;
  if (!target || target.id !== survey.id || distance > scanRange(state)) {
    state.survey = null;
    return 'interrupted';
  }
  survey.seconds += dt;
  survey.progress = Math.min(1, survey.seconds / survey.totalSeconds);
  if (survey.progress < 1) return '';
  state.survey = null;
  completeSurvey(state, content, survey);
  return 'complete';
}

/** Bank a finished survey: yields, log entry, events and missions. */
export function completeSurvey(state, content, survey) {
  if (survey.kind === 'world') {
    const world = findWorld(survey.id);
    if (!world || state.surveyedWorlds.has(world.id)) return;
    state.surveyedWorlds.add(world.id);
    if (ICE_WORLD_IDS.includes(world.id)) state.iceWorldsSurveyed.add(world.id);
    applyYield(state, world.yield);
    addLogEntry(state, world.log, 'world');
    if (world.yield.artifacts > 0) {
      fireEventOnce(state, 'firstArtifact', EVENT_LOG_TEXTS.firstArtifact);
    }
    fireEventOnce(state, 'firstSurvey', EVENT_LOG_TEXTS.firstSurvey);
    if (state.surveyedWorlds.size === WORLDS.length) {
      fireEventOnce(state, 'allWorlds', EVENT_LOG_TEXTS.allWorlds);
    }
  } else {
    const anomaly = content.anomalies.find((a) => a.id === survey.id);
    if (!anomaly || state.chartedAnomalies.has(anomaly.id)) return;
    state.chartedAnomalies.add(anomaly.id);
    applyYield(state, anomaly.yield);
    addLogEntry(state, anomaly.log, 'anomaly');
    fireEventOnce(state, 'firstSurvey', EVENT_LOG_TEXTS.firstSurvey);
  }
  checkMissions(state);
}

/** Mission conditions, checked after every survey and every docking. */
export function checkMissions(state) {
  const complete = (missionId) => {
    if (state.completedMissions.has(missionId)) return;
    const mission = MISSIONS.find((m) => m.id === missionId);
    if (!mission) return;
    state.completedMissions.add(missionId);
    state.minerals += mission.reward.minerals;
    state.data += mission.reward.data;
    addLogEntry(
      state,
      `Mission complete: ${mission.name} (+${mission.reward.minerals} minerals, +${mission.reward.data} data).`,
      'mission',
    );
    fireEventOnce(state, 'missionComplete', EVENT_LOG_TEXTS.missionComplete);
  };

  if (state.surveyedWorlds.size >= 1) complete('first-light');
  if (state.iceWorldsSurveyed.size >= 3) complete('ice-harvest');
  if (state.artifacts >= 2) complete('relic-hunter');
  if (state.chartedAnomalies.size >= 10) complete('cartographer');
  if (state.surveyedWorlds.size >= WORLDS.length) complete('full-chart');
  if (state.docked && state.minerals >= 40) complete('homeward');
}

/**
 * Buy an upgrade at Halcyon Base. Needs to be docked, unowned, and
 * affordable in minerals and data. Applies the effect at once.
 * Returns true when the purchase went through.
 */
export function buyUpgrade(state, upgradeId) {
  if (!state.docked) return false;
  if (state.upgrades.has(upgradeId)) return false;
  const upgrade = UPGRADES.find((u) => u.id === upgradeId);
  if (!upgrade) return false;
  if (state.minerals < upgrade.cost.minerals || state.data < upgrade.cost.data) return false;
  state.minerals -= upgrade.cost.minerals;
  state.data -= upgrade.cost.data;
  state.upgrades.add(upgradeId);
  if (upgradeId === 'tanks') {
    state.maxFuel = 140;
    state.fuel = Math.min(state.fuel, state.maxFuel);
  }
  if (upgradeId === 'hull') {
    state.maxHull = 150;
    state.hull = Math.min(state.hull + 50, state.maxHull);
  }
  addLogEntry(state, `Installed: ${upgrade.name}. ${upgrade.blurb}`, 'upgrade');
  return true;
}

/**
 * Stranded rescue: the tank hit zero away from base. A rescue drone tows
 * the skiff home, refuels it to 40, and takes half the minerals as its fee.
 */
export function rescueStranded(state) {
  if (state.docked || state.phase !== 'flying') return false;
  state.minerals = Math.floor(state.minerals / 2);
  state.fuel = RESCUE_REFUEL;
  state.ship.x = 320 + 130;
  state.ship.y = 1500;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.survey = null;
  state.stranded = true;
  fireEventOnce(state, 'stranded', EVENT_LOG_TEXTS.stranded);
  return true;
}

/**
 * End the expedition at base: close the log and move to the summary.
 * Only works while docked.
 */
export function endExpedition(state) {
  if (!state.docked || state.phase !== 'flying') return false;
  fireEventOnce(state, 'expeditionClosed', EVENT_LOG_TEXTS.expeditionClosed);
  state.phase = 'summary';
  state.endedReason = 'closed';
  return true;
}
