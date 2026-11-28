// Tumbleworks — boot and the one loop.
//
// The game moves between a title screen and play. In play the loop reads
// input every frame, advances the world in fixed 1/60 s steps and paints
// what is there, and the side panel shows the challenges live.
//
// ?shot=build|collapse|rover|bridge (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot — the same code path the player sees, frozen mid-game.
import { STEP, TOWER_TARGET } from './config.js';
import { createRandom } from './random.js';
import { challengeState, createWorld, nearestParticle, partOf, quake, removePart, resizeWorld, stepWorld } from './physics.js';
import { lightRockets, placeBall, placeBalloon, placeBeam, placeBlock, placeRocket, placeSpring, placeWheel } from './parts.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const random = createRandom(seed);

const canvas = document.getElementById('game');
const stage = document.getElementById('stage');
const audio = createAudio();
const BEST_KEY = 'tumbleworks-best';

function sizeCanvas() {
  const rect = stage.getBoundingClientRect();
  canvas.width = Math.max(320, Math.floor(rect.width));
  canvas.height = Math.max(240, Math.floor(rect.height));
}

sizeCanvas();
const world = createWorld(canvas.width, canvas.height, random);
world.onBreak = () => audio.crack();
world.onThud = (strength) => audio.thud(strength);
const renderer = createRenderer(canvas, random);

let paused = false;
let grabbed = -1;
let grabPoint = null;
let done = new Set();
let best = 0;
try {
  best = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
} catch {
  best = 0;
}

const $ = (id) => document.getElementById(id);

function showToast(text) {
  const toast = $('toast');
  toast.textContent = text;
  toast.classList.add('show');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2200);
}

function scoreOf(state) {
  return state.height + Math.round(state.rover * 0.5) + (state.bridge ? 150 : 0);
}

function refreshPanel() {
  const state = challengeState(world);
  const score = scoreOf(state);
  $('stat-height').textContent = `${state.height} px`;
  $('stat-rover').textContent = `${state.rover} px`;
  $('stat-parts').textContent = String(state.parts);
  $('stat-score').textContent = String(score);
  $('stat-best').textContent = String(Math.max(best, score));
  const towerDone = state.height >= TOWER_TARGET;
  const roverDone = state.rover >= world.flagX - 10;
  setChallenge('tower', towerDone, `${Math.min(state.height, TOWER_TARGET)} / ${TOWER_TARGET} px`);
  setChallenge('bridge', state.bridge, state.bridge ? 'spanning the river' : 'no span yet');
  setChallenge('rover', roverDone, roverDone ? 'flag reached!' : `${state.rover} / ${world.flagX} px`);
  if (score > best) {
    best = score;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch {
      // Storage can be off: the best then lasts this visit only.
    }
  }
  for (const [key, isDone, label] of [
    ['tower', towerDone, 'Tower touched the sky line!'],
    ['bridge', state.bridge, 'Bridge spans the river!'],
    ['rover', roverDone, 'Rover reached the flag!'],
  ]) {
    if (isDone && !done.has(key)) {
      done.add(key);
      audio.chime();
      showToast(label);
    }
  }
}

function setChallenge(id, isDone, progress) {
  const row = $(`challenge-${id}`);
  row.classList.toggle('done', isDone);
  row.querySelector('.mark').textContent = isDone ? '✓' : '○';
  row.querySelector('.progress').textContent = progress;
}

function place(tool, x, y, angle) {
  let part = null;
  if (tool === 'block') part = placeBlock(world, x, y, angle);
  else if (tool === 'wheel') part = placeWheel(world, x, y);
  else if (tool === 'balloon') part = placeBalloon(world, x, y);
  else if (tool === 'rocket') part = placeRocket(world, x, y, angle);
  else if (tool === 'ball') part = placeBall(world, x, y);
  if (part) audio.click();
}

