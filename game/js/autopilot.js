// Scripted autopilot for Nebula Cartographer: demo flights that play the
// real game through the real input path, so the screenshots are reproducible
// renders of live play. Modes: main, chart, upgrade, end.

import { HALCYON_BASE, WORLDS } from './data.js';
import { canJumpTo, jumpFuelCost, scanRange } from './physics.js';

const STEP_TIMEOUT_SECONDS = 40;

function worldTarget(worldId) {
  const world = WORLDS.find((w) => w.id === worldId);
  return { kind: 'world', id: world.id, x: world.x, y: world.y, name: world.name };
}

const BASE_TARGET = { kind: 'base', id: 'base', x: HALCYON_BASE.x, y: HALCYON_BASE.y, name: 'Halcyon Base' };

/** The scripted step list for each screenshot mode. */
export function stepsForShotMode(mode) {
  if (mode === 'chart') {
    return [
      { kind: 'goto', target: worldTarget('glaciem'), survey: true },
      { kind: 'openChart' },
      { kind: 'wait', seconds: 1 },
    ];
  }
  if (mode === 'upgrade') {
    return [
      { kind: 'goto', target: worldTarget('glaciem'), survey: true },
      { kind: 'goto', target: BASE_TARGET, dock: true },
      { kind: 'openUpgrades' },
      { kind: 'wait', seconds: 1 },
    ];
  }
  if (mode === 'end') {
    return [
      { kind: 'goto', target: worldTarget('glaciem'), survey: true },
      { kind: 'goto', target: BASE_TARGET, dock: true },
      { kind: 'goto', target: worldTarget('frostbite'), survey: true },
      { kind: 'goto', target: BASE_TARGET, dock: true },
      { kind: 'endExpedition' },
      { kind: 'wait', seconds: 1 },
    ];
  }
  // Default: main — two surveys, log panel open, ship beside a planet.
  return [
    { kind: 'goto', target: worldTarget('glaciem'), survey: true },
    { kind: 'goto', target: worldTarget('frostbite'), survey: true },
    { kind: 'openLog' },
    { kind: 'wait', seconds: 1 },
  ];
}

/** Create an autopilot for one screenshot mode. */
export function createAutopilot(mode) {
  return {
    mode,
    steps: stepsForShotMode(mode),
    stepIndex: 0,
    stepSeconds: 0,
    jumpedThisStep: false,
    refuelling: false,
    actionDone: false,
    done: false,
  };
}

/** Steer the skiff toward a point using the shared thrust keys. */
function steerToward(state, input, targetX, targetY, arriveDistance) {
  const ship = state.ship;
  const dx = targetX - ship.x;
  const dy = targetY - ship.y;
  const distance = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const dirX = distance > 0 ? dx / distance : 0;
  const dirY = distance > 0 ? dy / distance : 0;
  // Closing speed toward the target: brake early so the skiff settles
  // inside scan range instead of overshooting into the planet.
  const closingSpeed = ship.vx * dirX + ship.vy * dirY;
  input.up = false;
  input.down = false;
  input.left = false;
  input.right = false;
  const brake = () => {
    if (ship.vx > 30) input.left = true;
    if (ship.vx < -30) input.right = true;
    if (ship.vy > 30) input.up = true;
    if (ship.vy < -30) input.down = true;
  };
  // Inside the arrival ring: hold still and let drag settle the ship.
  if (distance <= arriveDistance) {
    if (speed > 60) brake();
    return;
  }
  if (closingSpeed > 110) {
    brake();
    return;
  }
  if (dirX > 0.3) input.right = true;
  if (dirX < -0.3) input.left = true;
  if (dirY > 0.3) input.down = true;
  if (dirY < -0.3) input.up = true;
}

/**
 * Station-keeping for idle steps (open chart / log / wait): after a survey
 * ends, gravity keeps pulling the skiff toward the planet, so thrust away
 * from any world the ship is drifting too close to.
 */
function keepClearOfWorlds(state, input) {
  for (const world of WORLDS) {
    const dx = state.ship.x - world.x;
    const dy = state.ship.y - world.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0 && distance - world.radius < 45) {
      const nx = dx / distance;
      const ny = dy / distance;
      if (nx > 0.3) input.right = true;
      if (nx < -0.3) input.left = true;
      if (ny > 0.3) input.down = true;
      if (ny < -0.3) input.up = true;
      return true;
    }
  }
  return false;
}

