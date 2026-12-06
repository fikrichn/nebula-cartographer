// Flight physics for Nebula Cartographer: thrust with inertia and drag,
// gentle gravity near worlds, collisions with worlds and asteroids,
// and the fuel every move burns.

import {
  BASE_SCAN_RANGE,
  DOCK_LATCH_RADIUS,
  DOCK_RADIUS,
  HALCYON_BASE,
  JUMP_ARRIVAL_DISTANCE,
  JUMP_BASE_COST,
  JUMP_COST_DIVISOR,
  LOW_FUEL_THRESHOLD,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_SHIP_SPEED,
  SURVEY_FUEL_COST,
  THRUST_FUEL_PER_SECOND,
  WORLDS,
} from './data.js';
import { fireEventOnce } from './state.js';

const THRUST_ACCELERATION = 260;
const DRAG_PER_SECOND = 0.35;
const GRAVITY_STRENGTH = 55;
const WORLD_COLLISION_DAMAGE = 8;
const ASTEROID_COLLISION_DAMAGE = 5;
const INVULNERABLE_SECONDS = 1.5;

/** Does the skiff own this upgrade? */
export function hasUpgrade(state, upgradeId) {
  return state.upgrades.has(upgradeId);
}

/** Fuel burned per second of full thrust, after the Fuel Scoop discount. */
export function thrustFuelRate(state) {
  return hasUpgrade(state, 'scoop') ? THRUST_FUEL_PER_SECOND * 0.6 : THRUST_FUEL_PER_SECOND;
}

/** Scan range, after the Deep Scanner upgrade. */
export function scanRange(state) {
  return hasUpgrade(state, 'scanner') ? 150 : BASE_SCAN_RANGE;
}

/** Survey duration in seconds, after the Survey Array upgrade. */
export function surveyDurationSeconds(state) {
  return hasUpgrade(state, 'array') ? 1.2 : 2.5;
}

/** Fuel a jump to a point costs, after the Efficient Drive discount. */
export function jumpFuelCost(state, targetX, targetY) {
  const distance = Math.hypot(targetX - state.ship.x, targetY - state.ship.y);
  const raw = JUMP_BASE_COST + distance / JUMP_COST_DIVISOR;
  const discounted = hasUpgrade(state, 'drive') ? raw * 0.7 : raw;
  return Math.ceil(discounted);
}

/** Can the skiff afford a jump to this point right now? */
export function canJumpTo(state, targetX, targetY) {
  return state.fuel > jumpFuelCost(state, targetX, targetY);
}

/**
 * Spend fuel, clamped at zero. Returns true when the tank ran dry.
 * A dry tank away from base strands the skiff (handled by the caller).
 */
export function burnFuel(state, amount) {
  state.fuel = Math.max(0, state.fuel - amount);
  return state.fuel <= 0;
}

/**
 * Step the ship one frame: thrust from the input, drag, gravity near
 * worlds, speed cap, and movement. Fuel burn for thrust happens here;
 * survey fuel is spent when a survey starts instead.
 */
