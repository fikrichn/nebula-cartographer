// Nebula Cartographer — bootstrap and game loop: wires input, physics,
// survey, rendering, HUD and overlays together, and runs the self-test
// (?selftest=1) and autopilot screenshot modes (?shot=main|chart|upgrade|end).

import { HALCYON_BASE, MISSIONS, UPGRADES, WORLDS, rankForScore } from './data.js';
import { buildWorldContent, computeScore, createGameState, scoreBreakdown } from './state.js';
import {
  canJumpTo,
  jumpFuelCost,
  jumpToNavTarget,
  pushOutOfBase,
  resolveCollisions,
  scanRange,
  stepShipPhysics,
  tryDocking,
  undock,
} from './physics.js';
import { buyUpgrade, checkMissions, endExpedition, rescueStranded, startSurvey, updateSurvey } from './survey.js';
import { buildStarfield, cameraFor, renderScene } from './render.js';
import { attachInputListeners, clearInputState, createInputState } from './input.js';
import { createAutopilot, updateAutopilot } from './autopilot.js';
import { runSelfTests } from './selftest.js';
import {
  ensureAudioContext,
  isMuted,
  playDamageSound,
  playDockSound,
  playJumpSound,
  playMissionSound,
  playRescueSound,
  playSurveySound,
  toggleMuted,
} from './audio.js';

const content = buildWorldContent();
const stars = buildStarfield();
const state = createGameState();
const input = createInputState();
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const selfTestMode = params.get('selftest') === '1';
const autopilot = shotMode ? createAutopilot(shotMode) : null;

let paused = false;
let chartOpen = false;
let upgradesOpen = false;
let logOpen = true;
let lastTimestamp = 0;
let toastTimer = 0;
let missionsSeen = 0;

/** Resize the canvas to the window. */
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

/** Convert a canvas click into map coordinates. */
function screenToWorld(screenX, screenY) {
  const camera = cameraFor(state, canvas.width, canvas.height);
  return { x: screenX + camera.x, y: screenY + camera.y };
}

/** Show a short message in the toast bar. */
function showToast(text) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.classList.add('visible');
  toastTimer = 3;
}

