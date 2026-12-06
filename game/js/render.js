// Canvas rendering for Nebula Cartographer: the starfield, the nebula,
// the worlds, the skiff, and every marker the pilot needs to read at a glance.

import { MAP_HEIGHT, MAP_WIDTH, WORLD_SEED } from './data.js';
import { mulberry32 } from './rng.js';

const STAR_COUNT = 320;
const NEBULA_BLOBS = [
  { x: 800, y: 600, radius: 900, color: 'rgba(124, 77, 255, 0.10)' },
  { x: 2600, y: 2200, radius: 1000, color: 'rgba(46, 127, 217, 0.10)' },
  { x: 3600, y: 700, radius: 800, color: 'rgba(0, 200, 180, 0.08)' },
  { x: 1500, y: 2600, radius: 850, color: 'rgba(255, 122, 60, 0.07)' },
  { x: 3200, y: 1500, radius: 700, color: 'rgba(183, 140, 255, 0.08)' },
];

const ANOMALY_COLORS = {
  signal: '#ffd166',
  derelict: '#b8c4cc',
  energy: '#ff7a3c',
  organic: '#7ef0a0',
  temporal: '#b78cff',
};

/** Build the fixed starfield once, from the world seed. */
export function buildStarfield() {
  const rand = mulberry32(WORLD_SEED + 5);
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push({
      x: rand() * MAP_WIDTH,
      y: rand() * MAP_HEIGHT,
      radius: 0.6 + rand() * 1.7,
      twinkle: rand() * Math.PI * 2,
      parallax: 0.25 + rand() * 0.55,
    });
  }
  return stars;
}

/** Camera: centred on the ship, clamped to the map. */
export function cameraFor(state, viewWidth, viewHeight) {
  const x = Math.max(viewWidth / 2, Math.min(MAP_WIDTH - viewWidth / 2, state.ship.x));
  const y = Math.max(viewHeight / 2, Math.min(MAP_HEIGHT - viewHeight / 2, state.ship.y));
  return { x: x - viewWidth / 2, y: y - viewHeight / 2 };
}

/** Draw the whole scene: space, worlds, hazards, markers, and the skiff. */
export function renderScene(ctx, state, content, stars, view, timeSeconds) {
  const { width, height } = view;
  const camera = cameraFor(state, width, height);
  ctx.save();
  ctx.fillStyle = '#050914';
  ctx.fillRect(0, 0, width, height);

  drawNebulaBlobs(ctx, camera);
  drawStars(ctx, stars, camera, width, height, timeSeconds);
  drawMapBorder(ctx, camera, width, height);

  for (const world of content.worlds) drawWorld(ctx, world, camera, state, timeSeconds);
  drawBase(ctx, camera, state, timeSeconds);
  for (const anomaly of content.anomalies) drawAnomaly(ctx, anomaly, camera, state, timeSeconds);
  for (const rock of content.asteroids) drawAsteroid(ctx, rock, camera);
  drawNavLine(ctx, state, camera);
  drawShip(ctx, state, camera, timeSeconds);
  drawOffscreenTargetArrow(ctx, state, camera, width, height);

  ctx.restore();
}

