import type { PlayerSymbol } from '../game/rules';

class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private arpTimer: number | null = null;
  private stepIndex = 0;
  private muted = false;
  private musicEnabled = true;
  private initialized = false;

  // D Dorian / Pentatonic atmospheric progression
  private readonly scaleNotes = [
    146.83, // D3
    174.61, // F3
    220.0,  // A3
    261.63, // C4
    293.66, // D4
    329.63, // E4
    392.0,  // G4
    440.0,  // A4
  ];

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.22 : 0;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.65;
      this.sfxGain.connect(this.masterGain);

      this.startAmbientSoundtrack();
      this.initialized = true;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private startAmbientSoundtrack(): void {
    if (!this.ctx || !this.musicGain) return;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    filter.Q.value = 1.8;
    filter.connect(this.musicGain);

    // Warm dual detuned pad drone
    const oscA = this.ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.value = 73.42; // D2

    const oscB = this.ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = 110.0; // A2

    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.25;
    oscA.connect(droneGain);
    oscB.connect(droneGain);
    droneGain.connect(filter);

    oscA.start();
    oscB.start();
    this.droneOscA = oscA;
    this.droneOscB = oscB;

    // Gentle evolving arpeggio chime every 1.25s
    const playStep = () => {
      if (!this.ctx || !this.musicGain || this.muted || !this.musicEnabled) return;
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const pattern = [0, 2, 4, 6, 3, 5, 7, 4];
      const noteFreq = this.scaleNotes[pattern[this.stepIndex % pattern.length]];
      this.stepIndex += 1;

      const osc = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(noteFreq, now);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, now);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.exponentialRampToValueAtTime(0.11, now + 0.08);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

      osc.connect(lp);
      lp.connect(noteGain);
      noteGain.connect(this.musicGain);

      osc.start(now);
      osc.stop(now + 2.2);
    };

    this.arpTimer = window.setInterval(playStep, 1250);
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(enabled ? 0.22 : 0, this.ctx.currentTime, 0.15);
    }
  }

  public playHover(): void {
    if (!this.initialized || this.muted || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620 + Math.random() * 40, now);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playPlace(symbol: PlayerSymbol): void {
    this.unlock();
    if (this.muted || !this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    // Low tactile thud when piece lands on board
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(140 * jitter, now + 0.08);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.setValueAtTime(0.32, now + 0.08);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(now + 0.07);
    thud.stop(now + 0.28);

    // Distinct harmonic signature per player
    const baseFreq = symbol === 'X' ? 392.0 : 523.25; // G4 for X, C5 for O
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const chimeGain = this.ctx.createGain();

    osc.type = symbol === 'X' ? 'triangle' : 'sine';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * jitter, now + 0.07);
    osc2.frequency.setValueAtTime(baseFreq * 1.5 * jitter, now + 0.07);

    chimeGain.gain.setValueAtTime(0.0001, now + 0.06);
    chimeGain.gain.exponentialRampToValueAtTime(0.22, now + 0.09);
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(chimeGain);
    osc2.connect(chimeGain);
    chimeGain.connect(this.sfxGain);

    osc.start(now + 0.07);
    osc2.start(now + 0.07);
    osc.stop(now + 0.45);
    osc2.stop(now + 0.45);
  }

  public playWin(): void {
    this.unlock();
    if (this.muted || !this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99]; // D major celebratory cascade
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.75);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.8);
    });
  }

  public playDraw(): void {
    this.unlock();
    if (this.muted || !this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const notes = [329.63, 293.66, 261.63];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  }

  public playUiClick(): void {
    this.unlock();
    if (this.muted || !this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.04);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public dispose(): void {
    if (this.arpTimer !== null) {
      clearInterval(this.arpTimer);
      this.arpTimer = null;
    }
    this.droneOscA?.stop();
    this.droneOscB?.stop();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.initialized = false;
  }
}

export const audioEngine = new SpatialAudioEngine();