/** Find the nearest chartable target to a clicked map point. */
function nearestTargetAt(worldX, worldY) {
  const candidates = [];
  for (const world of content.worlds) {
    candidates.push({ kind: 'world', id: world.id, x: world.x, y: world.y, name: world.name });
  }
  for (const anomaly of content.anomalies) {
    candidates.push({ kind: 'anomaly', id: anomaly.id, x: anomaly.x, y: anomaly.y, name: anomaly.name });
  }
  candidates.push({ kind: 'base', id: 'base', x: HALCYON_BASE.x, y: HALCYON_BASE.y, name: 'Halcyon Base' });
  let best = null;
  let bestDistance = 70;
  for (const candidate of candidates) {
    const distance = Math.hypot(candidate.x - worldX, candidate.y - worldY);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** The action handlers the keyboard, the mouse and the autopilot share. */
const actions = {
  jump() {
    if (state.phase !== 'flying' || state.docked) return;
    if (jumpToNavTarget(state)) playJumpSound();
  },
  toggleChart() {
    chartOpen = !chartOpen;
    document.getElementById('chart-overlay').classList.toggle('visible', chartOpen);
    if (chartOpen) populateChart();
  },
  toggleUpgrades() {
    if (!state.docked && !upgradesOpen) {
      showToast('Upgrades are only available while docked at Halcyon Base.');
      return;
    }
    upgradesOpen = !upgradesOpen;
    document.getElementById('upgrade-overlay').classList.toggle('visible', upgradesOpen);
    if (upgradesOpen) populateUpgrades();
  },
  togglePause() {
    if (state.phase !== 'flying') return;
    paused = !paused;
    document.getElementById('pause-overlay').classList.toggle('visible', paused);
  },
  toggleLog() {
    logOpen = !logOpen;
    document.getElementById('log-panel').classList.toggle('visible', logOpen);
  },
  showLog() {
    logOpen = true;
    document.getElementById('log-panel').classList.add('visible');
  },
  clickTarget(worldX, worldY) {
    if (state.phase !== 'flying') return;
    const target = nearestTargetAt(worldX, worldY);
    state.navTarget = target;
    if (target) showToast(`Nav target: ${target.name}`);
  },
  setNavTarget(target) {
    state.navTarget = target;
  },
  startSurvey() {
    if (startSurvey(state, content)) {
      // Survey started; the loop advances it.
    }
  },
  undock() {
    undock(state);
    upgradesOpen = false;
    document.getElementById('upgrade-overlay').classList.remove('visible');
  },
  endExpedition() {
    if (endExpedition(state)) showSummary();
  },
};

/** Fill the star chart overlay with live distances and charted marks. */
function populateChart() {
  const list = document.getElementById('chart-world-list');
  list.innerHTML = '';
  for (const world of content.worlds) {
    const distance = Math.round(Math.hypot(world.x - state.ship.x, world.y - state.ship.y));
    const surveyed = state.surveyedWorlds.has(world.id);
    const row = document.createElement('div');
    row.className = 'chart-row';
    row.innerHTML = `<span class="chart-name">${world.name}</span><span>${world.kind}</span><span>${distance} px</span><span>${surveyed ? 'CHARTED' : '—'}</span>`;
    list.appendChild(row);
  }
  const anomalyCount = content.anomalies.filter((a) => state.chartedAnomalies.has(a.id)).length;
  document.getElementById('chart-anomaly-count').textContent =
    `${anomalyCount} / ${content.anomalies.length} anomalies charted`;
  const total = state.surveyedWorlds.size + state.chartedAnomalies.size;
  const totalPossible = content.worlds.length + content.anomalies.length;
  document.getElementById('chart-completion').textContent =
    `Chart completion: ${Math.round((total / totalPossible) * 100)}% (${total} of ${totalPossible} sites)`;
}

/** Fill the upgrade bay with the 8 systems, their costs and owned state. */
function populateUpgrades() {
  const list = document.getElementById('upgrade-list');
  list.innerHTML = '';
  document.getElementById('upgrade-funds').textContent =
    `Minerals: ${state.minerals} · Data: ${state.data}`;
  for (const upgrade of UPGRADES) {
    const owned = state.upgrades.has(upgrade.id);
    const affordable = state.minerals >= upgrade.cost.minerals && state.data >= upgrade.cost.data;
    const card = document.createElement('button');
    card.className = `upgrade-card${owned ? ' owned' : ''}${!owned && !affordable ? ' unaffordable' : ''}`;
    card.innerHTML =
      `<span class="upgrade-name">${upgrade.name}</span>` +
      `<span class="upgrade-blurb">${upgrade.blurb}</span>` +
      `<span class="upgrade-cost">${owned ? 'INSTALLED' : `${upgrade.cost.minerals} minerals · ${upgrade.cost.data} data`}</span>`;
    card.addEventListener('click', () => {
      if (buyUpgrade(state, upgrade.id)) {
        playMissionSound();
        populateUpgrades();
      }
    });
    list.appendChild(card);
  }
}

/** Fill and show the expedition summary with the score breakdown and rank. */
function showSummary() {
  const score = computeScore(state);
  const rows = scoreBreakdown(state);
  const list = document.getElementById('summary-rows');
  list.innerHTML = '';
  for (const row of rows) {
    const item = document.createElement('div');
    item.className = 'summary-row';
    item.innerHTML = `<span>${row.label}: ${row.amount} × ${row.per}</span><span>${row.total}</span>`;
    list.appendChild(item);
  }
  document.getElementById('summary-total').textContent = `TOTAL SCORE: ${score}`;
  document.getElementById('summary-rank').textContent = `Rank: ${rankForScore(score)}`;
  document.getElementById('summary-reason').textContent =
    state.endedReason === 'wrecked'
      ? 'The skiff was wrecked — the hull gave out among the rocks.'
      : 'Expedition closed at Halcyon Base. The charts are in.';
  document.getElementById('summary-overlay').classList.add('visible');
  document.getElementById('upgrade-overlay').classList.remove('visible');
  upgradesOpen = false;
}

/** Update the HUD numbers and bars from the live state. */
function updateHud() {
  const fuelPercent = Math.round((state.fuel / state.maxFuel) * 100);
  document.getElementById('fuel-fill').style.width = `${fuelPercent}%`;
  document.getElementById('fuel-text').textContent = `FUEL ${Math.floor(state.fuel)} / ${state.maxFuel}`;
  document.getElementById('fuel-fill').classList.toggle('low', state.fuel < 20);
  const hullPercent = Math.round((state.hull / state.maxHull) * 100);
  document.getElementById('hull-fill').style.width = `${hullPercent}%`;
  document.getElementById('hull-text').textContent = `HULL ${Math.floor(state.hull)} / ${state.maxHull}`;
  document.getElementById('stat-minerals').textContent = state.minerals;
  document.getElementById('stat-artifacts').textContent = state.artifacts;
  document.getElementById('stat-data').textContent = state.data;
  document.getElementById('stat-score').textContent = computeScore(state);
  document.getElementById('stat-worlds').textContent = `${state.surveyedWorlds.size} / ${WORLDS.length}`;
  document.getElementById('stat-anomalies').textContent = `${state.chartedAnomalies.size} / ${content.anomalies.length}`;
  document.getElementById('stat-log').textContent = `${state.logCount} / 60`;
  document.getElementById('stat-missions').textContent = `${state.completedMissions.size} / ${MISSIONS.length}`;
  document.getElementById('stat-sol').textContent = `SOL ${state.sol}`;

  const navInfo = document.getElementById('nav-info');
  const target = state.navTarget;
  if (!target) {
    navInfo.textContent = 'Click a world or anomaly to set a nav target.';
  } else {
    const distance = Math.round(Math.hypot(target.x - state.ship.x, target.y - state.ship.y));
    if (target.kind === 'base') {
      navInfo.textContent = `Nav: Halcyon Base — ${distance} px. Dock to refuel.`;
    } else {
      const cost = jumpFuelCost(state, target.x, target.y);
      const alreadyDone =
        (target.kind === 'world' && state.surveyedWorlds.has(target.id)) ||
        (target.kind === 'anomaly' && state.chartedAnomalies.has(target.id));
      if (alreadyDone) {
        navInfo.textContent = `Nav: ${target.name} — ${distance} px (already charted).`;
      } else if (distance <= scanRange(state)) {
        navInfo.textContent = `Nav: ${target.name} — in scan range. Hold E to survey (2 fuel).`;
      } else if (canJumpTo(state, target.x, target.y)) {
        navInfo.textContent = `Nav: ${target.name} — ${distance} px. Press J to jump (${cost} fuel).`;
      } else {
        navInfo.textContent = `Nav: ${target.name} — ${distance} px. Jump needs ${cost} fuel — not enough.`;
      }
    }
  }

  document.getElementById('low-fuel').classList.toggle('visible', state.fuel > 0 && state.fuel < 20);
  document.getElementById('docked-badge').classList.toggle('visible', state.docked);

  // Nearest uncharted anomaly arrow (Nav Computer upgrade).
  const arrow = document.getElementById('nav-arrow');
  if (state.upgrades.has('nav') && !state.docked) {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const anomaly of content.anomalies) {
      if (state.chartedAnomalies.has(anomaly.id)) continue;
      const distance = Math.hypot(anomaly.x - state.ship.x, anomaly.y - state.ship.y);
      if (distance < nearestDistance) {
        nearest = anomaly;
        nearestDistance = distance;
      }
    }
    if (nearest) {
      arrow.textContent = `◆ Nearest uncharted anomaly: ${nearest.name} (${Math.round(nearestDistance)} px)`;
      arrow.classList.add('visible');
    } else {
      arrow.classList.remove('visible');
    }
  } else {
    arrow.classList.remove('visible');
  }

  // Discovery log, newest first.
  const logList = document.getElementById('log-list');
  const entriesHtml = state.log
    .slice(0, 12)
    .map((entry) => `<div class="log-entry ${entry.kind}"><span class="log-sol">SOL ${entry.sol}</span> ${entry.text}</div>`)
    .join('');
  if (logList.dataset.rendered !== entriesHtml) {
    logList.innerHTML = entriesHtml;
    logList.dataset.rendered = entriesHtml;
  }
  document.getElementById('log-count').textContent = `Discovery log — ${state.logCount} / 60 entries`;
}

/** One game frame: step the world, then render it. */
function gameFrame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000 || 0.016);
  lastTimestamp = timestamp;

  // The autopilot ticks in every phase, so its closing steps (wait, signal
  // ready) still run after the expedition ends on the summary screen.
  if (autopilot && !autopilot.done) updateAutopilot(autopilot, state, content, input, actions, dt);

  if (state.phase === 'flying' && !paused) {
    state.elapsedSeconds += dt;
    state.sol = 1 + Math.floor(state.elapsedSeconds / 60);


    // Hold E to survey the nav target.
    if (input.surveyHeld && !state.survey) startSurvey(state, content);

    stepShipPhysics(state, input, dt);
    pushOutOfBase(state);
    const damage = resolveCollisions(state, content.asteroids);
    if (damage > 0) {
      playDamageSound();
      showToast(`Hull hit! −${damage} hull.`);
    }
    const dockedNow = tryDocking(state);
    if (dockedNow === 'docked') {
      playDockSound();
      showToast('Docked at Halcyon Base — tanks refuelled. Press U for upgrades.');
      clearInputState(input);
      checkMissions(state);
    }
    const surveyOutcome = updateSurvey(state, content, dt);
    if (surveyOutcome === 'complete') {
      playSurveySound();
      showToast('Survey complete — logged.');
    }

    // Stranded: the tank hit zero away from base.
    if (state.fuel <= 0 && !state.docked && !state.stranded) {
      rescueStranded(state);
      playRescueSound();
      showToast('STRANDED — rescue drone towed you home (half your minerals as fee).');
    }
    if (state.stranded && state.fuel > 0) state.stranded = false;

    // Missions completed this frame get a fanfare.
    if (state.completedMissions.size > missionsSeen) {
      missionsSeen = state.completedMissions.size;
      playMissionSound();
      showToast('Mission complete — reward banked.');
    }

    // Asteroids drift.
    for (const rock of content.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < 100) rock.x = 4100;
      if (rock.x > 4100) rock.x = 100;
      if (rock.y < 100) rock.y = 2900;
      if (rock.y > 2900) rock.y = 100;
    }

    if (state.phase === 'wrecked') showSummary();
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) document.getElementById('toast').classList.remove('visible');
  }

  updateHud();
  renderScene(ctx, state, content, stars, { width: canvas.width, height: canvas.height }, timestamp / 1000);
  requestAnimationFrame(gameFrame);
}

