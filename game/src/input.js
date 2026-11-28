// Tumbleworks — keyboard and mouse input.
//
// The toolbar buttons set the tool; this module owns the pointer instead:
// where it is on the canvas, what drag is in progress, which keys are held
// (driving, firing, quake) and the current placement angle (R rotates).
// The game loop reads this state; the module calls back into the game for
// placement, grabbing and erasing so this file never touches the world.
import { BEAM_MAX, BEAM_MIN, TOOLS } from './config.js';

export function createInput(canvas, hooks) {
  const input = {
    tool: 'select',
    angle: 0, // placement angle, radians; R steps it 15 degrees
    mouse: { x: 0, y: 0, down: false },
    drag: null, // {kind, x0, y0, particle} while a drag runs
    driving: 0, // -1 left, 0 none, 1 right — from A/D or arrow keys
    keys: new Set(),
  };

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function setTool(id) {
    if (!TOOLS.some((t) => t.id === id)) return;
    input.tool = id;
    input.drag = null;
    if (hooks.onTool) hooks.onTool(id);
  }
  input.setTool = setTool;

  canvas.addEventListener('pointerdown', (event) => {
    hooks.unlockAudio?.();
    const p = canvasPoint(event);
    input.mouse = { x: p.x, y: p.y, down: true };
    canvas.setPointerCapture(event.pointerId);
    if (input.tool === 'beam' || input.tool === 'spring') {
      input.drag = { kind: input.tool, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    } else if (input.tool === 'select') {
      const grabbed = hooks.grab?.(p.x, p.y);
      if (grabbed >= 0) input.drag = { kind: 'grab', particle: grabbed };
    } else if (input.tool === 'erase') {
      hooks.erase?.(p.x, p.y);
    } else {
      hooks.place?.(input.tool, p.x, p.y, input.angle);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = canvasPoint(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    if (input.drag && (input.drag.kind === 'beam' || input.drag.kind === 'spring')) {
      input.drag.x1 = p.x;
      input.drag.y1 = p.y;
    }
    if (input.drag?.kind === 'grab') hooks.dragTo?.(p.x, p.y);
  });

  function endDrag(event) {
    if (!input.drag) {
      input.mouse.down = false;
      return;
    }
    const drag = input.drag;
    input.drag = null;
    input.mouse.down = false;
    if (drag.kind === 'beam') {
      const len = Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0);
      if (len >= BEAM_MIN) hooks.placeBeam?.(drag.x0, drag.y0, drag.x1, drag.y1);
      else hooks.place?.('beam', drag.x0, drag.y0, input.angle);
    } else if (drag.kind === 'spring') {
      hooks.placeSpring?.(drag.x0, drag.y0, drag.x1, drag.y1);
    } else if (drag.kind === 'grab') {
      hooks.release?.();
    }
    void event;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    const tool = TOOLS.find((t) => t.key === key);
    if (tool) {
      setTool(tool.id);
      return;
    }
    input.keys.add(key);
    if (key === ' ') {
      event.preventDefault();
      hooks.togglePause?.();
    } else if (key === 'r') {
      input.angle += Math.PI / 12;
    } else if (key === 'f') {
      hooks.fire?.();
    } else if (key === 'q') {
      hooks.quake?.();
    } else if (key === 'w') {
      hooks.toggleWind?.();
    } else if (key === 'delete' || key === 'backspace') {
      hooks.clear?.();
    }
    updateDriving();
  });

  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key.toLowerCase());
    updateDriving();
  });

  function updateDriving() {
    const left = input.keys.has('a') || input.keys.has('arrowleft');
    const right = input.keys.has('d') || input.keys.has('arrowright');
    input.driving = right ? 1 : left ? -1 : 0;
  }

  return input;
}

/** Beam drag preview: clamp the length so the ghost never overreaches. */
export function clampBeam(x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const clamped = Math.min(BEAM_MAX, Math.max(BEAM_MIN, len));
  return { x1: x0 + (dx / len) * clamped, y1: y0 + (dy / len) * clamped, len: clamped };
}
