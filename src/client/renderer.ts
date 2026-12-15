import { BUSINESS_CATALOG, CHARACTERS, COSMETICS_CATALOG, DISTRICTS } from '../shared/content';
import { GameState, PlayerState } from '../shared/types';
import { hasActiveModifier, isTeamPvPMode } from '../shared/modes';

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

interface PoolParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export class GameRenderer {
  private rain: RainDrop[] = [];
  private particles: PoolParticle[] = [];
  private particleCursor = 0;
  private seenHitFlashes = new Set<string>();
  public cameraX = 1100;
  public cameraY = 750;

  constructor() {
    for (let i = 0; i < 110; i++) {
      this.rain.push({
        x: Math.random() * 1600,
        y: Math.random() * 1000,
        len: 14 + Math.random() * 18,
        speed: 480 + Math.random() * 240,
      });
    }
    for (let i = 0; i < 240; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 0.3,
        color: '#fbbf24',
      });
    }
  }

  public spawnBurst(x: number, y: number, color: string, count: number, speed = 150): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.85) * speed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.size = 2 + Math.random() * 3.5;
      p.maxLife = 0.22 + Math.random() * 0.25;
      p.life = p.maxLife;
      p.color = color;
    }
  }

  public renderTitleBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.fillStyle = '#121722';
    ctx.fillRect(0, 0, w, h);

    const roadX = w * 0.28;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let gx = roadX; gx < w; gx += 64) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += 64) {
      ctx.beginPath();
      ctx.moveTo(roadX, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(226, 232, 240, 0.07)';
    for (let s = 0; s < 6; s++) {
      ctx.fillRect(w * 0.5 + s * 46, h * 0.58, 26, 84);
    }

    const drawSign = (sx: number, sy: number, sw: number, sh: number, label: string, glow: string) => {
      ctx.fillStyle = '#171d2a';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = glow;
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + 6, sy + 6, sw - 12, sh - 12);
      ctx.fillStyle = glow;
      ctx.font = '700 18px Oswald, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, sx + sw / 2, sy + sh / 2 + 6);

      const grad = ctx.createRadialGradient(sx + sw / 2, sy + sh + 60, 12, sx + sw / 2, sy + sh + 60, 175);
      grad.addColorStop(
        0,
        glow
          .replace('#f59e0b', 'rgba(245,158,11,0.2)')
          .replace('#38bdf8', 'rgba(56,189,248,0.16)')
      );
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx + sw / 2, sy + sh + 60, 175, 0, Math.PI * 2);
      ctx.fill();
    };

    drawSign(w * 0.48, h * 0.14, 190, 56, 'CLUB NOIR', '#f59e0b');
    drawSign(w * 0.74, h * 0.2, 185, 52, 'PAWN & LOAN', '#38bdf8');

    const carX = w * 0.62;
    const carY = h * 0.46 + Math.sin(time * 0.6) * 2;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(carX, carY, 150, 64);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(carX + 26, carY + 8, 86, 48);

    const beam = ctx.createLinearGradient(carX + 150, carY, carX + 340, carY);
    beam.addColorStop(0, 'rgba(253, 224, 71, 0.22)');
    beam.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(carX + 148, carY + 10);
    ctx.lineTo(carX + 350, carY - 30);
    ctx.lineTo(carX + 350, carY + 42);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(carX + 148, carY + 54);
    ctx.lineTo(carX + 350, carY + 24);
    ctx.lineTo(carX + 350, carY + 95);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.2;
    for (const r of this.rain) {
      const rx = ((r.x + time * 110) % w + w) % w;
      const ry = ((r.y + time * r.speed) % h + h) % h;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + r.len);
      ctx.stroke();
    }

    const vignette = ctx.createLinearGradient(0, 0, w, 0);
    vignette.addColorStop(0, 'rgba(11, 14, 20, 0.94)');
    vignette.addColorStop(0.55, 'rgba(11, 14, 20, 0.78)');
    vignette.addColorStop(1, 'rgba(11, 14, 20, 0.45)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  public renderGame(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    localPlayerId: string,
    w: number,
    h: number,
    dt: number,
    screenShakeScale: number,
    showDamageNumbers: boolean,
    manualAimCursor: { x: number; y: number; active: boolean }
  ): void {
    const localPlayer = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
    if (localPlayer) {
      this.cameraX += (localPlayer.x - this.cameraX) * Math.min(1, dt * 8);
      this.cameraY += (localPlayer.y - this.cameraY) * Math.min(1, dt * 8);
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (const e of state.enemies) {
      const key = `${e.id}_${Math.round(e.hp)}`;
      if (e.hitFlashTimer > 0.04 && !this.seenHitFlashes.has(key)) {
        this.seenHitFlashes.add(key);
        this.spawnBurst(e.x, e.y, e.isBoss ? '#f43f5e' : '#fbbf24', 5, 130);
        if (this.seenHitFlashes.size > 160) this.seenHitFlashes.clear();
      }
    }

    const district = DISTRICTS[state.district];
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, w, h);

    const trauma = state.screenShakeTrauma * state.screenShakeTrauma * 16 * screenShakeScale;
    const shakeX = (Math.random() - 0.5) * 2 * trauma;
    const shakeY = (Math.random() - 0.5) * 2 * trauma;

    ctx.save();
    ctx.translate(w / 2 - this.cameraX + shakeX, h / 2 - this.cameraY + shakeY);

    ctx.fillStyle = district.asphaltColor;
    ctx.fillRect(0, 0, state.mapWidth, state.mapHeight);

    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= state.mapWidth; x += 110) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.mapHeight);
      ctx.stroke();
    }
    for (let y = 0; y <= state.mapHeight; y += 110) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(state.mapWidth, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.setLineDash([28, 22]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, state.mapHeight / 2);
    ctx.lineTo(state.mapWidth - 60, state.mapHeight / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(state.mapWidth / 2, 60);
    ctx.lineTo(state.mapWidth / 2, state.mapHeight - 60);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = district.accentColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, state.mapWidth - 48, state.mapHeight - 48);

    // Capturable Businesses
    for (const b of state.businesses) {
      const meta = BUSINESS_CATALOG[b.kind];
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fillStyle =
        b.captureState === 'active'
          ? 'rgba(16, 185, 129, 0.14)'
          : b.captureState === 'contested'
            ? 'rgba(239, 68, 68, 0.14)'
            : 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.lineWidth = b.captureState === 'active' ? 3 : 2;
      ctx.strokeStyle =
        b.captureState === 'cooldown'
          ? '#475569'
          : b.captureState === 'contested'
            ? '#ef4444'
            : meta.color;
      ctx.stroke();

      if (b.captureState === 'capturing' || b.captureState === 'contested') {
        const pct = Math.min(1, b.captureProgress / 6);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius + 5, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
        ctx.lineWidth = 4;
        ctx.strokeStyle = b.captureState === 'contested' ? '#ef4444' : '#fde047';
        ctx.stroke();
      }

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(b.x - 56, b.y - 18, 112, 36);
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(b.x - 56, b.y - 18, 112, 36);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.name, b.x, b.y - 2);
      ctx.fillStyle =
        b.captureState === 'active'
          ? '#34d399'
          : b.captureState === 'cooldown'
            ? '#94a3b8'
            : meta.color;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      const sub =
        b.captureState === 'active'
          ? `ACTIVE ${Math.ceil(b.activeTimer)}s`
          : b.captureState === 'cooldown'
            ? `CD ${Math.ceil(b.cooldownTimer)}s`
            : b.captureState === 'contested'
              ? 'CONTESTED'
              : 'HOLD TO CLAIM';
      ctx.fillText(sub, b.x, b.y + 12);
      ctx.restore();
    }

    // Getaway / Extraction Car Zone
    if (state.wave >= 12 || state.phase === 'getaway' || state.mode === 'extraction') {
      const gz = state.getawayZone;
      const extractActive = state.phase === 'getaway' || state.mode === 'extraction';
      ctx.save();
      ctx.beginPath();
      ctx.arc(gz.x, gz.y, gz.radius, 0, Math.PI * 2);
      ctx.fillStyle = extractActive ? 'rgba(16, 185, 129, 0.2)' : 'rgba(148, 163, 184, 0.08)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = extractActive ? '#10b981' : '#64748b';
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(gz.x - 48, gz.y - 22, 96, 44);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.strokeRect(gz.x - 48, gz.y - 22, 96, 44);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        state.mode === 'extraction'
          ? 'EXTRACT [E]'
          : state.phase === 'getaway'
            ? 'GETAWAY CAR'
            : 'EXTRACT ZONE',
        gz.x,
        gz.y + 4
      );
      ctx.restore();
    }

    // Hazards
    for (const h of state.hazards) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.42, (h.timer / h.maxTimer) * 0.45);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fillStyle = h.color;
      ctx.fill();
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.strokeStyle = h.color;
      ctx.stroke();
      ctx.restore();
    }

    // Heist Objective
    if (state.activeHeist && state.activeHeist.resolved === 'active') {
      const heist = state.activeHeist;
      ctx.save();
      ctx.beginPath();
      ctx.arc(heist.dropoffX, heist.dropoffY, 72, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fef08a';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('DROP VAN', heist.dropoffX, heist.dropoffY + 4);

      if (!heist.bagSpawned) {
        ctx.beginPath();
        ctx.arc(heist.x, heist.y, 75, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.15)';
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.stroke();
        const pct = Math.min(1, heist.progress / heist.maxProgress);
        ctx.beginPath();
        ctx.arc(heist.x, heist.y, 80, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#fde047';
        ctx.stroke();

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(heist.x - 18, heist.y - 18, 36, 36);
        ctx.strokeStyle = '#f59e0b';
        ctx.strokeRect(heist.x - 18, heist.y - 18, 36, 36);
        ctx.fillStyle = '#fde047';
        ctx.fillText('SAFE', heist.x, heist.y + 4);
      } else if (!heist.bagCarrierId) {
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.roundRect(heist.bagX - 13, heist.bagY - 10, 26, 20, 4);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillText('$', heist.bagX, heist.bagY + 4);
      }
      ctx.restore();
    }

    // Obstacles
    for (const ob of state.obstacles) {
      if (ob.hp <= 0) continue;
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(ob.x + 3, ob.y + 4, ob.w, ob.h);

      ctx.fillStyle = ob.hitFlashTimer > 0 ? '#f8fafc' : ob.color;
      ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
      ctx.strokeStyle = ob.explosive ? '#fca5a5' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);

      if (ob.kind === 'car') {
        const horiz = ob.w >= ob.h;
        ctx.fillStyle = '#090d14';
        if (horiz) {
          ctx.fillRect(ob.x + 10, ob.y - 3, 18, 5);
          ctx.fillRect(ob.x + ob.w - 28, ob.y - 3, 18, 5);
          ctx.fillRect(ob.x + 10, ob.y + ob.h - 2, 18, 5);
          ctx.fillRect(ob.x + ob.w - 28, ob.y + ob.h - 2, 18, 5);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(ob.x + 18, ob.y + 7, ob.w - 36, ob.h - 14);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
          ctx.fillRect(ob.x + ob.w - 26, ob.y + 9, 8, ob.h - 18);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(ob.x + ob.w - 3, ob.y + 6, 3, 8);
          ctx.fillRect(ob.x + ob.w - 3, ob.y + ob.h - 14, 3, 8);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(ob.x, ob.y + 6, 3, 8);
          ctx.fillRect(ob.x, ob.y + ob.h - 14, 3, 8);
        } else {
          ctx.fillRect(ob.x - 3, ob.y + 10, 5, 18);
          ctx.fillRect(ob.x + ob.w - 2, ob.y + 10, 5, 18);
          ctx.fillRect(ob.x - 3, ob.y + ob.h - 28, 5, 18);
          ctx.fillRect(ob.x + ob.w - 2, ob.y + ob.h - 28, 5, 18);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(ob.x + 7, ob.y + 18, ob.w - 14, ob.h - 36);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
          ctx.fillRect(ob.x + 9, ob.y + 18, ob.w - 18, 8);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(ob.x + 6, ob.y, 8, 3);
          ctx.fillRect(ob.x + ob.w - 14, ob.y, 8, 3);
        }
      } else if (ob.kind === 'crate') {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ob.x + 4, ob.y + 4);
        ctx.lineTo(ob.x + ob.w - 4, ob.y + ob.h - 4);
        ctx.moveTo(ob.x + ob.w - 4, ob.y + 4);
        ctx.lineTo(ob.x + 4, ob.y + ob.h - 4);
        ctx.stroke();
        ctx.strokeRect(ob.x + 4, ob.y + 4, ob.w - 8, ob.h - 8);
      } else if (ob.kind === 'barrel') {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(ob.x + 2, ob.y + ob.h * 0.28, ob.w - 4, ob.h * 0.44);
        ctx.fillStyle = '#fef08a';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('!', ob.x + ob.w / 2, ob.y + ob.h / 2 + 4);
      } else if (ob.kind === 'wall') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(ob.x + 2, ob.y + 2, ob.w - 4, 4);
      }
      ctx.restore();
    }

    // Pickups
    for (const pk of state.pickups) {
      ctx.save();
      if (pk.kind === 'xp') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pk.kind === 'cash') {
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(pk.x - 6, pk.y - 4, 12, 8);
      } else if (pk.kind === 'ammo_boost') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(pk.x - 8, pk.y - 6, 16, 12);
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('★', pk.x, pk.y + 3.5);
      } else {
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(pk.x - 7, pk.y - 7, 14, 14);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pk.x - 4, pk.y - 1.5, 8, 3);
        ctx.fillRect(pk.x - 1.5, pk.y - 4, 3, 8);
      }
      ctx.restore();
    }

    // Enemy Attack Telegraphs
    for (const e of state.enemies) {
      if (e.state !== 'windup') continue;
      ctx.save();
      if (e.telegraphRadius > 0) {
        ctx.beginPath();
        ctx.arc(e.telegraphX, e.telegraphY, e.telegraphRadius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
        ctx.fill();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (e.kind === 'sniper' || e.isBoss) {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(
          e.x + Math.cos(e.telegraphAngle) * 440,
          e.y + Math.sin(e.telegraphAngle) * 440
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    // Enemies
    for (const e of state.enemies) {
      ctx.save();
      ctx.globalAlpha = e.state === 'ko' ? Math.max(0.1, e.koTimer / 0.35) : 1;
      const fill =
        e.hitFlashTimer > 0
          ? '#ffffff'
          : e.isBoss
            ? '#be123c'
            : e.isElite
              ? '#c2410c'
              : e.kind === 'bomb_carrier'
                ? '#ef4444'
                : e.kind === 'gang_medic'
                  ? '#10b981'
                  : e.kind === 'loot_thief'
                    ? '#eab308'
                    : e.kind === 'sniper'
                      ? '#8b5cf6'
                      : '#475569';

      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + e.radius * 0.75, e.radius * 0.9, e.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = e.isBoss ? 3 : 2;
      ctx.strokeStyle = e.isBoss ? '#fde047' : '#0f172a';
      ctx.stroke();

      const aimAng = Math.atan2(e.vy || 0.001, e.vx || 0.001);
      if (e.isBoss) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 7, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * 0.56, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 4;
        for (const side of [-0.35, 0.35]) {
          const ba = aimAng + side;
          ctx.beginPath();
          ctx.moveTo(e.x + Math.cos(ba) * (e.radius * 0.6), e.y + Math.sin(ba) * (e.radius * 0.6));
          ctx.lineTo(e.x + Math.cos(ba) * (e.radius + 12), e.y + Math.sin(ba) * (e.radius + 12));
          ctx.stroke();
        }
      } else if (e.isElite) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * 0.48, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'gang_medic') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(e.x - 5, e.y - 1.5, 10, 3);
        ctx.fillRect(e.x - 1.5, e.y - 5, 3, 10);
      } else if (e.kind === 'loot_thief') {
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('$', e.x, e.y + 4);
      } else if (e.kind === 'sniper') {
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(
          e.x + Math.cos(e.telegraphAngle || aimAng) * (e.radius + 10),
          e.y + Math.sin(e.telegraphAngle || aimAng) * (e.radius + 10)
        );
        ctx.stroke();
      } else if (e.kind === 'bomb_carrier') {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(e.x, e.y - e.radius * 0.45, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      if (e.kind === 'shield_guard') {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 5, e.shieldFacingAngle - 0.95, e.shieldFacingAngle + 0.95);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#94a3b8';
        ctx.stroke();
      }

      if (e.statuses.length > 0 && e.state !== 'ko') {
        const st = e.statuses[0].type;
        const stColor =
          st === 'marked'
            ? '#38bdf8'
            : st === 'pinned'
              ? '#ef4444'
              : st === 'oiled'
                ? '#a855f7'
                : st === 'shocked'
                  ? '#22d3ee'
                  : '#f97316';
        ctx.strokeStyle = stColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (e.hp < e.maxHp && e.state !== 'ko') {
        const bw = e.radius * 2.2;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw, 4);
        ctx.fillStyle = e.isBoss ? '#f43f5e' : '#ef4444';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw * Math.max(0, e.hp / Math.max(1, e.maxHp)), 4);
      }
      ctx.restore();
    }

    // Players (skip hidden competitive spectator placeholders)
    for (const p of state.players) {
      if (p.eliminated || p.extracted || p.x < -1000) continue;
      this.renderPlayer(ctx, p, p.id === localPlayerId, state);
    }

    // Projectiles
    const ownerSkinColors = new Map<string, string>();
    for (const p of state.players) {
      if (p.cosmetics?.weaponSkinId && p.cosmetics.weaponSkinId !== 'skin_brass') {
        const skin = COSMETICS_CATALOG.find((c) => c.id === p.cosmetics?.weaponSkinId);
        if (skin) ownerSkinColors.set(p.id, skin.color);
      }
    }

    for (const pr of state.projectiles) {
      ctx.save();
      const projColor = !pr.fromEnemy ? ownerSkinColors.get(pr.ownerId) || pr.color : pr.color;
      const spd = Math.hypot(pr.vx, pr.vy);
      if (spd > 120) {
        const nx = pr.vx / spd;
        const ny = pr.vy / spd;
        ctx.strokeStyle = projColor;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = Math.max(2, pr.radius * 1.15);
        ctx.beginPath();
        ctx.moveTo(pr.x, pr.y);
        ctx.lineTo(pr.x - nx * 16, pr.y - ny * 16);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = projColor;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pr.fromEnemy ? '#ffffff' : 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // Pooled Particles
    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // Battle Royale Shrinking Danger Zone
    if (state.dangerZone) {
      const dz = state.dangerZone;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-2000, -2000, state.mapWidth + 4000, state.mapHeight + 4000);
      ctx.arc(dz.x, dz.y, dz.radius, 0, Math.PI * 2, true);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(dz.x, dz.y, dz.radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 10]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Pings
    for (const ping of state.pings) {
      ctx.save();
      ctx.strokeStyle = ping.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ping.x, ping.y, 18 + (4 - ping.timer) * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ping.color;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${ping.label}`, ping.x, ping.y - 24);
      ctx.restore();
    }

    // Floating damage numbers
    if (showDamageNumbers) {
      for (const ft of state.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.timer * 1.6);
        ctx.font = `700 ${Math.round(13 * ft.scale)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#090d14';
        ctx.lineWidth = 3;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    // Manual aim crosshair
    if (manualAimCursor.active) {
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(manualAimCursor.x, manualAimCursor.y, 12, 0, Math.PI * 2);
      ctx.moveTo(manualAimCursor.x - 18, manualAimCursor.y);
      ctx.lineTo(manualAimCursor.x + 18, manualAimCursor.y);
      ctx.moveTo(manualAimCursor.x, manualAimCursor.y - 18);
      ctx.lineTo(manualAimCursor.x, manualAimCursor.y + 18);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Screen-space atmospheric rain, Blackout spotlight, & low-HP vignette
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    const t = state.elapsedSeconds;
    for (const r of this.rain) {
      const rx = ((r.x + t * 95) % w + w) % w;
      const ry = ((r.y + t * r.speed) % h + h) % h;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 3, ry + r.len);
      ctx.stroke();
    }

    if (hasActiveModifier(state, 'the_blackout')) {
      const cx = w / 2;
      const cy = h / 2;
      const dark = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.16, cx, cy, Math.min(w, h) * 0.48);
      dark.addColorStop(0, 'rgba(6, 9, 15, 0)');
      dark.addColorStop(0.6, 'rgba(6, 9, 15, 0.72)');
      dark.addColorStop(1, 'rgba(4, 6, 12, 0.94)');
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, w, h);
    }

    if (localPlayer && localPlayer.hp / Math.max(1, localPlayer.maxHp) < 0.32 && !localPlayer.downed) {
      const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.65);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(220, 38, 38, 0.35)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  private renderPlayer(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    isLocal: boolean,
    state: GameState
  ): void {
    const charDef = CHARACTERS[p.characterId];
    const outfitDef = p.cosmetics?.outfitId
      ? COSMETICS_CATALOG.find((c) => c.id === p.cosmetics?.outfitId)
      : undefined;
    const bodyColor =
      outfitDef && outfitDef.id !== 'outfit_classic' ? outfitDef.color : charDef.accentColor;

    ctx.save();

    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    // Team ring for Team PvP modes
    if (isTeamPvPMode(state.mode)) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
      ctx.strokeStyle = p.team === 'syndicate' ? '#38bdf8' : '#f43f5e';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Bounty crown ring for Most Wanted event
    if (p.bounty > 0) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 25, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting switchblades visual
    for (const w of p.weapons) {
      if (w.id === 'switchblades') {
        for (let b = 0; b < 2; b++) {
          const ang = w.orbitAngle + b * Math.PI;
          const bx = p.x + Math.cos(ang) * 78;
          const by = p.y + Math.sin(ang) * 78;
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(ang + Math.PI / 2);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(-10, -3, 20, 6);
          ctx.restore();
        }
      }
    }

    // Body / Coat
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : p.downed ? '#64748b' : bodyColor;
    ctx.fill();
    ctx.lineWidth = isLocal ? 3 : 2;
    ctx.strokeStyle = isLocal ? '#f8fafc' : '#0f172a';
    ctx.stroke();

    if (!p.downed) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(p.aimAngle) * 10, p.y + Math.sin(p.aimAngle) * 10);
      ctx.lineTo(p.x + Math.cos(p.aimAngle) * 24, p.y + Math.sin(p.aimAngle) * 24);
      ctx.stroke();

      if (p.weapons.some((w) => w.recoilTimer > 0.06)) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(
          p.x + Math.cos(p.aimAngle) * 27,
          p.y + Math.sin(p.aimAngle) * 27,
          6,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    if (p.carryingBagId) {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(p.x - 10, p.y - 28, 20, 14);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x - 10, p.y - 28, 20, 14);
    }

    if (p.downed) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
      ctx.stroke();
      if (p.reviveProgress > 0) {
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26, -Math.PI / 2, -Math.PI / 2 + (p.reviveProgress / 2.2) * Math.PI * 2);
        ctx.stroke();
      }
    }

    // Active Emote bubble
    if (p.activeEmote && p.emoteTimer > 0) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(p.x - 16, p.y - 62, 32, 24, 6);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.activeEmote, p.x, p.y - 45);
    }

    // Name & compact HP bar above player
    ctx.fillStyle = p.isBot ? '#94a3b8' : '#f8fafc';
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    const label = p.bounty > 0 ? `${p.name} ($${p.bounty})` : p.name;
    ctx.fillText(label, p.x, p.y - 32);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(p.x - 20, p.y - 27, 40, 5);
    ctx.fillStyle = p.downed ? '#ef4444' : isTeamPvPMode(state.mode) && p.team === 'cartel' ? '#f43f5e' : '#10b981';
    ctx.fillRect(p.x - 20, p.y - 27, 40 * Math.max(0, p.hp / Math.max(1, p.maxHp)), 5);

    if (isLocal && state.activeHeist && state.activeHeist.resolved === 'active') {
      const tx = state.activeHeist.bagSpawned
        ? state.activeHeist.bagCarrierId === p.id
          ? state.activeHeist.dropoffX
          : state.activeHeist.bagX
        : state.activeHeist.x;
      const ty = state.activeHeist.bagSpawned
        ? state.activeHeist.bagCarrierId === p.id
          ? state.activeHeist.dropoffY
          : state.activeHeist.bagY
        : state.activeHeist.y;
      const dist = Math.hypot(tx - p.x, ty - p.y);
      if (dist > 120) {
        const ang = Math.atan2(ty - p.y, tx - p.x);
        const ax = p.x + Math.cos(ang) * 44;
        const ay = p.y + Math.sin(ang) * 44;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(ax + Math.cos(ang) * 8, ay + Math.sin(ang) * 8);
        ctx.lineTo(ax + Math.cos(ang + 2.3) * 6, ay + Math.sin(ang + 2.3) * 6);
        ctx.lineTo(ax + Math.cos(ang - 2.3) * 6, ay + Math.sin(ang - 2.3) * 6);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }
}
