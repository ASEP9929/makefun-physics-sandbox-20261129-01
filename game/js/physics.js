// physics.js — a tiny original 2D rigid-body engine, written for this game.
// Circles and oriented boxes, gravity, impulse collisions with friction and
// restitution, positional correction, distance springs and a mouse spring.
// No library: every line here is the game's own physics.

export const TAU = Math.PI * 2;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

let nextBodyId = 1;

/** One rigid body: a circle or an oriented box. */
export class Body {
  constructor(opts) {
    this.id = nextBodyId++;
    this.shape = opts.shape; // 'circle' | 'box'
    this.kind = opts.kind || opts.shape;
    this.x = opts.x;
    this.y = opts.y;
    this.vx = 0;
    this.vy = 0;
    this.angle = opts.angle || 0;
    this.av = 0; // angular velocity, rad/s
    this.w = opts.w || 0; // box width
    this.h = opts.h || 0; // box height
    this.r = opts.r || 0; // circle radius
    this.rest = opts.rest ?? 0.15; // restitution (bounciness)
    this.fric = opts.fric ?? 0.55; // friction coefficient
    this.density = opts.density ?? 1;
    this.isStatic = !!opts.isStatic;
    this.color = opts.color || '#c98f4e';
    this.label = opts.label || '';
    this.userData = opts.userData || null;
    this.spawnFrozen = !!opts.spawnFrozen; // placed in build mode: static until play
    this.sleeping = false;
    this.sleepTimer = 0;
    if (this.isStatic || this.spawnFrozen) {
      this.mass = Infinity;
      this.invMass = 0;
      this.inertia = Infinity;
      this.invInertia = 0;
    } else if (this.shape === 'circle') {
      this.mass = Math.PI * this.r * this.r * this.density * 0.001;
      this.invMass = 1 / this.mass;
      this.inertia = 0.5 * this.mass * this.r * this.r;
      this.invInertia = 1 / this.inertia;
    } else {
      this.mass = this.w * this.h * this.density * 0.001;
      this.invMass = 1 / this.mass;
      this.inertia = (this.mass * (this.w * this.w + this.h * this.h)) / 12;
      this.invInertia = 1 / this.inertia;
    }
  }

  /** Freeze this body in place (build mode) or release it (play mode). */
  setFrozen(frozen) {
    if (this.isStatic) return; // static bodies (ground, pegs, walls) never move
    this.spawnFrozen = frozen;
    if (frozen) {
      this.invMass = 0;
      this.invInertia = 0;
      this.vx = 0;
      this.vy = 0;
      this.av = 0;
    } else {
      if (this.shape === 'circle') {
        this.invMass = 1 / this.mass;
        this.invInertia = 1 / this.inertia;
      } else {
        this.invMass = 1 / this.mass;
        this.invInertia = 1 / this.inertia;
      }
    }
  }

  topY() {
    if (this.shape === 'circle') return this.y - this.r;
    const c = Math.abs(Math.cos(this.angle));
    const s = Math.abs(Math.sin(this.angle));
    return this.y - (this.w * s + this.h * c) / 2;
  }

  /** World-space corners of a box (empty for circles). */
  corners() {
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    const hw = this.w / 2;
    const hh = this.h / 2;
    return [
      { x: this.x + (-hw * c - -hh * s), y: this.y + (-hw * s + -hh * c) },
      { x: this.x + (hw * c - -hh * s), y: this.y + (hw * s + -hh * c) },
      { x: this.x + (hw * c - hh * s), y: this.y + (hw * s + hh * c) },
      { x: this.x + (-hw * c - hh * s), y: this.y + (-hw * s + hh * c) },
    ];
  }

  /** Local axes of a box as unit vectors. */
  axes() {
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    return [
      { x: c, y: s },
      { x: -s, y: c },
    ];
  }
}

