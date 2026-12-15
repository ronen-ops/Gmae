import { UserSettings } from '../shared/types';

type SfxType =
  | 'shoot'
  | 'hit'
  | 'crit'
  | 'kill'
  | 'combo'
  | 'explosion'
  | 'pickup'
  | 'dodge'
  | 'ability'
  | 'hurt'
  | 'heist_done'
  | 'level_up'
  | 'wave_clear'
  | 'lockdown';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private settings: UserSettings | null = null;
  private muted = false;

  public updateSettings(settings: UserSettings): void {
    this.settings = settings;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getVolume(kind: 'sfx' | 'music'): number {
    if (this.muted) return 0;
    const m = this.settings?.masterVolume ?? 0.7;
    const sub = kind === 'sfx' ? (this.settings?.sfxVolume ?? 0.8) : (this.settings?.musicVolume ?? 0.45);
    return m * sub;
  }

  public startMusic(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    // Moody walking noir bassline loop
    const bassNotes = [73.42, 87.31, 98.0, 110.0, 92.5, 82.41, 73.42, 65.41];
    this.musicTimer = window.setInterval(() => {
      const vol = this.getVolume('music');
      if (vol <= 0.02) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const freq = bassNotes[this.stepIdx % bassNotes.length];
      this.stepIdx += 1;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(vol * 0.09, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    }, 480);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playSfx(type: SfxType, pitch = 1): void {
    const vol = this.getVolume('sfx');
    if (vol <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (type === 'shoot') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(240 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.08);
      gain.gain.setValueAtTime(vol * 0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === 'hit' || type === 'crit') {
      osc.type = type === 'crit' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime((type === 'crit' ? 540 : 320) * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.07);
      gain.gain.setValueAtTime(vol * (type === 'crit' ? 0.14 : 0.07), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'kill') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.14);
      gain.gain.setValueAtTime(vol * 0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (type === 'combo' || type === 'level_up' || type === 'heist_done' || type === 'wave_clear') {
      osc.type = 'triangle';
      const base = type === 'combo' ? 440 : type === 'heist_done' ? 523 : 392;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.setValueAtTime(base * 1.25, now + 0.08);
      osc.frequency.setValueAtTime(base * 1.5, now + 0.16);
      gain.gain.setValueAtTime(vol * 0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'explosion' || type === 'lockdown') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(type === 'lockdown' ? 140 : 110, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.35);
      gain.gain.setValueAtTime(vol * 0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (type === 'dodge' || type === 'ability') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(type === 'ability' ? 320 : 210, now);
      osc.frequency.exponentialRampToValueAtTime(type === 'ability' ? 680 : 410, now + 0.14);
      gain.gain.setValueAtTime(vol * 0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (type === 'pickup') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.06);
      gain.gain.setValueAtTime(vol * 0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    } else if (type === 'hurt') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.18);
      gain.gain.setValueAtTime(vol * 0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  }
}

export const soundEngine = new SoundEngine();
