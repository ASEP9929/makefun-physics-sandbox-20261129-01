// ui.js — the toolbar, HUD, and all keyboard + mouse input.
// Build mode: click to place a frozen part, drag parts around, R rotates the
// ghost, right-click deletes. Play mode: physics runs, drag bodies with a
// mouse spring, click the wrecking-ball button to swing one in.

import { PARTS, partById, spawnPart, linkSpring } from './parts.js';
import { drawGhost } from './render.js';

export class UI {
  constructor(game) {
    this.game = game;
    this.selectedPart = 'block';
    this.ghostAngle = 0;
    this.mouse = { x: 640, y: 300, down: false, inside: false };
    this.dragBody = null;
    this.springFirst = null; // first body picked for the spring tool
    this.springFirstPoint = null;
    this.buildToolbar();
    this.bindCanvas();
    this.bindKeys();
  }

  buildToolbar() {
    const bar = document.getElementById('toolbar');
    bar.innerHTML = '';
    for (const part of PARTS) {
      const btn = document.createElement('button');
      btn.className = 'tool';
      btn.dataset.part = part.id;
      btn.title = `${part.name} [${part.key}] — ${part.hint}`;
      btn.innerHTML = `<span class="swatch" style="background:${part.color}"></span>${part.name}<kbd>${part.key}</kbd>`;
      btn.addEventListener('click', () => {
        this.selectPart(part.id);
        this.game.sounds.ensure();
        this.game.sounds.pop();
      });
      bar.appendChild(btn);
    }
    this.markSelected();
  }

  markSelected() {
    for (const btn of document.querySelectorAll('#toolbar .tool')) {
      btn.classList.toggle('active', btn.dataset.part === this.selectedPart);
    }
    const part = partById(this.selectedPart);
    document.getElementById('hint').textContent = part.hint;
  }

  selectPart(id) {
    this.selectedPart = id;
    this.springFirst = null;
    this.markSelected();
  }

  bindCanvas() {
    const canvas = this.game.canvas;
    const toWorld = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * 1280,
        y: ((e.clientY - rect.top) / rect.height) * 720,
      };
    };

    canvas.addEventListener('pointermove', (e) => {
      const p = toWorld(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.inside = true;
      if (this.dragBody) {
        this.game.world.mouseSpring = {
          body: this.dragBody,
          local: { x: 0, y: 0 },
          tx: p.x,
          ty: p.y,
          strength: 0.5,
        };
      }
    });
    canvas.addEventListener('pointerleave', () => {
      this.mouse.inside = false;
      this.releaseDrag();
    });

    canvas.addEventListener('pointerdown', (e) => {
      this.game.sounds.ensure();
      const p = toWorld(e);
      this.mouse.down = true;
      if (e.button === 2) {
        this.deleteAt(p.x, p.y);
        return;
      }
      if (this.game.mode === 'play') {
        // Grab a body and drag it.
        const body = this.game.world.pickAt(p.x, p.y);
        if (body) {
          this.dragBody = body;
          this.game.world.mouseSpring = {
            body,
            local: { x: 0, y: 0 },
            tx: p.x,
            ty: p.y,
            strength: 0.5,
          };
        }
        return;
      }
      // Build mode.
      if (this.selectedPart === 'spring') {
        this.springClick(p.x, p.y);
        return;
      }
      const part = partById(this.selectedPart);
      if (part.shape === 'circle' || part.shape === 'box') {
        const body = spawnPart(part.id, p.x, p.y, this.ghostAngle, true);
        if (body && this.game.addPlayerBody(body)) {
          this.game.sounds.pop();
          this.game.flashEvent(`Placed ${part.name}`);
        }
      }
    });

    canvas.addEventListener('pointerup', () => {
      this.mouse.down = false;
      this.releaseDrag();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  springClick(x, y) {
    const body = this.game.world.pickAt(x, y);
    if (!body) return;
    if (!this.springFirst) {
      this.springFirst = body;
      this.springFirstPoint = { x, y };
      this.game.flashEvent('Spring: pick a second part');
      return;
    }
    if (body === this.springFirst) return;
    linkSpring(this.game.world, this.springFirst, this.springFirstPoint, body, { x, y });
    this.game.flashEvent('Spring linked!');
    this.game.sounds.pop();
    this.springFirst = null;
  }

  deleteAt(x, y) {
    const body = this.game.world.pickAt(x, y);
    if (body && body.userData?.partId) {
      this.game.removePlayerBody(body);
      this.game.sounds.erase();
      this.game.flashEvent('Deleted');
    }
  }

  releaseDrag() {
    this.dragBody = null;
    this.game.world.mouseSpring = null;
  }

  bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (k >= '1' && k <= '8') {
        const part = PARTS[Number(k) - 1];
        if (part) this.selectPart(part.id);
      } else if (k === 'r') {
        this.ghostAngle += Math.PI / 12; // 15° steps for precise placement
      } else if (k === 'q') {
        this.ghostAngle -= Math.PI / 12;
      } else if (k === ' ') {
        e.preventDefault();
        this.game.toggleMode();
      } else if (k === 'delete' || k === 'backspace') {
        this.deleteAt(this.mouse.x, this.mouse.y);
      } else if (k === 'c') {
        this.game.clearPlayerParts();
      } else if (k === 'd') {
        this.game.demoScene();
      }
    });
  }

  /** Draw the build ghost and spring preview on top of the world. */
  drawOverlay(ctx) {
    if (this.game.mode !== 'build' || !this.mouse.inside) return;
    const part = partById(this.selectedPart);
    if (part.id === 'spring') {
      if (this.springFirst) {
        ctx.strokeStyle = '#e8b23a';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(this.springFirst.x, this.springFirst.y);
        ctx.lineTo(this.mouse.x, this.mouse.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Crosshair for the spring tool.
      ctx.strokeStyle = '#e8b23a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.mouse.x, this.mouse.y, 12, 0, Math.PI * 2);
      ctx.moveTo(this.mouse.x - 18, this.mouse.y);
      ctx.lineTo(this.mouse.x + 18, this.mouse.y);
      ctx.moveTo(this.mouse.x, this.mouse.y - 18);
      ctx.lineTo(this.mouse.x, this.mouse.y + 18);
      ctx.stroke();
      return;
    }
    const valid = this.mouse.y < 640 && this.mouse.x > 8 && this.mouse.x < 1272;
    drawGhost(ctx, part, this.mouse.x, this.mouse.y, this.ghostAngle, valid);
  }

  /** Refresh the HUD numbers (score, targets, height, mode, part count). */
  updateHud() {
    const g = this.game;
    document.getElementById('score').textContent = g.score.total;
    document.getElementById('targets').textContent = `${g.score.targetsDown}/3`;
    const heightCm = Math.max(0, Math.round((648 - g.score.bestTop) / 10));
    document.getElementById('height').textContent = `${heightCm}cm`;
    document.getElementById('mode-label').textContent = g.mode === 'build' ? 'BUILD' : 'PLAY';
    document.getElementById('mode-label').className = g.mode === 'build' ? 'mode build' : 'mode play';
    document.getElementById('parts-count').textContent = String(g.playerBodies.length);
    document.getElementById('play-btn').textContent = g.mode === 'build' ? '▶ Play physics' : '❚❚ Back to build';
    const star = document.getElementById('star-line');
    star.textContent = g.score.starLineReached ? '★ Star line reached!' : '☆ Reach the star line';
    star.className = g.score.starLineReached ? 'reached' : '';
  }
}