/** A distance spring between two anchor points on two bodies (or one body + a fixed point). */
export class Spring {
  constructor(a, aLocal, b, bLocal, restLength, stiffness, damping) {
    this.a = a; // Body or null (fixed point)
    this.aLocal = aLocal; // {x,y} in body-local space, or world point when a is null
    this.b = b;
    this.bLocal = bLocal;
    this.restLength = restLength;
    this.stiffness = stiffness ?? 0.02;
    this.damping = damping ?? 0.6;
  }

  worldPoint(body, local) {
    if (!body) return { x: local.x, y: local.y };
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    return {
      x: body.x + local.x * c - local.y * s,
      y: body.y + local.x * s + local.y * c,
    };
  }
}

export class World {
  constructor(gravity = 980) {
    this.gravity = gravity;
    this.bodies = [];
    this.springs = [];
    this.mouseSpring = null; // {body, local, tx, ty, strength}
    this.onImpact = null; // (bodyA, bodyB, speed, x, y) => void
    this.time = 0;
  }

  addBody(body) {
    this.bodies.push(body);
    return body;
  }

  removeBody(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
    this.springs = this.springs.filter((s) => s.a !== body && s.b !== body);
    if (this.mouseSpring && this.mouseSpring.body === body) this.mouseSpring = null;
  }

  addSpring(spring) {
    this.springs.push(spring);
    return spring;
  }

  /** One fixed step. Call with small dt (1/120) twice per frame. */
  step(dt) {
    this.time += dt;
    // Springs first (forces), then gravity + integrate.
    for (const s of this.springs) this.applySpring(s, dt);
    if (this.mouseSpring) this.applyMouseSpring(dt);
    for (const b of this.bodies) {
      if (b.invMass === 0) continue;
      b.vy += this.gravity * dt;
      // Gentle air drag so wild spins settle; keeps chaotic scenes fair.
      b.vx *= 0.999;
      b.vy *= 0.9995;
      b.av *= 0.995;
      const maxV = 2400;
      b.vx = clamp(b.vx, -maxV, maxV);
      b.vy = clamp(b.vy, -maxV, maxV);
      b.av = clamp(b.av, -28, 28);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.av * dt;
    }
    this.collide();
    this.sleepBodies(dt);
  }

  applySpring(s, dt) {
    const pa = s.worldPoint(s.a, s.aLocal);
    const pb = s.worldPoint(s.b, s.bLocal);
    let dx = pb.x - pa.x;
    let dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    dx /= dist;
    dy /= dist;
    const stretch = dist - s.restLength;
    // Relative velocity along the spring axis.
    const va = s.a ? { x: s.a.vx, y: s.a.vy } : { x: 0, y: 0 };
    const vb = s.b ? { x: s.b.vx, y: s.b.vy } : { x: 0, y: 0 };
    const relV = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
    const force = -s.stiffness * stretch * 60 - s.damping * relV * 2;
    const fx = dx * force;
    const fy = dy * force;
    if (s.a && s.a.invMass > 0) {
      s.a.vx -= fx * s.a.invMass * dt * 60;
      s.a.vy -= fy * s.a.invMass * dt * 60;
    }
    if (s.b && s.b.invMass > 0) {
      s.b.vx += fx * s.b.invMass * dt * 60;
      s.b.vy += fy * s.b.invMass * dt * 60;
    }
  }

  applyMouseSpring(dt) {
    const m = this.mouseSpring;
    const b = m.body;
    if (!b || b.invMass === 0) return;
    const c = Math.cos(b.angle);
    const s = Math.sin(b.angle);
    const px = b.x + m.local.x * c - m.local.y * s;
    const py = b.y + m.local.x * s + m.local.y * c;
    const dx = m.tx - px;
    const dy = m.ty - py;
    const k = m.strength ?? 0.35;
    b.vx += dx * k * dt * 60 * b.invMass * 40;
    b.vy += dy * k * dt * 60 * b.invMass * 40;
    b.vx *= 0.92;
    b.vy *= 0.92;
    b.av *= 0.9;
  }

