// render.js — everything the player sees: sky, yard, star line, materials with
// texture and weight, springs as coils, impact dust, star bursts, and the ghost
// preview that follows the mouse in build mode. Canvas 2D, no images.

import { WORLD_W, WORLD_H, GROUND_Y, STAR_LINE_Y } from './level.js';

export class Particles {
  constructor() {
    this.list = [];
  }

  dust(x, y, n = 8, color = '#cbb98f') {
    for (let i = 0; i < n; i++) {
      this.list.push({
        x, y,
        vx: (Math.random() - 0.5) * 260,
        vy: -Math.random() * 160 - 20,
        life: 0.5 + Math.random() * 0.4,
        age: 0,
        size: 2 + Math.random() * 4,
        color,
        shape: 'dot',
      });
    }
  }

  burst(x, y, color = '#ffc93c') {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
      const sp = 120 + Math.random() * 260;
      this.list.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 80,
        life: 0.7 + Math.random() * 0.5,
        age: 0,
        size: 3 + Math.random() * 4,
        color,
        shape: 'star',
      });
    }
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 500 * dt;
      p.vx *= 0.98;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(ctx) {
    for (const p of this.list) {
      const t = 1 - p.age / p.life;
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      if (p.shape === 'star') {
        drawStar(ctx, p.x, p.y, p.size, p.size / 2, 5);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * t, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

export function drawStar(ctx, cx, cy, rOuter, rInner, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

/** Draw the static yard: sky, sun, hills, star line, ground and perch. */
export function drawBackground(ctx, starLineReached) {
  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#7ec8f2');
  sky.addColorStop(0.55, '#bfe6f7');
  sky.addColorStop(1, '#ffe9b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Sun.
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(1120, 96, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 96, 30, 0, Math.PI * 2);
  ctx.fill();
  // Clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy, s] of [[180, 110, 1], [520, 70, 0.7], [820, 140, 0.85]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70 * s, 22 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40 * s, cy + 8 * s, 50 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#9cc184';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(300, GROUND_Y - 130, 640, GROUND_Y);
  ctx.quadraticCurveTo(980, GROUND_Y - 110, WORLD_W, GROUND_Y);
  ctx.lineTo(WORLD_W, GROUND_Y + 4);
  ctx.lineTo(0, GROUND_Y + 4);
  ctx.closePath();
  ctx.fill();

  // The star line: build a tower up to this dashed line to score height.
  ctx.save();
  ctx.strokeStyle = starLineReached ? '#ffd94d' : 'rgba(255,255,255,0.9)';
  ctx.lineWidth = starLineReached ? 5 : 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(40, STAR_LINE_Y);
  ctx.lineTo(560, STAR_LINE_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = starLineReached ? '#ffd94d' : '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(starLineReached ? '★ STAR LINE REACHED ★' : '☆ STAR LINE — build up to here ☆', 48, STAR_LINE_Y - 10);
  ctx.restore();
}

export function drawGround(ctx) {
  // Grass top.
  ctx.fillStyle = '#6da055';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 16);
  ctx.fillStyle = '#5d7a4a';
  ctx.fillRect(0, GROUND_Y + 16, WORLD_W, WORLD_H - GROUND_Y - 16);
  // Dirt speckles.
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 20; x < WORLD_W; x += 46) {
    ctx.beginPath();
    ctx.arc(x, GROUND_Y + 34 + ((x * 7) % 22), 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Build-zone markings on the left.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.strokeRect(150, GROUND_Y - 330, 340, 330);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BUILD ZONE', 320, GROUND_Y - 336);
}

/** Draw one body with its material look. */
export function drawBody(ctx, b) {
  const mat = b.userData?.material || 'wood';
  if (b.userData?.hidden) return;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.shape === 'circle') {
    drawCircleBody(ctx, b, mat);
  } else {
    drawBoxBody(ctx, b, mat);
  }
  ctx.restore();
  // Frozen (build-mode) bodies get a dotted outline so the player can tell.
  if (b.spawnFrozen) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    if (b.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, b.r + 3, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeRect(-b.w / 2 - 3, -b.h / 2 - 3, b.w + 6, b.h + 6);
    }
    ctx.restore();
  }
}

function drawCircleBody(ctx, b, mat) {
  const r = b.r;
  if (mat === 'star') {
    ctx.fillStyle = '#ffc93c';
    ctx.strokeStyle = '#d99a00';
    ctx.lineWidth = 3;
    drawStar(ctx, 0, 0, r + 6, (r + 6) / 2.2, 5);
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    drawStar(ctx, 0, 0, r * 0.45, r * 0.2, 5);
    return;
  }
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  if (mat === 'steel') {
    grad.addColorStop(0, '#d7e2ee');
    grad.addColorStop(0.6, '#8fa3b8');
    grad.addColorStop(1, '#5d6f83');
  } else if (mat === 'iron') {
    grad.addColorStop(0, '#8a94a8');
    grad.addColorStop(0.6, '#4d5566');
    grad.addColorStop(1, '#2c3240');
  } else if (mat === 'rubber') {
    grad.addColorStop(0, '#5a6068');
    grad.addColorStop(0.7, '#3a3f47');
    grad.addColorStop(1, '#23262b');
  } else if (mat === 'peg') {
    grad.addColorStop(0, '#a97c3f');
    grad.addColorStop(1, '#6b4a22');
  } else {
    grad.addColorStop(0, '#e8c07a');
    grad.addColorStop(1, '#b5773a');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hub / tread so rolling reads.
  if (mat === 'rubber') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  } else if (mat === 'iron') {
    // Chain link hole for the wrecking ball.
    ctx.fillStyle = '#23262b';
    ctx.beginPath();
    ctx.arc(0, -r * 0.55, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.7, Math.PI * 0.15, Math.PI * 0.6);
    ctx.stroke();
  } else if (mat === 'steel') {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.4, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (mat === 'peg') {
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBoxBody(ctx, b, mat) {
  const w = b.w;
  const h = b.h;
  if (mat === 'stone') {
    ctx.fillStyle = '#8d8578';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#6b6357';
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(w / 2, 0);
    ctx.stroke();
    return;
  }
  if (mat === 'ground') return; // ground is drawn by drawGround
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  if (mat === 'crate') {
    grad.addColorStop(0, '#d09a55');
    grad.addColorStop(1, '#9a6a2e');
  } else {
    grad.addColorStop(0, '#dcab68');
    grad.addColorStop(1, '#b5773a');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(90,50,10,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  // Wood grain / crate cross.
  ctx.strokeStyle = 'rgba(120,70,20,0.35)';
  ctx.lineWidth = 1.5;
  if (mat === 'crate') {
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2);
    ctx.lineTo(w / 2, h / 2);
    ctx.moveTo(w / 2, -h / 2);
    ctx.lineTo(-w / 2, h / 2);
    ctx.stroke();
  } else if (h < 30) {
    // Plank grain along its length.
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 6, 0);
    ctx.lineTo(w / 2 - 6, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 10, -h / 4);
    ctx.lineTo(w / 2 - 10, -h / 4);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-w / 4, -h / 2 + 5);
    ctx.lineTo(-w / 4, h / 2 - 5);
    ctx.moveTo(w / 4, -h / 2 + 5);
    ctx.lineTo(w / 4, h / 2 - 5);
    ctx.stroke();
  }
  // Nails at the corners for blocks.
  if (h >= 50) {
    ctx.fillStyle = 'rgba(60,35,10,0.6)';
    for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.arc((nx * w) / 2 - nx * 7, (ny * h) / 2 - ny * 7, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Draw a spring as a zig-zag coil between its two world points. */
export function drawSpring(ctx, spring) {
  const pa = spring.worldPoint(spring.a, spring.aLocal);
  const pb = spring.worldPoint(spring.b, spring.bLocal);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const coils = 7;
  ctx.strokeStyle = '#e8b23a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pa.x, pa.y);
  for (let i = 1; i < coils; i++) {
    const t = i / coils;
    const off = i % 2 === 0 ? 7 : -7;
    ctx.lineTo(pa.x + dx * t + nx * off, pa.y + dy * t + ny * off);
  }
  ctx.lineTo(pb.x, pb.y);
  ctx.stroke();
  ctx.fillStyle = '#7c5a2e';
  ctx.beginPath();
  ctx.arc(pa.x, pa.y, 4, 0, Math.PI * 2);
  ctx.arc(pb.x, pb.y, 4, 0, Math.PI * 2);
  ctx.fill();
}

/** Ghost preview of the part about to be placed, following the mouse. */
export function drawGhost(ctx, part, x, y, angle, valid) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = valid ? part.color : '#e05252';
  ctx.strokeStyle = valid ? '#ffffff' : '#ff8080';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  if (part.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, part.r || 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillRect(-(part.w || 60) / 2, -(part.h || 60) / 2, part.w || 60, part.h || 60);
    ctx.strokeRect(-(part.w || 60) / 2, -(part.h || 60) / 2, part.w || 60, part.h || 60);
  }
  ctx.restore();
}
