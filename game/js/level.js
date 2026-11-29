// level.js — the yard: ground, walls, the golden targets, the star line,
// scoring, and the preset scenes (demo tower, demo car, bridge challenge).
// The sandbox is free play, but the yard gives it a goal: knock all three
// golden stars off their perch, and build high enough to touch the star line.

import { Body } from './physics.js';
import { spawnPart, linkSpring } from './parts.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 648;
export const STAR_LINE_Y = 196;

/** Static ground, side walls and the target pedestal. Returns the level state. */
export function buildLevel(world) {
  const ground = new Body({
    shape: 'box', kind: 'ground', x: WORLD_W / 2, y: GROUND_Y + 36,
    w: WORLD_W + 80, h: 72, isStatic: true, color: '#5d7a4a',
    userData: { material: 'ground' },
  });
  const leftWall = new Body({
    shape: 'box', kind: 'wall', x: -30, y: WORLD_H / 2, w: 60, h: WORLD_H * 2,
    isStatic: true, color: '#00000000', userData: { material: 'wall', hidden: true },
  });
  const rightWall = new Body({
    shape: 'box', kind: 'wall', x: WORLD_W + 30, y: WORLD_H / 2, w: 60, h: WORLD_H * 2,
    isStatic: true, color: '#00000000', userData: { material: 'wall', hidden: true },
  });
  world.addBody(ground);
  world.addBody(leftWall);
  world.addBody(rightWall);

  // The target perch: a stone pedestal on the right with three golden stars.
  const pedestal = new Body({
    shape: 'box', kind: 'pedestal', x: 1120, y: GROUND_Y - 40,
    w: 150, h: 80, isStatic: true, color: '#8d8578',
    userData: { material: 'stone' },
  });
  world.addBody(pedestal);

  const targets = [];
  const targetDefs = [
    { x: 1078, y: GROUND_Y - 108 },
    { x: 1120, y: GROUND_Y - 138 },
    { x: 1162, y: GROUND_Y - 108 },
  ];
  for (const [i, def] of targetDefs.entries()) {
    const star = new Body({
      shape: 'circle', kind: 'target', x: def.x, y: def.y, r: 26,
      density: 0.8, rest: 0.3, fric: 0.4, color: '#ffc93c',
      userData: { material: 'star', targetIndex: i, homeX: def.x, homeY: def.y },
    });
    world.addBody(star);
    targets.push(star);
  }

  return { ground, pedestal, targets };
}

/** Score state: targets knocked down + best tower height + wreckage. */
export class Score {
  constructor(targets) {
    this.targets = targets;
    this.knocked = new Set();
    this.bestTop = GROUND_Y; // highest (smallest y) any player part has reached
    this.heightPoints = 0;
    this.total = 0;
    this.events = []; // recent scoring events for the HUD ticker
  }

  reset() {
    this.knocked.clear();
    this.bestTop = GROUND_Y;
    this.heightPoints = 0;
    this.total = 0;
    this.events = [];
  }

  /** Call every frame: checks targets and tower height. Returns new events. */
  update(playerBodies) {
    const fresh = [];
    for (const t of this.targets) {
      const home = t.userData;
      const moved = Math.hypot(t.x - home.homeX, t.y - home.homeY);
      const fallen = t.y > GROUND_Y - 30;
      if (!this.knocked.has(t.id) && (moved > 130 || fallen)) {
        this.knocked.add(t.id);
        this.total += 100;
        const msg = `⭐ Target down! +100`;
        this.events.push(msg);
        fresh.push({ type: 'target', body: t, points: 100, msg });
      }
    }
    for (const b of playerBodies) {
      if (b.invMass === 0 || b.kind === 'target') continue;
      const top = b.topY();
      if (top < this.bestTop) {
        this.bestTop = top;
        const height = Math.max(0, Math.round((GROUND_Y - top) / 10));
        const points = Math.floor(height / 5) * 5;
        if (points > this.heightPoints) {
          const gained = points - this.heightPoints;
          this.heightPoints = points;
          this.total += gained;
          fresh.push({ type: 'height', points: gained, msg: `Height ${height}cm` });
        }
      }
    }
    return fresh;
  }

  get starLineReached() {
    return this.bestTop <= STAR_LINE_Y;
  }

  get targetsDown() {
    return this.knocked.size;
  }
}

/** Preset scene: a wobbly tower of blocks and planks on the left, mid-build. */
export function buildDemoTower(world, frozen) {
  const made = [];
  const place = (id, x, y, angle = 0) => {
    const b = spawnPart(id, x, y, angle, frozen);
    if (b) {
      world.addBody(b);
      made.push(b);
    }
    return b;
  };
  // A leaning tower: blocks stacked with planks as floors, slightly off-centre.
  place('block', 260, GROUND_Y - 32);
  place('block', 330, GROUND_Y - 32);
  place('plank', 295, GROUND_Y - 74, 0.04);
  place('block', 272, GROUND_Y - 106);
  place('block', 322, GROUND_Y - 106);
  place('plank', 297, GROUND_Y - 148, -0.05);
  place('block', 296, GROUND_Y - 180);
  place('crate', 262, GROUND_Y - 222);
  place('crate', 322, GROUND_Y - 222);
  place('plank', 292, GROUND_Y - 256, 0.08);
  place('ball', 292, GROUND_Y - 292);
  return made;
}

/** Preset scene: a little plank-and-wheel car on a ramp, ready to roll. */
export function buildDemoCar(world, frozen) {
  const made = [];
  const place = (id, x, y, angle = 0) => {
    const b = spawnPart(id, x, y, angle, frozen);
    if (b) {
      world.addBody(b);
      made.push(b);
    }
    return b;
  };
  const chassis = place('plank', 640, GROUND_Y - 78, 0);
  const wheelA = place('wheel', 600, GROUND_Y - 34, 0);
  const wheelB = place('wheel', 684, GROUND_Y - 34, 0);
  // Axles: stiff springs hold the wheels under the chassis.
  if (chassis && wheelA) {
    linkSpring(world, chassis, { x: 600, y: GROUND_Y - 78 }, wheelA, { x: 600, y: GROUND_Y - 34 });
  }
  if (chassis && wheelB) {
    linkSpring(world, chassis, { x: 684, y: GROUND_Y - 78 }, wheelB, { x: 684, y: GROUND_Y - 34 });
  }
  place('crate', 640, GROUND_Y - 116);
  // A ramp for the car to roll down.
  const ramp = place('plank', 780, GROUND_Y - 60, -0.42);
  if (ramp) ramp.setFrozen(true); // ramps stay put
  return made;
}

/** Preset scene: a bridge across the gap, half-built, inviting the player. */
export function buildDemoBridge(world, frozen) {
  const made = [];
  const place = (id, x, y, angle = 0) => {
    const b = spawnPart(id, x, y, angle, frozen);
    if (b) {
      world.addBody(b);
      made.push(b);
    }
    return b;
  };
  place('block', 880, GROUND_Y - 32);
  place('block', 880, GROUND_Y - 96);
  place('plank', 880, GROUND_Y - 138, 0);
  place('ball', 880, GROUND_Y - 172);
  return made;
}