const input = createInput(canvas, {
  unlockAudio: () => audio.unlock(),
  onTool: (id) => {
    for (const button of document.querySelectorAll('[data-tool]')) {
      button.classList.toggle('active', button.dataset.tool === id);
    }
    const hint = document.querySelector(`[data-tool="${id}"]`)?.dataset.hint;
    if (hint) $('hint').textContent = hint;
  },
  place,
  placeBeam: (x0, y0, x1, y1) => {
    const part = placeBeam(world, x0, y0, x1, y1);
    if (part) audio.click();
  },
  placeSpring: (x0, y0, x1, y1) => {
    const a = nearestParticle(world, x0, y0, 44);
    const b = nearestParticle(world, x1, y1, 44);
    if (a < 0 || b < 0 || a === b) {
      showToast('Spring needs two parts — drag from one part to another.');
      return;
    }
    if (placeSpring(world, a, b)) audio.click();
  },
  grab: (x, y) => {
    const index = nearestParticle(world, x, y, 30);
    if (index >= 0) {
      grabbed = index;
      grabPoint = { x, y };
    }
    return index;
  },
  dragTo: (x, y) => {
    grabPoint = { x, y };
  },
  release: () => {
    grabbed = -1;
    grabPoint = null;
  },
  erase: (x, y) => {
    const index = nearestParticle(world, x, y, 34);
    if (index < 0) return;
    const part = partOf(world, index);
    if (part && removePart(world, part.id)) audio.pop();
  },
  togglePause: () => {
    paused = !paused;
  },
  fire: () => {
    if (lightRockets(world) > 0) audio.whoosh();
    else showToast('No rockets to fire — place one first (tool 6).');
  },
  quake: () => {
    quake(world, 1.2);
    audio.thud(900);
    showToast('Quake!');
  },
  toggleWind: () => {
    world.wind = world.wind === 0 ? 1 : 0;
    $('wind-btn').classList.toggle('active', world.wind !== 0);
    showToast(world.wind !== 0 ? 'Wind is blowing →' : 'Wind died down.');
  },
  clear: () => {
    world.particles = [];
    world.constraints = [];
    world.parts = [];
    world.debris = [];
    world.brokenCount = 0;
    done = new Set();
    showToast('Yard cleared.');
  },
});

for (const button of document.querySelectorAll('[data-tool]')) {
  button.addEventListener('click', () => {
    audio.unlock();
    input.setTool(button.dataset.tool);
  });
}
$('pause-btn').addEventListener('click', () => {
  paused = !paused;
});
$('quake-btn').addEventListener('click', () => {
  quake(world, 1.2);
  audio.thud(900);
  showToast('Quake!');
});
$('wind-btn').addEventListener('click', () => {
  world.wind = world.wind === 0 ? 1 : 0;
  $('wind-btn').classList.toggle('active', world.wind !== 0);
});
$('clear-btn').addEventListener('click', () => {
  world.particles = [];
  world.constraints = [];
  world.parts = [];
  world.debris = [];
  world.brokenCount = 0;
  done = new Set();
  showToast('Yard cleared.');
});
$('sound-btn').addEventListener('click', () => {
  audio.enabled = !audio.enabled;
  $('sound-btn').classList.toggle('active', audio.enabled);
  $('sound-btn').textContent = audio.enabled ? 'Sound on' : 'Sound off';
});
$('help-btn').addEventListener('click', () => {
  $('title').classList.remove('hidden');
});

$('start-btn').addEventListener('click', () => {
  audio.unlock();
  $('title').classList.add('hidden');
  paused = false;
});

window.addEventListener('resize', () => {
  sizeCanvas();
  resizeWorld(world, canvas.width, canvas.height);
});

// ---- screenshot mode: stage, paint twice, signal readiness ----
if (shotName) {
  paused = false;
  $('title').classList.add('hidden');
  const scene = stageShot(shotName, world);
  const shotTools = { build: 'beam', collapse: 'beam', rover: 'wheel', bridge: 'beam' };
  input.setTool(shotTools[shotName] ?? 'beam');
  $('hint').textContent = scene.note;
  refreshPanel();
  let painted = 0;
  const paint = () => {
    renderer.draw(world, input, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  // ---- live game ----
  input.setTool('select');
  let accumulator = 0;
  let last = performance.now();
  let panelTimer = 0;
  const MAX_FRAME = 0.25;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (!paused) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        if (grabbed >= 0 && grabPoint) {
          const p = world.particles[grabbed];
          if (p) {
            p.x += (grabPoint.x - p.x) * 0.5;
            p.y += (grabPoint.y - p.y) * 0.5;
            p.ox = p.x;
            p.oy = p.y;
          } else {
            grabbed = -1;
          }
        }
        world.driving = input.driving;
        stepWorld(world, STEP);
        accumulator -= STEP;
      }
    }
    renderer.draw(world, input, paused);
    panelTimer += elapsed;
    if (panelTimer > 0.2) {
      panelTimer = 0;
      refreshPanel();
    }
  }
  requestAnimationFrame(frame);
}
