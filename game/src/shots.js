// Tumbleworks — the staged screenshot scenes behind ?shot=NAME.
//
// Each scene plays the real rules forward from a fresh world for a fixed
// number of fixed steps, steered by a tiny script (build this, drive that
// way, quake now), so the frame is what a short game really looks like and
// the same seed always gives the same frame. The game loop paints the
// staged world twice and sets window.__shotReady for the screenshot tool.
import { STEP } from './config.js';
import { quake, stepWorld } from './physics.js';
import { lightRockets, placeBall, placeBalloon, placeBeam, placeBlock, placeRocket, placeStrut, placeWheel } from './parts.js';

const SAMPLE = STEP;

/** Step the world forward `seconds` at the fixed step. */
function runFor(world, seconds, drive) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    world.driving = drive ?? 0;
    stepWorld(world, SAMPLE);
  }
  world.driving = 0;
}

/**
 * A pyramid of blocks on the left bank: six wide at the base, one at the
 * top, each row centred on the seams below it so every block is carried
 * by two blocks underneath. A wide base and a low centre keep it standing
 * on its own; the quake is what brings it down.
 */
function buildTower(world) {
  const gy = world.groundY;
  const cx = Math.round(world.width * 0.26);
  const rows = [6, 5, 4, 3, 2, 1];
  rows.forEach((count, row) => {
    const y = gy - 24 - row * 46;
    for (let k = 0; k < count; k += 1) {
      const x = cx + (k - (count - 1) / 2) * 46;
      placeBlock(world, x, y, 0);
    }
  });
  // A balloon floats free well clear of the pyramid, drifting skyward.
  placeBalloon(world, cx + 230, gy - 230);
  // A steel ball resting by the base, ready to roll.
  placeBall(world, cx - 200, gy - 18);
  // A spare beam leaning on the base.
  placeBeam(world, cx - 180, gy - 4, cx - 140, gy - 70);
}

/**
 * A narrow column on the left bank, built for the collapse scene: two
 * blocks at the base, then one block a layer all the way up. It stands
 * just long enough to be photographed falling — the quake and a steel
 * ball from above finish it.
 */
function buildCollapseTower(world) {
  const gy = world.groundY;
  const x = Math.round(world.width * 0.24);
  placeBlock(world, x, gy - 24, 0);
  placeBlock(world, x + 48, gy - 24, 0);
  placeBeam(world, x - 24, gy - 47, x + 74, gy - 47);
  for (let row = 1; row <= 5; row += 1) {
    placeBlock(world, x + 24, gy - 24 - row * 46, 0);
    if (row < 5) placeBeam(world, x - 2, gy - 47 - row * 46, x + 50, gy - 47 - row * 46);
  }
  placeBalloon(world, x + 200, gy - 230);
  placeBall(world, x - 90, gy - 18);
  placeBeam(world, x - 70, gy - 4, x - 30, gy - 70);
}

/** A cart: a two-block chassis on two wheels, with a rocket on top. The
 * chassis is bolted to the wheel hubs with rigid struts, so the blocks
 * ride on their wheels instead of sliding off and jamming the cart. */
function buildRover(world) {
  const gy = world.groundY;
  const x = Math.round(world.width * 0.28);
  const wheelA = placeWheel(world, x, gy - 26);
  const wheelB = placeWheel(world, x + 96, gy - 26);
  const blockA = placeBlock(world, x + 26, gy - 76, 0);
  const blockB = placeBlock(world, x + 70, gy - 76, 0);
  placeBeam(world, x + 2, gy - 102, x + 94, gy - 102);
  placeRocket(world, x + 48, gy - 138, 0.1);
  // Struts: each hub bolted to the two bottom corners of the block
  // above it (corners 2 and 3 are the bottom ones).
  placeStrut(world, wheelA.hub, blockA.points[3]);
  placeStrut(world, wheelA.hub, blockA.points[2]);
  placeStrut(world, wheelB.hub, blockB.points[3]);
  placeStrut(world, wheelB.hub, blockB.points[2]);
}

/** Beams chained across the river, with a ball rolling over them. */
function buildBridge(world) {
  const { pitLeft, pitRight, groundY } = world;
  const span = pitRight - pitLeft;
  const y = groundY - 26;
  // A low deck of beams, each overlapping the next, plus a handrail beam.
  // The deck beams are strut-bolted end to end, so the deck is one chain
  // that carries tension instead of loose planks sagging into the water;
  // the handrail is bolted to the deck ends, making a little truss.
  const n = 6;
  const deck = [];
  for (let i = 0; i < n; i += 1) {
    const x0 = pitLeft - 30 + (span / n) * i;
    const x1 = pitLeft - 30 + (span / n) * (i + 1) + 16;
    deck.push(placeBeam(world, x0, y, x1, y - 2));
  }
  for (let i = 0; i < n - 1; i += 1) {
    placeStrut(world, deck[i].points[1], deck[i + 1].points[0]);
  }
  const rail = placeBeam(world, pitLeft - 34, y - 44, pitRight + 34, y - 44);
  placeStrut(world, rail.points[0], deck[0].points[0]);
  placeStrut(world, rail.points[1], deck[n - 1].points[1]);
  // The ball, mid-roll on the deck.
  placeBall(world, pitLeft + 30, y - 30);
  // A wheel waiting on the far bank, and a balloon over the flag.
  placeWheel(world, pitRight + 70, groundY - 26);
  placeBalloon(world, world.flagX - 40, groundY - 190);
}

/**
 * Stage the named scene and return the note the HUD shows with it.
 * Unknown names stage the build scene.
 */
export function stageShot(name, world) {
  // Fresh world, same seed every time: clear whatever was there.
  world.particles = [];
  world.constraints = [];
  world.parts = [];
  world.debris = [];
  world.time = 0;
  world.brokenCount = 0;
  world.quakeTime = 0;
  world.wind = 0;
  world.windStrength = 0;

  if (name === 'collapse') {
    buildCollapseTower(world);
    runFor(world, 0.7);
    const cx = Math.round(world.width * 0.24) + 24;
    placeBall(world, cx - 30, 30);
    quake(world, 1.6);
    runFor(world, 1.5);
    return { note: 'Quake! The column is coming down.' };
  }
  if (name === 'rover') {
    buildRover(world);
    runFor(world, 1.6, 1);
    lightRockets(world);
    runFor(world, 1.3, 1);
    return { note: 'Full throttle — and the rocket lit!' };
  }
  if (name === 'bridge') {
    buildBridge(world);
    runFor(world, 2.2);
    return { note: 'The bridge holds. The ball rolls across.' };
  }
  // 'build' and anything else.
  buildTower(world);
  runFor(world, 2.4);
  return { note: 'Pyramid rising — six wide at the base.' };
}