function drawNebulaBlobs(ctx, camera) {
  for (const blob of NEBULA_BLOBS) {
    const x = blob.x - camera.x;
    const y = blob.y - camera.y;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, blob.radius);
    gradient.addColorStop(0, blob.color);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, blob.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStars(ctx, stars, camera, width, height, timeSeconds) {
  for (const star of stars) {
    const x = star.x - camera.x * star.parallax;
    const y = star.y - camera.y * star.parallax;
    if (x < -4 || x > width + 4 || y < -4 || y > height + 4) continue;
    const alpha = 0.45 + 0.4 * Math.sin(timeSeconds * 1.4 + star.twinkle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#e8f2ff';
    ctx.beginPath();
    ctx.arc(x, y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMapBorder(ctx, camera, width, height) {
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(-camera.x, -camera.y, MAP_WIDTH, MAP_HEIGHT);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(160, 200, 255, 0.6)';
  ctx.font = '12px monospace';
  ctx.fillText('VEIL NEBULA — SURVEY ZONE', 24 - camera.x, 30 - camera.y);
}

function drawWorld(ctx, world, camera, state, timeSeconds) {
  const x = world.x - camera.x;
  const y = world.y - camera.y;
  const surveyed = state.surveyedWorlds.has(world.id);
  const isTarget = state.navTarget && state.navTarget.id === world.id;

  // Atmosphere glow.
  const glow = ctx.createRadialGradient(x, y, world.radius * 0.6, x, y, world.radius * 1.7);
  glow.addColorStop(0, world.color + '44');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, world.radius * 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Body.
  const body = ctx.createRadialGradient(x - world.radius * 0.3, y - world.radius * 0.3, 4, x, y, world.radius);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.25, world.color);
  body.addColorStop(1, '#0a0f1e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, world.radius, 0, Math.PI * 2);
  ctx.fill();

  // Surface marks: craters for rocky worlds, bands for gas and ocean.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  const marks = world.kind === 'Ocean World' || world.kind === 'Lava World' ? 3 : 5;
  for (let i = 0; i < marks; i++) {
    const angle = (i / marks) * Math.PI * 2 + world.x * 0.01;
    const mx = x + Math.cos(angle) * world.radius * 0.45;
    const my = y + Math.sin(angle) * world.radius * 0.45;
    ctx.beginPath();
    ctx.arc(mx, my, world.radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ring for the comet nursery and the gate.
  if (world.id === 'kestrels-rest' || world.id === 'nadir-gate') {
    ctx.strokeStyle = world.color + 'aa';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, world.radius * 1.5, world.radius * 0.45, -0.4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Label and charted mark.
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = surveyed ? '#7ef0a0' : '#e8f2ff';
  ctx.fillText(world.name, x, y - world.radius - 10);
  ctx.font = '11px monospace';
  ctx.fillStyle = 'rgba(200, 220, 255, 0.75)';
  ctx.fillText(surveyed ? `${world.kind} — charted` : world.kind, x, y + world.radius + 16);
  ctx.textAlign = 'left';

  if (isTarget) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(x, y, world.radius + 10 + Math.sin(timeSeconds * 3) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBase(ctx, camera, state, timeSeconds) {
  const base = { x: 320, y: 1500 };
  const x = base.x - camera.x;
  const y = base.y - camera.y;
  const pulse = 1 + Math.sin(timeSeconds * 2) * 0.05;

  const glow = ctx.createRadialGradient(x, y, 20, x, y, 110);
  glow.addColorStop(0, 'rgba(255, 209, 102, 0.35)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 110, 0, Math.PI * 2);
  ctx.fill();

  // Station: a hexagon hub with docking arms.
  ctx.fillStyle = '#3a4a63';
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + timeSeconds * 0.05;
    const px = x + Math.cos(angle) * 42 * pulse;
    const py = y + Math.sin(angle) * 42 * pulse;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('HALCYON BASE', x, y - 58);
  ctx.font = '11px monospace';
  ctx.fillStyle = 'rgba(200, 220, 255, 0.75)';
  ctx.fillText(state.docked ? 'DOCKED — refuelled' : 'Dock here to refuel + upgrade', x, y + 72);
  ctx.textAlign = 'left';
}

function drawAnomaly(ctx, anomaly, camera, state, timeSeconds) {
  const x = anomaly.x - camera.x;
  const y = anomaly.y - camera.y;
  const charted = state.chartedAnomalies.has(anomaly.id);
  const isTarget = state.navTarget && state.navTarget.id === anomaly.id;
  const color = ANOMALY_COLORS[anomaly.kind] || '#ffd166';
  const known = charted || state.upgrades.has('nav');
  const pulse = 6 + Math.sin(timeSeconds * 3 + anomaly.x * 0.01) * 2;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.globalAlpha = charted ? 0.45 : 0.95;
  ctx.strokeStyle = color;
  ctx.lineWidth = isTarget ? 3 : 2;
  ctx.strokeRect(-pulse, -pulse, pulse * 2, pulse * 2);
  ctx.fillStyle = color;
  ctx.fillRect(-2, -2, 4, 4);
  ctx.restore();

  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = charted ? 'rgba(126, 240, 160, 0.9)' : 'rgba(220, 230, 255, 0.8)';
  ctx.fillText(known ? anomaly.name : 'Unknown anomaly', x, y - 16);
  ctx.textAlign = 'left';
}

function drawAsteroid(ctx, rock, camera) {
  const x = rock.x - camera.x;
  const y = rock.y - camera.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rock.angle);
  ctx.fillStyle = '#6b7280';
  ctx.strokeStyle = '#9aa3b2';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const radius = rock.radius * (0.75 + ((i * 37) % 10) / 28);
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawNavLine(ctx, state, camera) {
  const target = state.navTarget;
  if (!target || state.docked) return;
  const sx = state.ship.x - camera.x;
  const sy = state.ship.y - camera.y;
  const tx = target.x - camera.x;
  const ty = target.y - camera.y;
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawShip(ctx, state, camera, timeSeconds) {
  const ship = state.ship;
  const x = ship.x - camera.x;
  const y = ship.y - camera.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ship.angle);

  // Engine flame while thrusting.
  if (ship.thrusting) {
    const flame = 14 + Math.sin(timeSeconds * 30) * 5;
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-12 - flame, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }

  // Skiff hull: a swept dart with a survey dish.
  ctx.fillStyle = state.invulnerableSeconds > 0 && Math.floor(timeSeconds * 8) % 2 === 0 ? '#ff6b6b' : '#dfe9ff';
  ctx.strokeStyle = '#2e7fd9';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2e7fd9';
  ctx.beginPath();
  ctx.arc(2, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Survey progress ring around the ship.
  if (state.survey) {
    ctx.strokeStyle = 'rgba(126, 240, 160, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#7ef0a0';
    ctx.beginPath();
    ctx.arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + state.survey.progress * Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7ef0a0';
    ctx.fillText(`SURVEYING ${state.survey.name} ${Math.round(state.survey.progress * 100)}%`, x, y - 44);
    ctx.textAlign = 'left';
  }
}

function drawOffscreenTargetArrow(ctx, state, camera, width, height) {
  const target = state.navTarget;
  if (!target || state.docked) return;
  const tx = target.x - camera.x;
  const ty = target.y - camera.y;
  if (tx > 40 && tx < width - 40 && ty > 40 && ty < height - 40) return;
  const cx = width / 2;
  const cy = height / 2;
  const angle = Math.atan2(ty - cy, tx - cx);
  const ax = cx + Math.cos(angle) * (Math.min(width, height) / 2 - 60);
  const ay = cy + Math.sin(angle) * (Math.min(width, height) / 2 - 60);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
