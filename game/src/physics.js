// Tumbleworks — the verlet physics world.
//
// Everything in the yard is a point mass (a particle) joined by distance
// constraints (sticks and springs). One fixed step does: forces, verlet
// integration, constraint passes, then collisions against the ground
// segments, the walls and other particles. A stick whose strain passes its
// break limit snaps, which is what makes towers collapse instead of
// bending forever.
//
// Particles and constraints live in flat arrays; a part is just a group of
// them, so removing a part is deleting its rows.
import {
  AIR_DRAG,
  BALLOON_RADIUS,
  CONSTRAINT_PASSES,
  FLAG_FRACTION,
  GRAVITY,
  GROUND_FRACTION,
  MOTOR_FORCE,
  PIT_DEPTH,
  PIT_LEFT_FRACTION,
  PIT_RIGHT_FRACTION,
  ROCKET_THRUST,
  STEP,
  WHEEL_SPIN,
  WIND_FORCE,
} from './config.js';

/**
 * A world owns the particles, the constraints, the ground and the per-step
 * forces (wind, quake, driving, rockets). `width` / `height` are canvas
 * pixels; the ground and the pit are derived from them.
 */
export function createWorld(width, height, random) {
  const groundY = Math.round(height * GROUND_FRACTION);
  const pitLeft = Math.round(width * PIT_LEFT_FRACTION);
  const pitRight = Math.round(width * PIT_RIGHT_FRACTION);
  const flagX = Math.round(width * FLAG_FRACTION);

  const world = {
    width,
    height,
    groundY,
    pitLeft,
    pitRight,
    pitBottom: groundY + PIT_DEPTH,
    flagX,
    random,
    particles: [],
    constraints: [],
    parts: [],
    debris: [], // {x, y, vx, vy, life, color, size} — visual only
    wind: 0, // -1, 0, 1 — set by the Wind button
    windStrength: 0,
    driving: 0, // -1, 0, 1 — held arrow keys
    quakeTime: 0, // seconds of shaking left
    time: 0,
    brokenCount: 0,
    onBreak: null, // (x, y) => void — the game hooks sound here
    onThud: null, // (strength) => void
  };

  // Ground as segments: left slab, right slab, pit walls and pit floor.
  // The slabs and the floor are one-sided: they always push up.
  world.ground = [
    { x1: 0, y1: groundY, x2: pitLeft, y2: groundY, nx: 0, ny: -1 },
    { x1: pitRight, y1: groundY, x2: width, y2: groundY, nx: 0, ny: -1 },
    { x1: pitLeft, y1: groundY, x2: pitLeft, y2: world.pitBottom },
    { x1: pitRight, y1: groundY, x2: pitRight, y2: world.pitBottom },
    { x1: pitLeft, y1: world.pitBottom, x2: pitRight, y2: world.pitBottom, nx: 0, ny: -1 },
  ];

  return world;
}

/** Resize the yard (the window changed): ground and pit move with it. */
export function resizeWorld(world, width, height) {
  world.width = width;
  world.height = height;
  world.groundY = Math.round(height * GROUND_FRACTION);
  world.pitLeft = Math.round(width * PIT_LEFT_FRACTION);
  world.pitRight = Math.round(width * PIT_RIGHT_FRACTION);
  world.pitBottom = world.groundY + PIT_DEPTH;
  world.flagX = Math.round(width * FLAG_FRACTION);
  world.ground = [
    { x1: 0, y1: world.groundY, x2: world.pitLeft, y2: world.groundY, nx: 0, ny: -1 },
    { x1: world.pitRight, y1: world.groundY, x2: width, y2: world.groundY, nx: 0, ny: -1 },
    { x1: world.pitLeft, y1: world.groundY, x2: world.pitLeft, y2: world.pitBottom },
    { x1: world.pitRight, y1: world.groundY, x2: world.pitRight, y2: world.pitBottom },
    { x1: world.pitLeft, y1: world.pitBottom, x2: world.pitRight, y2: world.pitBottom, nx: 0, ny: -1 },
  ];
}

/** Add a particle; returns its index. `mass` 0 pins it in place. */
export function addParticle(world, x, y, radius, mass, partId, kind) {
  const index = world.particles.length;
  world.particles.push({
    x, y, ox: x, oy: y,
    im: mass > 0 ? 1 / mass : 0,
    r: radius, part: partId, kind: kind ?? 'dot',
  });
  return index;
}