/** Start the expedition from the title screen. */
function beginExpedition() {
  ensureAudioContext();
  state.phase = 'flying';
  document.getElementById('title-screen').classList.remove('visible');
}

/** Run the self-test and print the results into the page. */
function runSelfTestMode() {
  const results = runSelfTests(content);
  const passed = results.filter((r) => r.passed).length;
  const output = document.getElementById('selftest-output');
  output.classList.add('visible');
  output.innerHTML =
    `<h2>SELF-TEST ${passed} / ${results.length} PASS</h2>` +
    results.map((r) => `<div class="${r.passed ? 'pass' : 'fail'}">${r.passed ? 'PASS' : 'FAIL'} — ${r.name} (${r.detail})</div>`).join('');
  window.__selftest = { passed, total: results.length, results };
  document.getElementById('title-screen').classList.remove('visible');
  state.phase = 'flying';
}

attachInputListeners(input, actions, screenToWorld);

// Debug handle for play-testing: live state and the autopilot, readable
// from the browser console and from headless test drivers.
window.__nebulaDebug = { state, content, get autopilot() { return autopilot; } };

document.getElementById('begin-button').addEventListener('click', beginExpedition);
document.getElementById('mute-button').addEventListener('click', (event) => {
  const nowMuted = toggleMuted();
  event.currentTarget.textContent = nowMuted ? 'SOUND: OFF' : 'SOUND: ON';
  event.currentTarget.setAttribute('aria-pressed', String(nowMuted));
});
document.getElementById('pause-button').addEventListener('click', actions.togglePause);
document.getElementById('chart-button').addEventListener('click', actions.toggleChart);
document.getElementById('log-button').addEventListener('click', actions.toggleLog);
document.getElementById('close-chart-button').addEventListener('click', actions.toggleChart);
document.getElementById('close-upgrade-button').addEventListener('click', actions.toggleUpgrades);
document.getElementById('undock-button').addEventListener('click', actions.undock);
document.getElementById('end-expedition-button').addEventListener('click', actions.endExpedition);
document.getElementById('restart-button').addEventListener('click', () => window.location.reload());
document.getElementById('help-button').addEventListener('click', () => {
  document.getElementById('help-overlay').classList.toggle('visible');
});
document.getElementById('close-help-button').addEventListener('click', () => {
  document.getElementById('help-overlay').classList.remove('visible');
});
document.getElementById('mute-button').textContent = isMuted() ? 'SOUND: OFF' : 'SOUND: ON';

if (selfTestMode) {
  runSelfTestMode();
} else if (shotMode) {
  // Screenshot modes skip the title screen and fly the scripted demo.
  document.getElementById('title-screen').classList.remove('visible');
  state.phase = 'flying';
}

requestAnimationFrame(gameFrame);
