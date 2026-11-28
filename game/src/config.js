// Tumbleworks — tuning numbers and shared constants.
//
// One place for every magic number so the physics, the parts and the
// renderer agree: gravity, the fixed step, tool sizes, challenge targets
// and the palette. Nothing here is read from the network; the game is
// static files only.
export const STEP = 1 / 60;
export const GRAVITY = 1500;
export const AIR_DRAG = 0.999;
export const CONSTRAINT_PASSES = 7;

// Ground layout, as fractions of the canvas so the yard adapts to the
// window (the screenshots are taken at 1280 x 480).
export const GROUND_FRACTION = 0.9; // ground line sits 90% down the canvas
export const PIT_LEFT_FRACTION = 0.44;
export const PIT_RIGHT_FRACTION = 0.60;
export const PIT_DEPTH = 36;
export const FLAG_FRACTION = 0.90;
export const SKY_LINE_HEIGHT = 240; // tower target, pixels above the ground

// Part sizes (pixels).
export const BEAM_MIN = 44;
export const BEAM_MAX = 190;
export const BEAM_DEFAULT = 110;
export const BLOCK_SIZE = 46;
export const WHEEL_RADIUS = 26;
export const BALLOON_RADIUS = 20;
export const BALL_RADIUS = 17;
export const ROCKET_FUEL = 2.6; // seconds of thrust
export const ROCKET_THRUST = 3400;

// Break strain: a stick snaps when stretched past (1 + break) of its rest
// length. Wood gives a little, steel blocks hold longer, string snaps easy.
export const BREAK_WOOD = 0.28;
export const BREAK_BLOCK = 0.22;
export const BREAK_WHEEL = 0.3;
export const BREAK_STRING = 0.5;
export const BREAK_SPRING = 0.9;

// Driving: how hard the wheels push, and how fast a wheel may spin.
export const MOTOR_FORCE = 1500;
export const WHEEL_SPIN = 7.0; // radians per second while driving

export const WIND_FORCE = 420;

// Challenge thresholds.
export const TOWER_TARGET = SKY_LINE_HEIGHT;
export const ROVER_TARGET_FRACTION = FLAG_FRACTION;

export const PALETTE = {
  skyTop: '#7ec8f2',
  skyBottom: '#dff3fd',
  sun: '#ffd94d',
  cloud: '#ffffff',
  hillFar: '#a8d8a0',
  hillNear: '#7cc47a',
  ground: '#8a6b4f',
  groundTop: '#6fae5e',
  dirt: '#6e5238',
  water: '#3f9fd8',
  waterDeep: '#2b7cb8',
  wood: '#b07a3f',
  woodDark: '#8a5a28',
  block: '#e07840',
  blockDark: '#b34d22',
  steel: '#9aa7b5',
  steelDark: '#6d7a88',
  wheel: '#3d4450',
  wheelHub: '#f2b134',
  balloon: '#e84d6f',
  balloonDark: '#b52e4e',
  rocket: '#e8e8ec',
  rocketFin: '#e84d3d',
  flame: '#ffb03a',
  flameCore: '#fff3b0',
  spring: '#7a5fd0',
  ghost: 'rgba(255,255,255,0.55)',
  flag: '#e84d3d',
  line: 'rgba(255,255,255,0.85)',
  text: '#22303c',
};

// Tool order, shown left to right in the toolbar. The key selects it.
export const TOOLS = [
  { id: 'select', label: 'Grab', key: '1', hint: 'Drag parts around' },
  { id: 'beam', label: 'Beam', key: '2', hint: 'Drag from one point to another' },
  { id: 'block', label: 'Block', key: '3', hint: 'Click to drop a block' },
  { id: 'wheel', label: 'Wheel', key: '4', hint: 'Click to add a wheel' },
  { id: 'balloon', label: 'Balloon', key: '5', hint: 'Click to float a balloon' },
  { id: 'rocket', label: 'Rocket', key: '6', hint: 'Click to bolt on a rocket (F to fire)' },
  { id: 'ball', label: 'Ball', key: '7', hint: 'Click to drop a heavy steel ball' },
  { id: 'spring', label: 'Spring', key: '8', hint: 'Drag between two parts' },
  { id: 'erase', label: 'Erase', key: '9', hint: 'Click a part to remove it' },
];
