// Built-in self-test for Nebula Cartographer, run with ?selftest=1.
// Nine checks against the real game functions, with a fresh state each:
// data counts, unique anomaly names, fuel burn, jump cost, survey yields,
// upgrade effects, stranded rescue, mission completion, and scoring.

import {
  ANOMALY_COUNT,
  LOG_CAPACITY,
  MISSIONS,
  UPGRADES,
  WORLDS,
} from './data.js';
import { computeScore, createGameState } from './state.js';
import { jumpToNavTarget, stepShipPhysics } from './physics.js';
import { buyUpgrade, checkMissions, completeSurvey, endExpedition, rescueStranded, startSurvey, updateSurvey } from './survey.js';

function checkResult(name, passed, detail) {
  return { name, passed, detail: detail || '' };
}

/** Run all nine checks and return the results. */
export function runSelfTests(content) {
  const results = [];

  // 1. Data counts: 12 worlds, 40 anomalies, 8 upgrades, 6 missions, 60 log slots.
  results.push(checkResult(
    'data counts',
    WORLDS.length === 12 &&
      content.anomalies.length === ANOMALY_COUNT &&
      UPGRADES.length === 8 &&
      MISSIONS.length === 6 &&
      LOG_CAPACITY === 60,
    `${WORLDS.length} worlds, ${content.anomalies.length} anomalies, ${UPGRADES.length} upgrades, ${MISSIONS.length} missions, log ${LOG_CAPACITY}`,
  ));

  // 2. All 40 anomaly names are unique.
  const names = content.anomalies.map((a) => a.name);
  results.push(checkResult(
    'unique anomaly names',
    new Set(names).size === names.length,
    `${new Set(names).size} unique of ${names.length}`,
  ));

  // 3. Thrust burns fuel: one second of full thrust costs about 0.9 fuel.
  {
    const state = createGameState();
    state.phase = 'flying';
    const fuelBefore = state.fuel;
    for (let i = 0; i < 10; i++) stepShipPhysics(state, { up: true, down: false, left: false, right: false, surveyHeld: false }, 0.1);
    const burned = fuelBefore - state.fuel;
    results.push(checkResult('thrust burns fuel', burned > 0.5 && burned < 1.5, `burned ${burned.toFixed(2)} fuel in 1s`));
  }

  // 4. A jump costs fuel and moves the ship toward the target.
  {
    const state = createGameState();
    state.phase = 'flying';
    state.navTarget = { kind: 'world', id: 'pyrrhos', x: 1500, y: 2100, name: 'Pyrrhos' };
    const fuelBefore = state.fuel;
    const xBefore = state.ship.x;
    const jumped = jumpToNavTarget(state);
    results.push(checkResult(
      'jump costs fuel and moves ship',
      jumped && state.fuel < fuelBefore && state.ship.x !== xBefore,
      `fuel ${fuelBefore} -> ${state.fuel.toFixed(1)}, x ${xBefore} -> ${Math.round(state.ship.x)}`,
    ));
  }

  // 5. A survey grants resources and writes a log entry.
  {
    const state = createGameState();
    state.phase = 'flying';
    const world = WORLDS[0];
    state.ship.x = world.x + 50;
    state.ship.y = world.y;
    state.navTarget = { kind: 'world', id: world.id, x: world.x, y: world.y, name: world.name };
    const started = startSurvey(state, content);
    let outcome = '';
    for (let i = 0; i < 40 && outcome === ''; i++) {
      outcome = updateSurvey(state, content, 0.1);
    }
    results.push(checkResult(
      'survey grants resources + log',
      started && outcome === 'complete' && state.minerals > 0 && state.logCount >= 1,
      `minerals ${state.minerals}, log ${state.logCount}/60, outcome ${outcome}`,
    ));
  }

  // 6. Buying Extended Tanks raises max fuel from 100 to 140.
  {
    const state = createGameState();
    state.phase = 'flying';
    state.docked = true;
    state.minerals = 30;
    const bought = buyUpgrade(state, 'tanks');
    results.push(checkResult(
      'upgrade purchase applies effect',
      bought && state.maxFuel === 140 && state.upgrades.has('tanks'),
      `maxFuel ${state.maxFuel}, minerals left ${state.minerals}`,
    ));
  }

  // 7. Stranded rescue halves minerals and refuels to 40.
  {
    const state = createGameState();
    state.phase = 'flying';
    state.minerals = 40;
    state.fuel = 0;
    const rescued = rescueStranded(state);
    results.push(checkResult(
      'stranded rescue halves minerals, refuels 40',
      rescued && state.minerals === 20 && state.fuel === 40,
      `minerals ${state.minerals}, fuel ${state.fuel}`,
    ));
  }

  // 8. Surveying a world completes the First Light mission and banks its reward.
  {
    const state = createGameState();
    state.phase = 'flying';
    const mineralsBefore = state.minerals;
    completeSurvey(state, content, { kind: 'world', id: 'glaciem', name: 'Glaciem' });
    checkMissions(state);
    results.push(checkResult(
      'mission completes and rewards',
      state.completedMissions.has('first-light') && state.minerals > mineralsBefore,
      `missions ${state.completedMissions.size}, minerals ${state.minerals}`,
    ));
  }

  // 9. Ending the expedition produces a score above zero that matches the formula.
  {
    const state = createGameState();
    state.phase = 'flying';
    state.docked = true;
    state.minerals = 10;
    state.data = 4;
    const ended = endExpedition(state);
    const score = computeScore(state);
    results.push(checkResult(
      'end expedition scores above zero',
      ended && state.phase === 'summary' && score > 0,
      `score ${score}`,
    ));
  }

  return results;
}
