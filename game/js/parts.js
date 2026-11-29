// parts.js — every spawnable part in the sandbox: what it is, what it costs
// the player (nothing — it is a free sandbox), how heavy it is and how it looks.
// The toolbar in ui.js reads this table, so adding a part means one entry here.

import { Body, Spring } from './physics.js';

/** The build palette, in toolbar order. */
export const PARTS = [
  {
    id: 'block',
    name: 'Block',
    hint: 'Sturdy wooden block — the bones of any tower',
    key: '1',
    shape: 'box',
    w: 64,
    h: 64,
    density: 1.0,
    rest: 0.05,
    fric: 0.7,
    color: '#c98f4e',
    material: 'wood',
  },
  {
    id: 'plank',
    name: 'Plank',
    hint: 'Long light beam — bridge decks and roofs',
    key: '2',
    shape: 'box',
    w: 150,
    h: 18,
    density: 0.7,
    rest: 0.08,
    fric: 0.6,
    color: '#d9a75f',
    material: 'wood',
  },
  {
    id: 'crate',
    name: 'Crate',
    hint: 'Light crate — stacks neatly, flies nicely',
    key: '3',
    shape: 'box',
    w: 52,
    h: 52,
    density: 0.55,
    rest: 0.1,
    fric: 0.6,
    color: '#b5773a',
    material: 'crate',
  },
  {
    id: 'ball',
    name: 'Steel Ball',
    hint: 'Heavy and bouncy — rolls, smashes, tips towers',
    key: '4',
    shape: 'circle',
    r: 24,
    density: 1.6,
    rest: 0.45,
    fric: 0.35,
    color: '#8fa3b8',
    material: 'steel',
  },
  {
    id: 'wheel',
    name: 'Wheel',
    hint: 'Rubber wheel — build a car, then roll it',
    key: '5',
    shape: 'circle',
    r: 32,
    density: 0.9,
    rest: 0.2,
    fric: 0.28,
    color: '#3a3f47',
    material: 'rubber',
  },
  {
    id: 'wreckball',
    name: 'Wrecking Ball',
    hint: 'A huge iron ball — swing it into anything',
    key: '6',
    shape: 'circle',
    r: 42,
    density: 3.2,
    rest: 0.1,
    fric: 0.5,
    color: '#4d5566',
    material: 'iron',
  },
  {
    id: 'spring',
    name: 'Spring',
    hint: 'Click two parts to link them with a spring',
    key: '7',
    shape: 'spring',
    color: '#e8b23a',
    material: 'spring',
  },
  {
    id: 'peg',
    name: 'Peg',
    hint: 'A fixed anchor peg — hang springs and balls from it',
    key: '8',
    shape: 'circle',
    r: 12,
    density: 1,
    rest: 0.2,
    fric: 0.6,
    color: '#7c5a2e',
    material: 'peg',
    isStatic: true,
  },
];

export function partById(id) {
  return PARTS.find((p) => p.id === id) || PARTS[0];
}

/** Spawn a body for a part at (x, y) with rotation. Frozen when built in build mode. */
export function spawnPart(partId, x, y, angle = 0, frozen = false) {
  const def = partById(partId);
  if (def.shape === 'spring') return null;
  const body = new Body({
    shape: def.shape,
    kind: def.id,
    x,
    y,
    angle,
    w: def.w,
    h: def.h,
    r: def.r,
    density: def.density,
    rest: def.rest,
    fric: def.fric,
    color: def.color,
    isStatic: !!def.isStatic,
    spawnFrozen: frozen && !def.isStatic,
    userData: { material: def.material, partId: def.id },
  });
  return body;
}

/** A wrecking ball hung from a fixed point by a spring — the demo's star act. */
export function makeWreckingRig(world, anchorX, anchorY, ballX, ballY) {
  const ball = spawnPart('wreckball', ballX, ballY, 0, false);
  world.addBody(ball);
  const rest = Math.hypot(ballX - anchorX, ballY - anchorY);
  const spring = new SpringLike(world, anchorX, anchorY, ball, rest);
  return { ball, spring };
}

// A spring from a fixed world point to a body (used for pegs and the wrecking rig).
export class SpringLike {
  constructor(world, ax, ay, body, restLength) {
    this.fixed = { x: ax, y: ay };
    this.body = body;
    this.spring = new Spring(null, { x: ax, y: ay }, body, { x: 0, y: 0 }, restLength, 0.045, 0.9);
    world.addSpring(this.spring);
    this.world = world;
  }

  remove() {
    const i = this.world.springs.indexOf(this.spring);
    if (i >= 0) this.world.springs.splice(i, 1);
  }
}

/** Link two bodies with a spring between their anchor points (player tool). */
export function linkSpring(world, bodyA, pointA, bodyB, pointB) {
  const toLocal = (body, p) => {
    const c = Math.cos(-body.angle);
    const s = Math.sin(-body.angle);
    const dx = p.x - body.x;
    const dy = p.y - body.y;
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  };
  const rest = Math.hypot(pointB.x - pointA.x, pointB.y - pointA.y);
  const spring = new Spring(
    bodyA,
    toLocal(bodyA, pointA),
    bodyB,
    toLocal(bodyB, pointB),
    Math.max(rest, 30),
    0.03,
    0.7,
  );
  world.addSpring(spring);
  return spring;
}