  /** Broadphase: naive pairs — the sandbox caps at ~140 bodies, so this stays fast. */
  collide() {
    const list = this.bodies;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.invMass === 0 && b.invMass === 0) continue;
        if (a.sleeping && b.sleeping) continue;
        const contact = this.detect(a, b);
        if (contact) this.resolve(a, b, contact);
      }
    }
  }

  detect(a, b) {
    if (a.shape === 'circle' && b.shape === 'circle') return this.circleCircle(a, b);
    if (a.shape === 'circle' && b.shape === 'box') {
      const c = this.circleBox(a, b);
      if (c) c.normal.x *= -1, c.normal.y *= -1;
      return c;
    }
    if (a.shape === 'box' && b.shape === 'circle') return this.circleBox(b, a);
    return this.boxBox(a, b);
  }

  circleCircle(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const min = a.r + b.r;
    if (dist >= min || dist === 0) return null;
    const nx = dx / dist;
    const ny = dy / dist;
    return {
      normal: { x: nx, y: ny },
      penetration: min - dist,
      point: { x: a.x + nx * a.r, y: a.y + ny * a.r },
    };
  }

  circleBox(circle, box) {
    // Bring the circle centre into the box's local frame.
    const c = Math.cos(-box.angle);
    const s = Math.sin(-box.angle);
    const dx = circle.x - box.x;
    const dy = circle.y - box.y;
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    const hw = box.w / 2;
    const hh = box.h / 2;
    const cx = clamp(lx, -hw, hw);
    const cy = clamp(ly, -hh, hh);
    let nx;
    let ny;
    let pen;
    if (cx === lx && cy === ly) {
      // Centre inside the box: push out along the shallowest axis.
      const px = hw - Math.abs(lx);
      const py = hh - Math.abs(ly);
      if (px < py) {
        nx = lx >= 0 ? 1 : -1;
        ny = 0;
        pen = px + circle.r;
      } else {
        nx = 0;
        ny = ly >= 0 ? 1 : -1;
        pen = py + circle.r;
      }
      // Local normal -> world.
      const wc = Math.cos(box.angle);
      const ws = Math.sin(box.angle);
      const wnx = nx * wc - ny * ws;
      const wny = nx * ws + ny * wc;
      return {
        normal: { x: wnx, y: wny },
        penetration: pen,
        point: { x: circle.x - wnx * circle.r, y: circle.y - wny * circle.r },
      };
    }
    const ddx = lx - cx;
    const ddy = ly - cy;
    const dist = Math.hypot(ddx, ddy);
    if (dist >= circle.r) return null;
    // Local normal -> world.
    const wc = Math.cos(box.angle);
    const ws = Math.sin(box.angle);
    const lnx = ddx / dist;
    const lny = ddy / dist;
    nx = lnx * wc - lny * ws;
    ny = lnx * ws + lny * wc;
    return {
      normal: { x: nx, y: ny },
      penetration: circle.r - dist,
      point: { x: box.x + (cx * wc - cy * ws), y: box.y + (cx * ws + cy * wc) },
    };
  }

  boxBox(a, b) {
    const axes = [...a.axes(), ...b.axes()];
    let minOverlap = Infinity;
    let bestAxis = null;
    for (const axis of axes) {
      const pa = this.projectBox(a, axis);
      const pb = this.projectBox(b, axis);
      const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        bestAxis = axis;
      }
    }
    // Normal points from a to b.
    let nx = bestAxis.x;
    let ny = bestAxis.y;
    if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    // Contact point: midpoint between the two centres, pulled onto the face.
    return {
      normal: { x: nx, y: ny },
      penetration: minOverlap,
      point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }

  projectBox(box, axis) {
    const corners = box.corners();
    let min = Infinity;
    let max = -Infinity;
    for (const p of corners) {
      const d = p.x * axis.x + p.y * axis.y;
      if (d < min) min = d;
      if (d > max) max = d;
    }
    return { min, max };
  }

  resolve(a, b, contact) {
    const { normal, penetration, point } = contact;
    const totalInv = a.invMass + b.invMass;
    if (totalInv === 0) return;
    // Positional correction (split by inverse mass, small slop).
    const slop = 0.4;
    const correction = Math.max(penetration - slop, 0) / totalInv;
    const percent = 0.75;
    a.x -= normal.x * correction * percent * a.invMass;
    a.y -= normal.y * correction * percent * a.invMass;
    b.x += normal.x * correction * percent * b.invMass;
    b.y += normal.y * correction * percent * b.invMass;

    // Velocity at the contact point (linear + angular).
    const ra = { x: point.x - a.x, y: point.y - a.y };
    const rb = { x: point.x - b.x, y: point.y - b.y };
    const va = {
      x: a.vx - a.av * ra.y,
      y: a.vy + a.av * ra.x,
    };
    const vb = {
      x: b.vx - b.av * rb.y,
      y: b.vy + b.av * rb.x,
    };
    const rvx = vb.x - va.x;
    const rvy = vb.y - va.y;
    const velAlong = rvx * normal.x + rvy * normal.y;
    const impactSpeed = -velAlong;
    if (velAlong < 0) {
      const rest = Math.min(a.rest, b.rest);
      const e = impactSpeed > 90 ? rest : 0;
      const raCross = ra.x * normal.y - ra.y * normal.x;
      const rbCross = rb.x * normal.y - rb.y * normal.x;
      const denom =
        totalInv +
        raCross * raCross * a.invInertia +
        rbCross * rbCross * b.invInertia;
      const j = (-(1 + e) * velAlong) / denom;
      const ix = normal.x * j;
      const iy = normal.y * j;
      this.applyImpulse(a, -ix, -iy, ra);
      this.applyImpulse(b, ix, iy, rb);
      // Friction.
      const tx = -normal.y;
      const ty = normal.x;
      const velT = rvx * tx + rvy * ty;
      const mu = Math.sqrt(a.fric * b.fric);
      const jt = clamp((-velT / denom) * 0.9, -j * mu, j * mu);
      this.applyImpulse(a, -tx * jt, -ty * jt, ra);
      this.applyImpulse(b, tx * jt, ty * jt, rb);
      if (this.onImpact && impactSpeed > 140) {
        this.onImpact(a, b, impactSpeed, point.x, point.y);
      }
    }
    a.sleeping = false;
    b.sleeping = false;
    a.sleepTimer = 0;
    b.sleepTimer = 0;
  }

  applyImpulse(body, ix, iy, r) {
    if (body.invMass === 0) return;
    body.vx += ix * body.invMass;
    body.vy += iy * body.invMass;
    body.av += body.invInertia * (r.x * iy - r.y * ix);
  }

  sleepBodies(dt) {
    for (const b of this.bodies) {
      if (b.invMass === 0) continue;
      const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.av) * 30;
      if (speed < 14) {
        b.sleepTimer += dt;
        if (b.sleepTimer > 0.9) {
          b.sleeping = true;
          b.vx = 0;
          b.vy = 0;
          b.av = 0;
        }
      } else {
        b.sleepTimer = 0;
        b.sleeping = false;
      }
    }
  }

  /** The player-placed body nearest (x, y), if any is close enough to grab. */
  pickAt(x, y) {
    let best = null;
    let bestScore = Infinity;
    for (const b of this.bodies) {
      if (b.isStatic && !b.userData?.pickable) continue;
      if (b.kind === 'ground' || b.kind === 'wall' || b.kind === 'pedestal') continue;
      const d = Math.hypot(b.x - x, b.y - y);
      const reach = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
      // Score by how deep inside the body's reach the point is; must be inside.
      if (d > reach + 14) continue;
      const score = d - reach;
      if (score < bestScore) {
        best = b;
        bestScore = score;
      }
    }
    return best;
  }
}