/**
 * Advance the autopilot one frame. It sets nav targets, jumps, steers and
 * starts surveys through the same action handlers the keyboard uses.
 * Sets window.__shotReady when the script finishes.
 */
export function updateAutopilot(pilot, state, content, input, actions, dt) {
  if (pilot.done) return;
  const step = pilot.steps[pilot.stepIndex];
  if (!step) {
    pilot.done = true;
    window.__shotReady = true;
    return;
  }
  // Once the expedition has ended, goto legs are moot: skip them so the
  // script can finish its closing steps and signal readiness.
  if ((state.phase === 'summary' || state.phase === 'wrecked') && step.kind === 'goto') {
    advanceStep(pilot, input);
    return;
  }
  pilot.stepSeconds += dt;
  if (pilot.stepSeconds > STEP_TIMEOUT_SECONDS) {
    console.warn(`Autopilot: step ${pilot.stepIndex} (${step.kind}) timed out, skipping.`);
    advanceStep(pilot, input);
    return;
  }

  if (step.kind === 'wait') {
    keepClearOfWorlds(state, input);
    if (pilot.stepSeconds >= step.seconds) advanceStep(pilot, input);
    return;
  }

  if (step.kind === 'openChart' || step.kind === 'openUpgrades' || step.kind === 'openLog' || step.kind === 'endExpedition') {
    keepClearOfWorlds(state, input);
    if (!pilot.actionDone) {
      pilot.actionDone = true;
      if (step.kind === 'openChart') actions.toggleChart();
      if (step.kind === 'openUpgrades') actions.toggleUpgrades();
      if (step.kind === 'openLog') actions.showLog();
      if (step.kind === 'endExpedition') actions.endExpedition();
    }
    // A wreck also ends the expedition with a summary screen: take it.
    if (pilot.stepSeconds > 0.6 || state.phase === 'summary' || state.phase === 'wrecked') advanceStep(pilot, input);
    return;
  }

  // A 'goto' step: reach the target, dock or survey there.
  const target = pilot.refuelling ? BASE_TARGET : step.target;
  const distance = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);

  // Low on fuel for the jump out? Detour to base and refuel first.
  if (!pilot.refuelling && !step.dock && distance > 400 && !canJumpTo(state, target.x, target.y)) {
    pilot.refuelling = true;
    pilot.jumpedThisStep = false;
  }

  if (!state.navTarget || state.navTarget.id !== target.id) {
    actions.setNavTarget(target);
  }

  if (state.docked) {
    if (pilot.refuelling) {
      pilot.refuelling = false;
      pilot.jumpedThisStep = false;
      actions.undock();
      return;
    }
    if (step.dock) {
      advanceStep(pilot, input);
      return;
    }
    actions.undock();
    return;
  }

  // Jump when far away and affordable; one jump per leg is enough.
  if (distance > 400 && !pilot.jumpedThisStep) {
    if (jumpFuelCost(state, target.x, target.y) < state.fuel) {
      actions.jump();
      pilot.jumpedThisStep = true;
    }
  }

  const arriveDistance = step.dock ? 70 : scanRange(state) - 10;
  steerToward(state, input, target.x, target.y, arriveDistance);

  if (step.dock) {
    if (distance < 100) {
      input.up = false;
      input.down = false;
      input.left = false;
      input.right = false;
    }
    return;
  }

  // Survey legs: start the survey once inside scan range.
  if (step.survey && distance <= scanRange(state) && !state.survey) {
    actions.startSurvey();
  }
  const alreadyDone =
    (step.target.kind === 'world' && state.surveyedWorlds.has(step.target.id)) ||
    (step.target.kind === 'anomaly' && state.chartedAnomalies.has(step.target.id));
  if (alreadyDone) advanceStep(pilot, input);
}

function advanceStep(pilot, input) {
  pilot.stepIndex += 1;
  pilot.stepSeconds = 0;
  pilot.jumpedThisStep = false;
  pilot.actionDone = false;
  input.up = false;
  input.down = false;
  input.left = false;
  input.right = false;
  input.surveyHeld = false;
}
