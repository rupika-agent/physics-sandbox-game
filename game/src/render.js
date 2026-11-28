// Tumbleworks — everything the yard looks like.
//
// One canvas, painted every frame from the world: sky, hills, the ground
// with its river pit, the flag and the sky line, then every part by kind,
// then debris and the placement ghost. No images anywhere — the art is
// drawn shapes, so the game loads nothing but its own files.
import { PALETTE, SKY_LINE_HEIGHT } from './config.js';
import { clampBeam } from './input.js';

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  const clouds = [];
  for (let i = 0; i < 6; i += 1) {
    clouds.push({
      x: random() * 1200,
      y: 24 + random() * 70,
      s: 0.7 + random() * 0.9,
      speed: 4 + random() * 7,
    });
  }
  const hills = [];
  for (let i = 0; i < 5; i += 1) {
    hills.push({ x: i * 260 + random() * 60, r: 150 + random() * 90 });
  }

  function drawSky(w, h, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Sun.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(w - 90, 52, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,77,0.45)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w - 90, 52, 34, 0, Math.PI * 2);
    ctx.stroke();
    // Drifting clouds.
    ctx.fillStyle = PALETTE.cloud;
    for (const c of clouds) {
      const cx = ((c.x + time * c.speed) % (w + 220)) - 110;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 42 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 26 * c.s, c.y + 4, 30 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 28 * c.s, c.y + 5, 26 * c.s, 11 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHills(w, groundY) {
    ctx.fillStyle = PALETTE.hillFar;
    for (const hill of hills) {
      ctx.beginPath();
      ctx.arc(hill.x, groundY + 30, hill.r, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.quadraticCurveTo(w * 0.3, groundY - 46, w * 0.55, groundY);
    ctx.quadraticCurveTo(w * 0.8, groundY - 30, w, groundY);
    ctx.lineTo(w, groundY + 4);
    ctx.lineTo(0, groundY + 4);
    ctx.fill();
  }

  function drawGround(world) {
    const { groundY, pitLeft, pitRight, pitBottom, width } = world;
    // River water in the pit, down to its bed.
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.fillRect(pitLeft, groundY + 22, pitRight - pitLeft, pitBottom - groundY - 22);
    ctx.fillStyle = PALETTE.water;
    ctx.fillRect(pitLeft, groundY + 20, pitRight - pitLeft, 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pitLeft + 12, groundY + 30);
    ctx.quadraticCurveTo(pitLeft + 40, groundY + 26, pitLeft + 68, groundY + 30);
    ctx.moveTo(pitRight - 68, groundY + 34);
    ctx.quadraticCurveTo(pitRight - 40, groundY + 30, pitRight - 12, groundY + 34);
    ctx.stroke();
    // Dirt slabs, and the earth below the riverbed.
    ctx.fillStyle = PALETTE.dirt;
    ctx.fillRect(0, groundY, pitLeft, world.height - groundY);
    ctx.fillRect(pitRight, groundY, width - pitRight, world.height - groundY);
    ctx.fillRect(pitLeft, pitBottom, pitRight - pitLeft, world.height - pitBottom);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, groundY, pitLeft, 9);
    ctx.fillRect(pitRight, groundY, width - pitRight, 9);
    // Pit walls get grassy lips.
    ctx.fillRect(pitLeft - 4, groundY, 8, 6);
    ctx.fillRect(pitRight - 4, groundY, 8, 6);
  }

  function drawGoals(world) {
    const { groundY, flagX } = world;
    // Sky line: the tower target.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(0, groundY - SKY_LINE_HEIGHT);
    ctx.lineTo(world.pitLeft - 30, groundY - SKY_LINE_HEIGHT);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(34,48,60,0.75)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SKY LINE', 10, groundY - SKY_LINE_HEIGHT - 6);
    // Flag on the far bank: the rover's finish.
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(flagX, groundY);
    ctx.lineTo(flagX, groundY - 64);
    ctx.stroke();
    ctx.fillStyle = PALETTE.flag;
    ctx.beginPath();
    ctx.moveTo(flagX, groundY - 64);
    ctx.lineTo(flagX + 34, groundY - 54);
    ctx.lineTo(flagX, groundY - 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(34,48,60,0.75)';
    ctx.fillText('FLAG', flagX - 8, groundY + 18);
    // River label.
    ctx.textAlign = 'center';
    ctx.fillText('RIVER', (world.pitLeft + world.pitRight) / 2, world.pitBottom - 8);
  }

  function drawBeam(world, part) {
    const a = world.particles[part.points[0]];
    const b = world.particles[part.points[1]];
    if (!a || !b) return;
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.wood;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // Bolt heads.
    ctx.fillStyle = PALETTE.woodDark;
    for (const p of [a, b]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBlock(world, part) {
    const pts = part.points.map((i) => world.particles[i]);
    if (pts.some((p) => !p)) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = PALETTE.block;
    ctx.fill();
    ctx.strokeStyle = PALETTE.blockDark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Cross brace, so a block reads as one solid piece.
    ctx.strokeStyle = 'rgba(179,77,34,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.moveTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.stroke();
  }

  function drawWheel(world, part) {
    const hub = world.particles[part.hub];
    if (!hub) return;
    ctx.fillStyle = PALETTE.wheel;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, part.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#23272e';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Spokes.
    ctx.strokeStyle = '#c9ced6';
    ctx.lineWidth = 2;
    for (const idx of part.rim) {
      const p = world.particles[idx];
      if (!p) continue;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.wheelHub;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5f10';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawBalloon(world, part) {
    const p = world.particles[part.points[0]];
    if (!p) return;
    // String to whatever it is tied to.
    const tether = world.constraints.find((c) => c.part === part.id);
    if (tether) {
      const other = world.particles[tether.a === part.points[0] ? tether.b : tether.a];
      if (other) {
        ctx.strokeStyle = 'rgba(60,50,40,0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + 18);
        ctx.quadraticCurveTo((p.x + other.x) / 2 + 8, (p.y + other.y) / 2, other.x, other.y);
        ctx.stroke();
      }
    }
    ctx.fillStyle = PALETTE.balloon;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 20, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.balloonDark;
    ctx.beginPath();
    ctx.moveTo(p.x - 6, p.y + 22);
    ctx.lineTo(p.x + 6, p.y + 22);
    ctx.lineTo(p.x, p.y + 29);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(p.x - 7, p.y - 9, 5, 8, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRocket(world, part) {
    const [n, l, r] = part.points.map((i) => world.particles[i]);
    if (!n || !l || !r) return;
    if (part.lit && part.fuel > 0) {
      const mx = (l.x + r.x) / 2;
      const my = (l.y + r.y) / 2;
      const dx = mx - n.x;
      const dy = my - n.y;
      const len = Math.hypot(dx, dy) || 1;
      const fx = mx + (dx / len) * (26 + Math.random() * 14);
      const fy = my + (dy / len) * (26 + Math.random() * 14);
      ctx.fillStyle = PALETTE.flame;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(fx, fy);
      ctx.lineTo(r.x, r.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.flameCore;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(mx + (dx / len) * 18, my + (dy / len) * 18);
      ctx.lineTo(r.x, r.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(n.x, n.y);
    ctx.lineTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.closePath();
    ctx.fillStyle = PALETTE.rocket;
    ctx.fill();
    ctx.strokeStyle = '#9aa0a8';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.rocketFin;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(l.x - 7, l.y + 8);
    ctx.lineTo(l.x + 4, l.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x + 7, r.y + 8);
    ctx.lineTo(r.x - 4, r.y + 4);
    ctx.closePath();
    ctx.fill();
    if (part.fuel <= 0) {
      ctx.fillStyle = 'rgba(34,48,60,0.6)';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPENT', (l.x + r.x) / 2, (l.y + r.y) / 2 + 18);
    }
  }

  function drawBall(world, part) {
    const p = world.particles[part.points[0]];
    if (!p) return;
    const grad = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, 18);
    grad.addColorStop(0, '#dfe6ec');
    grad.addColorStop(1, PALETTE.steelDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.steelDark;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawSpring(world, part) {
    const c = world.constraints.find((con) => con.part === part.id);
    if (!c) return;
    const a = world.particles[c.a];
    const b = world.particles[c.b];
    if (!a || !b) return;
    ctx.strokeStyle = PALETTE.spring;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const coils = 7;
    for (let i = 0; i <= coils * 2; i += 1) {
      const t = i / (coils * 2);
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      const nx = -(b.y - a.y);
      const ny = b.x - a.x;
      const nl = Math.hypot(nx, ny) || 1;
      const off = (i % 2 === 0 ? 0 : 7) * (i === 0 || i === coils * 2 ? 0 : 1);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px + (nx / nl) * off, py + (ny / nl) * off);
    }
    ctx.stroke();
  }

  function drawParts(world) {
    for (const part of world.parts) {
      if (part.kind === 'beam') drawBeam(world, part);
      else if (part.kind === 'block') drawBlock(world, part);
      else if (part.kind === 'wheel') drawWheel(world, part);
      else if (part.kind === 'balloon') drawBalloon(world, part);
      else if (part.kind === 'rocket') drawRocket(world, part);
      else if (part.kind === 'ball') drawBall(world, part);
      else if (part.kind === 'spring') drawSpring(world, part);
    }
    // Debris on top of everything.
    for (const d of world.debris) {
      ctx.globalAlpha = Math.max(0, Math.min(1, d.life * 2));
      ctx.fillStyle = d.color;
      ctx.fillRect(d.x - d.size / 2, d.y - d.size / 2, d.size, d.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost(world, input, paused) {
    const tool = input.tool;
    const { x, y } = input.mouse;
    if (paused || (tool !== 'beam' && tool !== 'spring' && !input.drag)) return;
    if (input.drag?.kind === 'beam') {
      const end = clampBeam(input.drag.x0, input.drag.y0, input.drag.x1, input.drag.y1);
      ctx.strokeStyle = PALETTE.ghost;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(input.drag.x0, input.drag.y0);
      ctx.lineTo(end.x1, end.y1);
      ctx.stroke();
      return;
    }
    if (input.drag?.kind === 'spring') {
      ctx.strokeStyle = PALETTE.spring;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(input.drag.x0, input.drag.y0);
      ctx.lineTo(input.drag.x1, input.drag.y1);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }
    if (input.drag?.kind === 'grab') return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(x, y);
    ctx.rotate(input.angle);
    if (tool === 'block') {
      ctx.fillStyle = PALETTE.block;
      ctx.fillRect(-23, -23, 46, 46);
    } else if (tool === 'wheel') {
      ctx.fillStyle = PALETTE.wheel;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'balloon') {
      ctx.fillStyle = PALETTE.balloon;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 24, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'rocket') {
      ctx.fillStyle = PALETTE.rocket;
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(-13, 12);
      ctx.lineTo(13, 12);
      ctx.closePath();
      ctx.fill();
    } else if (tool === 'ball') {
      ctx.fillStyle = PALETTE.steel;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPausedBanner(w) {
    ctx.fillStyle = 'rgba(34,48,60,0.72)';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — Space to resume', w / 2, 84);
  }

  return {
    draw(world, input, paused) {
      const w = canvas.width;
      const h = canvas.height;
      drawSky(w, h, world.time);
      drawHills(w, world.groundY);
      drawGround(world);
      drawGoals(world);
      drawParts(world);
      drawGhost(world, input, paused);
      if (paused) drawPausedBanner(w);
    },
  };
}