export function stepShipPhysics(state, input, dt) {
  const ship = state.ship;
  ship.thrusting = false;

  if (state.phase !== 'flying' || state.docked) return;

  // While a survey runs, the ship holds station: no thrust, no drift.
  if (state.survey) {
    ship.vx = 0;
    ship.vy = 0;
    return;
  }

  let ax = 0;
  let ay = 0;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  const magnitude = Math.hypot(ax, ay);
  if (magnitude > 0) {
    const nx = ax / magnitude;
    const ny = ay / magnitude;
    ship.vx += nx * THRUST_ACCELERATION * dt;
    ship.vy += ny * THRUST_ACCELERATION * dt;
    ship.angle = Math.atan2(ny, nx);
    ship.thrusting = true;
    burnFuel(state, thrustFuelRate(state) * dt);
  }

  // Gentle gravity near worlds pulls the skiff toward their centres.
  for (const world of WORLDS) {
    const dx = world.x - ship.x;
    const dy = world.y - ship.y;
    const distance = Math.hypot(dx, dy);
    const pullRadius = world.radius * 3;
    if (distance > world.radius + 14 && distance < pullRadius) {
      const pull = GRAVITY_STRENGTH * (1 - distance / pullRadius);
      ship.vx += (dx / distance) * pull * dt;
      ship.vy += (dy / distance) * pull * dt;
    }
  }

  // Drag and the speed cap.
  const dragFactor = Math.max(0, 1 - DRAG_PER_SECOND * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > MAX_SHIP_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SHIP_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SHIP_SPEED;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(20, Math.min(MAP_WIDTH - 20, ship.x));
  ship.y = Math.max(20, Math.min(MAP_HEIGHT - 20, ship.y));

  if (state.invulnerableSeconds > 0) {
    state.invulnerableSeconds = Math.max(0, state.invulnerableSeconds - dt);
  }

  // Low-fuel warning, logged once per expedition.
  if (state.fuel > 0 && state.fuel < LOW_FUEL_THRESHOLD) {
    fireEventOnce(state, 'lowFuel', 'LOW FUEL warning. The tank is under twenty. Every jump from here is a bet.');
  }
}

/**
 * Collisions with worlds and asteroids. A hit damages the hull, bounces
 * the skiff away, and grants brief invulnerability. Hull 0 wrecks the ship.
 * Returns the damage dealt this frame (0 when nothing hit).
 */
export function resolveCollisions(state, asteroids) {
  if (state.phase !== 'flying' || state.docked || state.survey) return 0;
  const ship = state.ship;
  const damageHalved = hasUpgrade(state, 'hull');
  let damage = 0;

  const applyHit = (cx, cy, radius, baseDamage) => {
    const dx = ship.x - cx;
    const dy = ship.y - cy;
    const distance = Math.hypot(dx, dy);
    const minDistance = radius + 12;
    if (distance >= minDistance || distance === 0) return;
    if (state.invulnerableSeconds > 0) return;
    damage = damageHalved ? Math.ceil(baseDamage / 2) : baseDamage;
    state.hull = Math.max(0, state.hull - damage);
    state.invulnerableSeconds = INVULNERABLE_SECONDS;
    // Bounce away from the body and bleed off speed.
    ship.vx = (dx / distance) * 140;
    ship.vy = (dy / distance) * 140;
    if (state.hull <= 0) {
      state.phase = 'wrecked';
      state.endedReason = 'wrecked';
    }
  };

  for (const world of WORLDS) applyHit(world.x, world.y, world.radius, WORLD_COLLISION_DAMAGE);
  for (const rock of asteroids) {
    if (damage > 0) break;
    applyHit(rock.x, rock.y, rock.radius, ASTEROID_COLLISION_DAMAGE);
  }
  return damage;
}

/**
 * The base is a soft solid while undocked: it pushes the skiff out
 * without damage, so the ship never clips through the station.
 */
export function pushOutOfBase(state) {
  if (state.docked) return;
  const ship = state.ship;
  const dx = ship.x - HALCYON_BASE.x;
  const dy = ship.y - HALCYON_BASE.y;
  const distance = Math.hypot(dx, dy);
  const minDistance = HALCYON_BASE.radius + 14;
  if (distance < minDistance && distance > 0) {
    ship.x = HALCYON_BASE.x + (dx / distance) * minDistance;
    ship.y = HALCYON_BASE.y + (dy / distance) * minDistance;
    ship.vx *= 0.4;
    ship.vy *= 0.4;
  }
}

/**
 * Docking: the skiff docks when it drifts close to base and slow, but a
 * dock latch means it must leave the zone first before it can dock again,
 * so thrusting away never re-docks by accident. Docking refuels the tank.
 * Returns 'docked' when a dock happened this call, else ''.
 */
export function tryDocking(state) {
  if (state.phase !== 'flying') return '';
  const ship = state.ship;
  const distance = Math.hypot(ship.x - HALCYON_BASE.x, ship.y - HALCYON_BASE.y);
  if (distance > DOCK_LATCH_RADIUS) state.dockLatch = false;
  if (state.docked) return '';
  if (state.dockLatch) return '';
  const speed = Math.hypot(ship.vx, ship.vy);
  if (distance <= DOCK_RADIUS && speed < 120) {
    state.docked = true;
    state.dockLatch = true;
    state.fuel = state.maxFuel;
    state.survey = null;
    ship.vx = 0;
    ship.vy = 0;
    return 'docked';
  }
  return '';
}

/** Leave the dock: the latch stays on until the skiff clears the zone. */
export function undock(state) {
  if (!state.docked) return;
  state.docked = false;
  state.ship.x = HALCYON_BASE.x + 130;
  state.ship.y = HALCYON_BASE.y;
  state.ship.vx = 60;
  state.ship.vy = 0;
}

/** Jump the skiff to 130px short of its nav target, paying the fuel cost. */
export function jumpToNavTarget(state) {
  const target = state.navTarget;
  if (!target || state.phase !== 'flying' || state.docked || state.survey) return false;
  const cost = jumpFuelCost(state, target.x, target.y);
  if (state.fuel <= cost) return false;
  const dx = target.x - state.ship.x;
  const dy = target.y - state.ship.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 10) return false;
  state.fuel -= cost;
  const arrivalDistance = Math.max(0, distance - JUMP_ARRIVAL_DISTANCE);
  state.ship.x = state.ship.x + (dx / distance) * arrivalDistance;
  state.ship.y = state.ship.y + (dy / distance) * arrivalDistance;
  state.ship.vx = 0;
  state.ship.vy = 0;
  fireEventOnce(state, 'firstJump', 'First jump: the drive folds the Veil and lets go. We are officially beyond the charts now.');
  return true;
}

/** Spend the survey fuel (2) when a survey starts. */
export function paySurveyFuel(state) {
  burnFuel(state, SURVEY_FUEL_COST);
}
