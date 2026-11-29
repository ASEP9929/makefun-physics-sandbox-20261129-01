// main.js — wires the yard together: game loop, build/play modes, scoring,
// demo scenes, and the ?scene= URL hook the screenshots use to stage a moment.
// The canvas is a fixed 1280x720 world, scaled by CSS to fit the window.

import { World } from './physics.js';
import { buildLevel, Score, buildDemoTower, buildDemoCar, buildDemoBridge, GROUND_Y } from './level.js';
import { Particles, drawBackground, drawGround, drawBody, drawSpring } from './render.js';
import { SoundBank } from './audio.js';
import { UI } from './ui.js';
import { spawnPart, makeWreckingRig } from './parts.js';

const WORLD_W = 1280;
const WORLD_H = 720;
const MAX_PARTS = 120;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = new World(980);
    this.particles = new Particles();
    this.sounds = new SoundBank();
    this.level = buildLevel(this.world);
    this.score = new Score(this.level.targets);
    this.mode = 'build';
    this.playerBodies = [];
    this.wreckRig = null;
    this.events = []; // HUD ticker lines, newest first
    this.lastTime = 0;
    this.accumulator = 0;
    this.fanfarePlayed = false;
    this.world.onImpact = (a, b, speed, x, y) => this.onImpact(a, b, speed, x, y);
    this.ui = new UI(this);
    this.bindButtons();
    this.applySceneParam();
    this.ui.updateHud();
  }

  bindButtons() {
    document.getElementById('play-btn').addEventListener('click', () => {
      this.sounds.ensure();
      this.toggleMode();
    });
    document.getElementById('demo-btn').addEventListener('click', () => {
      this.sounds.ensure();
      this.demoScene();
    });
    document.getElementById('wreck-btn').addEventListener('click', () => {
      this.sounds.ensure();
      this.launchWreckingBall();
    });
    document.getElementById('clear-btn').addEventListener('click', () => {
      this.sounds.ensure();
      this.clearPlayerParts();
    });
    document.getElementById('reset-btn').addEventListener('click', () => {
      this.sounds.ensure();
      this.resetAll();
    });
    document.getElementById('sound-btn').addEventListener('click', (e) => {
      this.sounds.ensure();
      this.sounds.enabled = !this.sounds.enabled;
      e.currentTarget.textContent = this.sounds.enabled ? '🔊 Sound on' : '🔇 Sound off';
    });
  }

  /** Track every player part currently in the world (demo scenes add them directly). */
  trackNewParts() {
    for (const b of this.world.bodies) {
      if (b.userData?.partId && !this.playerBodies.includes(b)) this.playerBodies.push(b);
    }
  }

  /** ?scene=tower|car|bridge|collapse stages a moment for screenshots / play. */
  applySceneParam() {
    const scene = new URLSearchParams(window.location.search).get('scene');
    if (!scene) return;
    if (scene === 'tower') {
      buildDemoTower(this.world, true);
      this.trackNewParts();
    } else if (scene === 'car') {
      buildDemoCar(this.world, true);
      this.trackNewParts();
    } else if (scene === 'bridge') {
      buildDemoBridge(this.world, true);
      this.trackNewParts();
    } else if (scene === 'collapse') {
      // Tower + car + wrecking ball, physics already running: mid-collapse.
      buildDemoTower(this.world, false);
      buildDemoCar(this.world, false);
      this.trackNewParts();
      this.launchWreckingBall();
      this.setMode('play');
    } else if (scene === 'flight') {
      // A ball and a car launched into the air: parts in motion.
      buildDemoCar(this.world, false);
      this.trackNewParts();
      const ball = spawnPart('ball', 420, 300, 0, false);
      ball.vx = 520;
      ball.vy = -320;
      this.world.addBody(ball);
      this.playerBodies.push(ball);
      const wreck = spawnPart('wreckball', 700, 180, 0, false);
      wreck.vx = -260;
      wreck.vy = -140;
      this.world.addBody(wreck);
      this.playerBodies.push(wreck);
      this.setMode('play');
    }
  }

  addPlayerBody(body) {
    if (this.playerBodies.length >= MAX_PARTS) {
      this.flashEvent(`Part limit reached (${MAX_PARTS})`);
      return false;
    }
    this.playerBodies.push(body);
    this.world.addBody(body);
    return true;
  }

  removePlayerBody(body) {
    this.world.removeBody(body);
    const i = this.playerBodies.indexOf(body);
    if (i >= 0) this.playerBodies.splice(i, 1);
  }

  clearPlayerParts() {
    for (const b of [...this.playerBodies]) this.world.removeBody(b);
    this.playerBodies = [];
    if (this.wreckRig) {
      this.wreckRig.remove();
      this.wreckRig = null;
    }
    this.flashEvent('Cleared');
    this.ui.updateHud();
  }

  resetAll() {
    this.clearPlayerParts();
    // Reset the stars to their perch.
    for (const t of this.level.targets) {
      t.x = t.userData.homeX;
      t.y = t.userData.homeY;
      t.vx = 0;
      t.vy = 0;
      t.av = 0;
      t.angle = 0;
    }
    this.score.reset();
    this.fanfarePlayed = false;
    this.setMode('build');
    this.flashEvent('Yard reset');
  }

  setMode(mode) {
    this.mode = mode;
    for (const b of this.playerBodies) {
      if (b.kind === 'target') continue;
      b.setFrozen(mode === 'build');
    }
    if (mode === 'play') {
      this.flashEvent('Physics running — grab parts to drag them!');
    } else {
      this.world.mouseSpring = null;
    }
    this.ui.updateHud();
  }

  toggleMode() {
    this.setMode(this.mode === 'build' ? 'play' : 'build');
    this.sounds.pop();
  }

  /** One demo press: tower + car + wrecking ball, ready to play. */
  demoScene() {
    this.clearPlayerParts();
    buildDemoTower(this.world, this.mode === 'build');
    buildDemoCar(this.world, this.mode === 'build');
    this.trackNewParts();
    this.flashEvent('Demo yard built — press Play!');
    this.ui.updateHud();
  }

  /** Swing a wrecking ball in from a peg above the tower — it sweeps the yard. */
  launchWreckingBall() {
    if (this.wreckRig) {
      this.wreckRig.remove();
      this.wreckRig = null;
    }
    // Peg above the build zone; the ball's arc sweeps straight through the tower.
    const peg = spawnPart('peg', 300, 90, 0, false);
    this.world.addBody(peg);
    this.playerBodies.push(peg);
    this.wreckRig = makeWreckingRig(this.world, 300, 90, 150, 420);
    this.wreckRig.ball.vx = 420;
    this.playerBodies.push(this.wreckRig.ball);
    this.flashEvent('Wrecking ball incoming!');
    this.sounds.pop();
  }

  onImpact(a, b, speed, x, y) {
    this.sounds.thud(speed);
    if (speed > 420) this.particles.dust(x, y, Math.min(14, Math.floor(speed / 80)));
  }

  flashEvent(msg) {
    this.events.unshift(msg);
    if (this.events.length > 4) this.events.pop();
    const ticker = document.getElementById('ticker');
    if (ticker) {
      ticker.textContent = this.events.join('  •  ');
      ticker.classList.remove('tick');
      void ticker.offsetWidth;
      ticker.classList.add('tick');
    }
  }

  update(dt) {
    if (this.mode === 'play') {
      // Two substeps per frame keep tall stacks stable.
      this.world.step(dt / 2);
      this.world.step(dt / 2);
    }
    this.particles.update(dt);
    const fresh = this.score.update(this.playerBodies);
    for (const ev of fresh) {
      this.flashEvent(ev.msg);
      if (ev.type === 'target') {
        this.particles.burst(ev.body.x, ev.body.y);
        this.sounds.chime();
      }
    }
    if (this.score.targetsDown === 3 && !this.fanfarePlayed) {
      this.fanfarePlayed = true;
      this.flashEvent('🏆 ALL TARGETS DOWN! You cleared the yard!');
      this.sounds.fanfare();
    }
    if (this.score.starLineReached && !this.fanfarePlayed) {
      // Star-line fanfare only if targets are not already done.
      if (this.score.targetsDown < 3) {
        this.fanfarePlayed = true;
        this.flashEvent('★ You touched the star line!');
        this.sounds.fanfare();
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);
    drawBackground(ctx, this.score.starLineReached);
    drawGround(ctx);
    // Springs under bodies so coils read behind the parts.
    for (const s of this.world.springs) drawSpring(ctx, s);
    for (const b of this.world.bodies) drawBody(ctx, b);
    this.particles.draw(ctx);
    this.ui.drawOverlay(ctx);
    // Win banner when the yard is cleared.
    if (this.score.targetsDown === 3) {
      ctx.save();
      ctx.fillStyle = 'rgba(20,30,20,0.55)';
      ctx.fillRect(340, 250, 600, 84);
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3;
      ctx.strokeRect(340, 250, 600, 84);
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🏆 YARD CLEARED — ALL TARGETS DOWN!', 640, 290);
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`Score ${this.score.total}  •  Press Reset to play again`, 640, 318);
      ctx.restore();
    }
  }

  loop = (t) => {
    const dt = Math.min(0.05, (t - this.lastTime) / 1000 || 0.016);
    this.lastTime = t;
    this.update(dt);
    this.draw();
    this.ui.updateHud();
    requestAnimationFrame(this.loop);
  };

  start() {
    requestAnimationFrame(this.loop);
  }
}

const canvas = document.getElementById('game');
const game = new Game(canvas);
game.start();
// Exposed for play-testing and screenshots (window.__game).
window.__game = game;
