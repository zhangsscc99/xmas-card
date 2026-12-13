/**
 * Lightweight 60fps ambient starry sky & drifting stardust layer.
 * Runs independently of #tree-canvas so the main tree canvas remains 100% deterministic
 * while the overall scene stays alive with gentle motion and envelope-open bursts.
 */

import { getPaletteById } from './palettes.js';

export class AmbientSky {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.palette = getPaletteById('rose');
    this.stars = [];
    this.bursts = [];
    this.rafId = 0;
    this.lastTime = 0;
    this.width = 390;
    this.height = 844;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.resize();
    this._seedStars();
    window.addEventListener('resize', () => this.resize());
  }

  setPalette(paletteId) {
    this.palette = getPaletteById(paletteId);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, window.innerWidth);
    this.height = Math.max(500, window.innerHeight);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _seedStars() {
    this.stars = [];
    const count = 68;
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 0.7 + Math.random() * 1.9,
        vx: (Math.random() - 0.5) * 6,
        vy: -4 - Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
        speed: 1.2 + Math.random() * 2.2,
        tinted: i % 3 === 0,
      });
    }
  }

  /**
   * Trigger a radial stardust celebration burst when the user opens the envelope.
   */
  triggerBurst(cx = this.width / 2, cy = this.height * 0.48) {
    if (this.reducedMotion) return;
    const count = 48;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const speed = 75 + Math.random() * 220;
      this.bursts.push({
        x: cx + (Math.random() - 0.5) * 32,
        y: cy + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 65,
        r: 1.4 + Math.random() * 2.8,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        white: i % 2 === 0,
      });
    }
  }

  start() {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this._render(now / 1000, dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _render(t, dt) {
    const { ctx, width, height, palette } = this;
    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const s of this.stars) {
      if (!this.reducedMotion) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.y < -8) {
          s.y = height + 8;
          s.x = Math.random() * width;
        }
        if (s.x < -8) s.x = width + 8;
        if (s.x > width + 8) s.x = -8;
      }

      const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = s.tinted ? palette.ribbonMid : '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Update & draw envelope-open burst sparks
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.bursts.splice(i, 1);
        continue;
      }
      const ratio = 1 - b.life / b.maxLife;
      b.vx *= 0.96;
      b.vy = b.vy * 0.96 + 40 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      ctx.globalAlpha = ratio * 0.95;
      ctx.fillStyle = b.white ? '#ffffff' : palette.ribbonMid;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * (0.4 + 0.6 * ratio), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
