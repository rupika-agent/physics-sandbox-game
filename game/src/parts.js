// Tumbleworks — the parts a player can build with.
//
// Every part is a small assembly of verlet particles and constraints, made
// by the factories below. Placement helpers take a world, a position and an
// angle and return the new part (or null when the spot is off limits).
// Parts know their own kind so the renderer, the motor and the challenges
// can treat wheels, balloons and rockets differently from plain sticks.
import {
  BALLOON_RADIUS,
  BALL_RADIUS,
  BLOCK_SIZE,
  BREAK_BLOCK,
  BREAK_SPRING,
  BREAK_STRING,
  BREAK_WHEEL,
  BREAK_WOOD,
  ROCKET_FUEL,
  WHEEL_RADIUS,
} from './config.js';
import { addConstraint, addParticle, nearestParticle } from './physics.js';

let nextPartId = 1;

function newPart(world, kind, points) {
  const part = { id: nextPartId, kind, points, fuel: 0, lit: false };
  nextPartId += 1;
  world.parts.push(part);
  return part;
}

function rotate(x, y, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x * cos - y * sin, x * sin + y * cos];
}

/** A wooden beam between two points (drag to size it). */
export function placeBeam(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 20) return null;
  const part = newPart(world, 'beam', []);
  const a = addParticle(world, x1, y1, 7, 1, part.id, 'beam');
  const b = addParticle(world, x2, y2, 7, 1, part.id, 'beam');
  addConstraint(world, a, b, 1, BREAK_WOOD, 'stick', part.id);
  part.points = [a, b];
  part.length = len;
  return part;
}

/** A square block, 46 px, with edge and diagonal sticks so it holds shape. */
export function placeBlock(world, x, y, angle) {
  const half = BLOCK_SIZE / 2;
  const corners = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half],
  ].map(([cx, cy]) => rotate(cx, cy, angle));
  const part = newPart(world, 'block', []);
  const pts = corners.map(([dx, dy]) => addParticle(world, x + dx, y + dy, 7, 1.4, part.id, 'block'));
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  for (const [a, b] of edges) addConstraint(world, pts[a], pts[b], 1, BREAK_BLOCK, 'stick', part.id);
  part.points = pts;
  part.angle = angle;
  return part;
}

/**
 * A wheel: a hub and eight rim points, spokes plus a rim ring. The hub is
 * what the challenges watch (the rover's position) and what the motor
 * pushes; the rim is what rolls on the ground.
 */
export function placeWheel(world, x, y) {
  const part = newPart(world, 'wheel', []);
  const hub = addParticle(world, x, y, 6, 1.6, part.id, 'wheel-hub');
  const rim = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    rim.push(addParticle(world, x + Math.cos(a) * WHEEL_RADIUS, y + Math.sin(a) * WHEEL_RADIUS, 6, 0.7, part.id, 'wheel-rim'));
  }
  for (let i = 0; i < 8; i += 1) {
    addConstraint(world, hub, rim[i], 1, BREAK_WHEEL, 'stick', part.id);
    addConstraint(world, rim[i], rim[(i + 1) % 8], 0.9, BREAK_WHEEL, 'stick', part.id);
  }
  part.points = [hub, ...rim];
  part.hub = hub;
  part.rim = rim;
  part.radius = WHEEL_RADIUS;
  return part;
}

/**
 * A balloon: one light particle that pulls upward. If a part is close by it
 * ties on with a string, so it can lift a beam or a whole cart — until the
 * string snaps.
 */
export function placeBalloon(world, x, y) {
  const part = newPart(world, 'balloon', []);
  const p = addParticle(world, x, y, BALLOON_RADIUS, 0.3, part.id, 'balloon');
  part.points = [p];
  const near = nearestParticle(world, x, y + 70, 90);
  if (near >= 0 && world.particles[near].part !== part.id) {
    addConstraint(world, p, near, 0.9, BREAK_STRING, 'stick', part.id);
    part.tether = near;
  }
  return part;
}

/** A rocket: a nose and a two-point base; F (or a click) lights it. */
export function placeRocket(world, x, y, angle) {
  const nose = rotate(0, -20, angle);
  const left = rotate(-13, 12, angle);
  const right = rotate(13, 12, angle);
  const part = newPart(world, 'rocket', []);
  const n = addParticle(world, x + nose[0], y + nose[1], 6, 0.6, part.id, 'rocket');
  const l = addParticle(world, x + left[0], y + left[1], 6, 0.6, part.id, 'rocket');
  const r = addParticle(world, x + right[0], y + right[1], 6, 0.6, part.id, 'rocket');
  addConstraint(world, n, l, 1, BREAK_WOOD, 'stick', part.id);
  addConstraint(world, n, r, 1, BREAK_WOOD, 'stick', part.id);
  addConstraint(world, l, r, 1, BREAK_WOOD, 'stick', part.id);
  part.points = [n, l, r];
  part.fuel = ROCKET_FUEL;
  part.lit = false;
  part.angle = angle;
  return part;
}

/** A heavy steel ball: the wrecking ball of the yard. */
export function placeBall(world, x, y) {
  const part = newPart(world, 'ball', []);
  const p = addParticle(world, x, y, BALL_RADIUS, 4, part.id, 'ball');
  part.points = [p];
  return part;
}

/**
 * A spring between two existing particles (drag from one part to another).
 * It pulls gently toward its rest length and stretches far before it snaps.
 */
export function placeSpring(world, aIndex, bIndex) {
  if (aIndex < 0 || bIndex < 0 || aIndex === bIndex) return null;
  const part = newPart(world, 'spring', []);
  addConstraint(world, aIndex, bIndex, 0.55, BREAK_SPRING, 'spring', part.id);
  part.points = [aIndex, bIndex];
  return part;
}

/**
 * A rigid strut between two existing particles: a beam that bolts a part
 * to another part instead of floating free. Used to bolt a chassis block
 * to a wheel hub, so the block rides on its wheel and cannot slide off
 * and jam the cart. Unlike a spring it holds its length exactly.
 */
export function placeStrut(world, aIndex, bIndex) {
  if (aIndex < 0 || bIndex < 0 || aIndex === bIndex) return null;
  const part = newPart(world, 'beam', []);
  addConstraint(world, aIndex, bIndex, 1, BREAK_SPRING, 'stick', part.id);
  part.points = [aIndex, bIndex];
  return part;
}

/** Light every rocket that still has fuel. */
export function lightRockets(world) {
  let lit = 0;
  for (const part of world.parts) {
    if (part.kind === 'rocket' && part.fuel > 0 && !part.lit) {
      part.lit = true;
      lit += 1;
    }
  }
  return lit;
}