/** Add a distance constraint; returns its index. */
export function addConstraint(world, a, b, stiffness, breakAt, type, partId) {
  const pa = world.particles[a];
  const pb = world.particles[b];
  const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  const index = world.constraints.length;
  world.constraints.push({
    a, b, rest, k: stiffness,
    breakAt: breakAt ?? Infinity,
    type: type ?? 'stick', part: partId, alive: true,
  });
  return index;
}

/** Remove every particle and constraint of a part, and the part itself. */
export function removePart(world, partId) {
  const part = world.parts.find((p) => p.id === partId);
  if (!part) return false;
  world.constraints = world.constraints.filter((c) => c.part !== partId);
  const gone = new Set(part.points);
  const oldParticles = world.particles;
  world.particles = oldParticles.filter((_, i) => !gone.has(i));
  // Constraints kept their old endpoints: re-point them by identity.
  const newIndex = new Map();
  world.particles.forEach((p, i) => newIndex.set(p, i));
  for (const c of world.constraints) {
    c.a = newIndex.get(oldParticles[c.a]);
    c.b = newIndex.get(oldParticles[c.b]);
  }
  world.parts = world.parts.filter((p) => p.id !== partId);
  return true;
}

/** The nearest particle within `maxDist` of (x, y), or -1. */
export function nearestParticle(world, x, y, maxDist) {
  let best = -1;
  let bestDist = maxDist;
  for (let i = 0; i < world.particles.length; i += 1) {
    const p = world.particles[i];
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** The part that owns a particle index, or null. */
export function partOf(world, particleIndex) {
  const p = world.particles[particleIndex];
  if (!p) return null;
  return world.parts.find((part) => part.id === p.part) ?? null;
}

/** Shake the yard for `seconds` (the Quake button). */
export function quake(world, seconds) {
  world.quakeTime = Math.max(world.quakeTime, seconds);
}

function applyForces(world, dt) {
  const dt2 = dt * dt;
  for (const p of world.particles) {
    if (p.im === 0) continue;
    let ax = 0;
    let ay = GRAVITY;
    if (world.wind !== 0) {
      // Wind pushes light things hardest: balloons most, beams some.
      const sail = p.kind === 'balloon' ? 2.2 : p.kind === 'beam' ? 0.5 : 0.2;
      ax += world.wind * world.windStrength * WIND_FORCE * sail * p.im;
    }
    if (world.quakeTime > 0) {
      // The shake hits the base hardest and fades with height (the ground
      // drags the base while the top lags), so the layers feel shear and
      // snap. Shaking every particle alike would move the whole tower as
      // one and break nothing.
      const depth = Math.max(0, 1 - (world.groundY - p.y) / 160);
      ax += Math.sin(world.time * 14) * 6000 * (0.4 + world.random()) * depth;
    }
    if (p.kind === 'balloon') {
      // Lift beats gravity, with a gentle wobble so balloons drift.
      ay -= 2350;
      ax += Math.sin(world.time * 1.7 + p.x * 0.01) * 60;
    }
    p.ax = ax;
    p.ay = ay;
    p._dt2 = dt2;
  }

  // Rockets: thrust along the nose while they still have fuel.
  for (const part of world.parts) {
    if (part.kind !== 'rocket' || part.fuel <= 0 || !part.lit) continue;
    part.fuel -= dt;
    const nose = world.particles[part.points[0]];
    const base = world.particles[part.points[1]];
    if (!nose || !base) continue;
    const dx = nose.x - base.x;
    const dy = nose.y - base.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = (dx / len) * ROCKET_THRUST;
    const ty = (dy / len) * ROCKET_THRUST;
    for (const idx of part.points) {
      const p = world.particles[idx];
      if (p && p.im > 0) {
        p.ax = (p.ax ?? 0) + tx;
        p.ay = (p.ay ?? 0) + ty;
      }
    }
    // Flame and smoke, visual only.
    const mx = (world.particles[part.points[1]].x + world.particles[part.points[2]].x) / 2;
    const my = (world.particles[part.points[1]].y + world.particles[part.points[2]].y) / 2;
    spawnDebris(world, mx, my, -tx * 0.02, -ty * 0.02, '#ffb03a', 5, 0.35);
    if (world.random() < 0.5) spawnDebris(world, mx, my, -tx * 0.01, -ty * 0.01, '#c9ced6', 7, 0.6);
    if (part.fuel <= 0) part.lit = false;
  }

  // Wheel motors: spin the rim around the hub while a direction is held.
  // The old positions turn with the new ones, so the spin adds no
  // velocity of its own: the hub's push and the ground's grip do the
  // rolling, and the spokes never see a runaway yank.
  if (world.driving !== 0) {
    const spin = world.driving * WHEEL_SPIN * dt;
    for (const part of world.parts) {
      if (part.kind !== 'wheel') continue;
      const hub = world.particles[part.hub];
      if (!hub) continue;
      for (const idx of part.rim) {
        const p = world.particles[idx];
        if (!p) continue;
        const dx = p.x - hub.x;
        const dy = p.y - hub.y;
        const odx = p.ox - hub.x;
        const ody = p.oy - hub.y;
        const cos = Math.cos(spin);
        const sin = Math.sin(spin);
        p.x = hub.x + dx * cos - dy * sin;
        p.y = hub.y + dx * sin + dy * cos;
        p.ox = hub.x + odx * cos - ody * sin;
        p.oy = hub.y + odx * sin + ody * cos;
      }
      // A push in the driving direction so the cart actually rolls.
      hub.ax = (hub.ax ?? 0) + world.driving * MOTOR_FORCE * hub.im;
    }
  }
}

function integrate(world, dt) {
  const dt2 = dt * dt;
  for (const p of world.particles) {
    if (p.im === 0) continue;
    const nx = p.x + (p.x - p.ox) * AIR_DRAG + (p.ax ?? 0) * dt2;
    const ny = p.y + (p.y - p.oy) * AIR_DRAG + (p.ay ?? 0) * dt2;
    p.ox = p.x;
    p.oy = p.y;
    p.x = nx;
    p.y = ny;
    p.ax = 0;
    p.ay = 0;
  }
}

function solveConstraints(world) {
  for (let pass = 0; pass < CONSTRAINT_PASSES; pass += 1) {
    for (const c of world.constraints) {
      if (!c.alive) continue;
      const a = world.particles[c.a];
      const b = world.particles[c.b];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const strain = (dist - c.rest) / c.rest;
      // A stick snaps when stretched past its limit. Compression never
      // snaps it: a beam pushed together buckles, it does not break.
      if (pass === 0 && c.breakAt !== Infinity && strain > c.breakAt) {
        c.alive = false;
        world.brokenCount += 1;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        spawnDebris(world, mx, my, 0, -40, '#8a5a28', 4, 0.5);
        spawnDebris(world, mx, my, 0, -30, '#e8dcc0', 3, 0.4);
        if (world.onBreak) world.onBreak(mx, my);
        continue;
      }
      const diff = (dist - c.rest) / dist;
      const totalIm = a.im + b.im;
      if (totalIm === 0) continue;
      const k = c.type === 'spring' ? c.k * 0.35 : c.k;
      const offX = dx * diff * k;
      const offY = dy * diff * k;
      a.x += offX * (a.im / totalIm);
      a.y += offY * (a.im / totalIm);
      b.x -= offX * (b.im / totalIm);
      b.y -= offY * (b.im / totalIm);
    }
  }
  // Drop dead constraints so the arrays stay short.
  if (world.constraints.some((c) => !c.alive)) {
    world.constraints = world.constraints.filter((c) => c.alive);
  }
}

function collideSegment(world, p, seg, extraRadius, pushFraction, endSkip) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((p.x - seg.x1) * dx + (p.y - seg.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  // Near an endpoint the particle-particle contact owns the push: firing
  // the segment push too would shove the part twice as hard as it should.
  if (endSkip !== undefined && (t < endSkip || t > 1 - endSkip)) return 0;
  const cx = seg.x1 + dx * t;
  const cy = seg.y1 + dy * t;
  const radius = p.r + (extraRadius ?? 0);
  // Current distance decides whether there is a contact at all.
  const curDist = Math.hypot(p.x - cx, p.y - cy);
  if (curDist >= radius) return 0;
  // The push direction: a one-sided surface (the ground) always pushes
  // up out of itself; a beam pushes back toward the side the particle
  // came from, so a block settling onto a beam is pushed back up, not
  // through it.
  let nx;
  let ny;
  let dist;
  if (seg.nx !== undefined) {
    nx = seg.nx;
    ny = seg.ny;
    dist = 1;
  } else {
    nx = p.ox - cx;
    ny = p.oy - cy;
    dist = Math.hypot(nx, ny);
    if (dist < 0.0001) {
      // The old spot sits exactly on the line (a part placed in contact):
      // fall back to where the particle came from — opposite its velocity.
      const vx = p.x - p.ox;
      const vy = p.y - p.oy;
      const speed = Math.hypot(vx, vy);
      if (speed > 0.0001) {
        nx = -vx / speed;
        ny = -vy / speed;
      } else {
        nx = 0;
        ny = -1;
      }
      dist = 1;
    }
    nx /= dist;
    ny /= dist;
  }
  // Ease out of the surface instead of jumping clear in one step: a
  // particle placed exactly on a beam starts 11 px deep, and shoving it
  // out at once would yank its sticks past their breaking strain. The
  // ground pushes whole (a block placed on it only ever starts 6 px in).
  const push = (radius - curDist) * (pushFraction ?? 0.35);
  p.x += nx * push;
  p.y += ny * push;
  // Scrub the normal speed (the surface stops the fall) and a little
  // tangential speed: friction. The particle then rests instead of
  // ramming the ground again on the next step. A hard hit keeps some of
  // its speed as a bounce, so a wrecking ball still wrecks: only a gentle
  // touch is stopped dead.
  const vx = p.x - p.ox;
  const vy = p.y - p.oy;
  const vn = vx * nx + vy * ny;
  const tx = -ny;
  const ty = nx;
  const vt = vx * tx + vy * ty;
  const damp = 0.12;
  const rebound = vn < -2 ? -vn * 0.45 : 0;
  p.ox = p.x - (rebound * nx + vt * (1 - damp) * tx);
  p.oy = p.y - (rebound * ny + vt * (1 - damp) * ty);
  return Math.abs(vn);
}

/** The centre of a part, as the average of its particles. */
function centroid(world, partId) {
  const part = world.parts.find((p) => p.id === partId);
  let x = 0;
  let y = 0;
  let n = 0;
  if (part) {
    for (const idx of part.points) {
      const p = world.particles[idx];
      if (!p) continue;
      x += p.x;
      y += p.y;
      n += 1;
    }
  }
  if (n === 0) return { x: 0, y: 0 };
  return { x: x / n, y: y / n };
}

function collide(world) {
  let loudest = 0;
  for (const p of world.particles) {
    if (p.im === 0) continue;
    // Walls and ceiling.
    if (p.x < p.r) { p.x = p.r; }
    if (p.x > world.width - p.r) { p.x = world.width - p.r; }
    if (p.y < p.r) { p.y = p.r; }
    if (p.y > world.height - p.r) {
      p.y = world.height - p.r;
    }
    for (const seg of world.ground) {
      const hit = collideSegment(world, p, seg, 0, 1);
      if (hit > loudest) loudest = hit;
    }
    // Sticks are solid: a particle rests on a beam's length, not just on
    // its two end points, so a block can sit on a beam mid-span. A part
    // never collides with its own sticks.
    for (const c of world.constraints) {
      if (!c.alive || c.part === p.part) continue;
      const a = world.particles[c.a];
      const b = world.particles[c.b];
      if (!a || !b) continue;
      const hit = collideSegment(world, p, { x1: a.x, y1: a.y, x2: b.x, y2: b.y }, 4, 0.35, 0.12);
      if (hit > loudest) loudest = hit;
    }
  }
  // Particle against particle: soft circles, split by inverse mass. The
  // push is capped by the overlap itself: two particles that land exactly
  // on top of each other separate by their radii, never by a division
  // through a near-zero distance. Only a fifth of the overlap is pushed
  // out positionally per step, and the approaching velocity is removed:
  // a full positional shove fights the constraint solver, which pulls
  // the particles straight back and ratchets a stack down through itself.
  const ps = world.particles;
  for (let i = 0; i < ps.length; i += 1) {
    const a = ps[i];
    for (let j = i + 1; j < ps.length; j += 1) {
      const b = ps[j];
      if (a.part === b.part) continue;
      const minDist = a.r + b.r;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = Math.hypot(dx, dy);
      if (dist >= minDist) continue;
      if (dist < 2) {
        // Nearly coincident: the direction between the two spots is
        // numerical noise, so take the line between the two parts'
        // centres instead — the upper part goes up, the lower goes down,
        // never the other way round.
        const ca = centroid(world, a.part);
        const cb = centroid(world, b.part);
        let cx = cb.x - ca.x;
        let cy = cb.y - ca.y;
        const cl = Math.hypot(cx, cy);
        if (cl > 0.001) {
          dx = cx / cl;
          dy = cy / cl;
        } else {
          dx = 0;
          dy = -1;
        }
      } else {
        dx /= dist;
        dy /= dist;
      }
      const totalIm = a.im + b.im;
      if (totalIm === 0) continue;
      const overlap = (minDist - dist) * 0.5;
      // Move the old positions along too: a pure positional correction
      // that adds no velocity, so the separation never yanks a stick
      // past its breaking strain in a single step.
      const pushA = overlap * 0.2 * (a.im / totalIm) * 2;
      const pushB = overlap * 0.2 * (b.im / totalIm) * 2;
      a.x -= dx * pushA;
      a.y -= dy * pushA;
      a.ox -= dx * pushA;
      a.oy -= dy * pushA;
      b.x += dx * pushB;
      b.y += dy * pushB;
      b.ox += dx * pushB;
      b.oy += dy * pushB;
      // Take out the velocity that is driving them together, split by
      // inverse mass, so resting contact holds instead of bouncing. A
      // hard hit keeps nearly half its speed, so a wrecking ball still
      // wrecks: only a gentle touch is stopped dead.
      const rvx = (b.x - b.ox) - (a.x - a.ox);
      const rvy = (b.y - b.oy) - (a.y - a.oy);
      const rvn = rvx * dx + rvy * dy;
      if (rvn < 0) {
        const remove = -rvn * (rvn < -2 ? 0.55 : 1);
        a.ox += dx * remove * (a.im / totalIm);
        a.oy += dy * remove * (a.im / totalIm);
        b.ox -= dx * remove * (b.im / totalIm);
        b.oy -= dy * remove * (b.im / totalIm);
      }
      // Grip: rub out a quarter of the relative sliding speed, so a stack
      // of blocks holds its place instead of skating off.
      const tvx = -dy;
      const tvy = dx;
      const rvt = rvx * tvx + rvy * tvy;
      const grip = rvt * 0.25;
      a.ox += tvx * grip * (a.im / totalIm);
      a.oy += tvy * grip * (a.im / totalIm);
      b.ox -= tvx * grip * (b.im / totalIm);
      b.oy -= tvy * grip * (b.im / totalIm);
    }
  }
  if (loudest > 260 && world.onThud) world.onThud(loudest);
}

/** One fixed step of the whole yard. */
export function stepWorld(world, dt) {
  world.time += dt;
  if (world.quakeTime > 0) world.quakeTime -= dt;
  if (world.wind !== 0) {
    world.windStrength = Math.min(1, world.windStrength + dt * 0.8);
  } else {
    world.windStrength = Math.max(0, world.windStrength - dt * 1.5);
  }
  applyForces(world, dt);
  integrate(world, dt);
  solveConstraints(world);
  collide(world);
  // Debris ages out.
  for (let i = world.debris.length - 1; i >= 0; i -= 1) {
    const d = world.debris[i];
    d.life -= dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vy += 900 * dt;
    if (d.life <= 0) world.debris.splice(i, 1);
  }
  // Balloons that drift off the top pop and vanish.
  for (let i = world.parts.length - 1; i >= 0; i -= 1) {
    const part = world.parts[i];
    if (part.kind !== 'balloon') continue;
    const p = world.particles[part.points[0]];
    if (p && p.y < -40) {
      spawnDebris(world, p.x, 10, 0, 0, '#e84d6f', 6, 0.5);
      removePart(world, part.id);
    }
  }
}

/** Visual-only puff of debris. */
export function spawnDebris(world, x, y, vx, vy, color, size, life) {
  if (world.debris.length > 220) return;
  world.debris.push({
    x, y,
    vx: vx + (world.random() - 0.5) * 120,
    vy: vy + (world.random() - 0.5) * 120,
    color, size, life,
  });
}

/** How the challenges stand right now: height, span, rover distance. */
export function challengeState(world) {
  let top = world.groundY;
  let roverX = 0;
  let bridge = false;
  for (const p of world.particles) {
    // A balloon drifting to the ceiling is not a tower: only solid parts
    // count toward the height.
    if (p.kind !== 'balloon' && p.y < top) top = p.y;
    if (p.kind === 'wheel-hub' && p.x > roverX) roverX = p.x;
  }
  for (const c of world.constraints) {
    const a = world.particles[c.a];
    const b = world.particles[c.b];
    if (!a || !b) continue;
    if ((a.x < world.pitLeft && b.x > world.pitRight) || (b.x < world.pitLeft && a.x > world.pitRight)) {
      if (a.y < world.groundY - 4 && b.y < world.groundY - 4) bridge = true;
    }
  }
  return {
    height: Math.max(0, Math.round(world.groundY - top)),
    rover: Math.max(0, Math.round(roverX)),
    bridge,
    parts: world.parts.length,
    broken: world.brokenCount,
  };
}
