import type { MusicStation } from '../types/game';

/**
 * Procedural Web Audio Engine for Jhas Winter Adventure.
 * - Station 1 ("latin-alpine"): Upbeat Colombian/Latin-pop groove inspired by Shakira's joyful rhythm,
 *   pairing syncopated acoustic guitar strums, lively percussion, bright flute/accordion melody & winter bells!
 * - Station 2 ("alpine-xmas"): Cozy Alpine Christmas chalet waltz with celesta, warm bass & sleigh bells.
 * - Optional custom MP3 uploader so the player can drop in any personal song (e.g., their favorite Shakira MP3)
 *   right inside the game!
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private windNode: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private station: MusicStation = 'latin-alpine';
  private sfxEnabled = true;
  private stepIndex = 0;
  private loopTimer: number | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private usingCustomTrack = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.34;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.65;
      this.sfxGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.startLoopIfNeeded();
  }

  public setStation(station: MusicStation): void {
    this.station = station;
    if (this.customAudioEl && station !== 'off') {
      this.customAudioEl.pause();
      this.usingCustomTrack = false;
    }
    if (station === 'off') {
      this.stopLoop();
      if (this.customAudioEl) this.customAudioEl.pause();
    } else {
      this.unlock();
      this.stopLoop();
      this.stepIndex = 0;
      this.startLoopIfNeeded();
    }
  }

  public getStation(): MusicStation {
    return this.station;
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (this.sfxGain) {
      this.sfxGain.gain.value = enabled ? 0.65 : 0;
    }
    if (!enabled) this.stopSkiWind();
  }

  public playCustomAudioFile(file: File): string {
    this.stopLoop();
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      URL.revokeObjectURL(this.customAudioEl.src);
    }
    const url = URL.createObjectURL(file);
    const el = new Audio(url);
    el.loop = true;
    el.volume = 0.52;
    void el.play();
    this.customAudioEl = el;
    this.usingCustomTrack = true;
    return file.name.replace(/\.[^.]+$/, '');
  }

  public stopCustomTrack(): void {
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.usingCustomTrack = false;
    }
    if (this.station !== 'off') {
      this.startLoopIfNeeded();
    }
  }

  private stopLoop(): void {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private startLoopIfNeeded(): void {
    if (this.usingCustomTrack || this.station === 'off' || !this.ctx || this.loopTimer !== null) return;
    const stepMs = this.station === 'latin-alpine' ? 132 : 210; // 114 BPM 16ths vs cozy 3/4 waltz
    this.loopTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (this.station === 'latin-alpine') {
        this.tickLatinAlpine(this.stepIndex);
      } else {
        this.tickAlpineXmas(this.stepIndex);
      }
      this.stepIndex = (this.stepIndex + 1) % 64;
    }, stepMs);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    dest: AudioNode,
    attack = 0.01,
    detune = 0
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (detune) osc.detune.setValueAtTime(detune, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private playNoiseHit(duration: number, filterFreq: number, volume: number, dest: AudioNode, q = 3): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const frames = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, frames, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (frames * 0.35));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start();
  }

  // Station 1: Upbeat Shakira-inspired Colombian Latin-Pop + Winter Sleigh Bell Groove!
  // Progression: Am -> F -> C -> G (joyful sunny cumbia-pop energy in the snow)
  private tickLatinAlpine(step: number): void {
    if (!this.musicGain) return;
    const bar = Math.floor(step / 16) % 4;
    const beat16 = step % 16;

    const bassRoots = [110.0, 87.31, 130.81, 98.0]; // A2, F2, C3, G2
    const chords = [
      [220, 261.63, 329.63], // Am
      [174.61, 220, 261.63], // F
      [261.63, 329.63, 392.0], // C
      [196.0, 246.94, 293.66], // G
    ];
    const leadMelody: (number | null)[] = [
      // Bar 0 (Am)
      523.25, null, 493.88, 523.25, null, 659.25, null, 587.33, 523.25, null, 440, null, 523.25, null, 587.33, null,
      // Bar 1 (F)
      659.25, null, 587.33, 523.25, null, 440, null, 523.25, 587.33, null, 523.25, null, 440, null, null, null,
      // Bar 2 (C)
      523.25, null, 587.33, 659.25, null, 783.99, null, 659.25, 587.33, null, 523.25, null, 659.25, null, 587.33, null,
      // Bar 3 (G)
      587.33, null, 659.25, 587.33, null, 493.88, null, 440, 392.0, null, 493.88, 587.33, 523.25, null, null, null,
    ];

    // Syncopated Latin dembow / cumbia kick & conga pattern
    if (beat16 === 0 || beat16 === 6 || beat16 === 8 || beat16 === 14) {
      this.playTone(beat16 % 8 === 0 ? 78 : 112, 0.14, 'sine', 0.32, this.musicGain, 0.004);
    }
    // Crisp Latin shaker & winter sleigh bell sparkle
    if (beat16 % 2 === 0) {
      this.playNoiseHit(0.055, beat16 % 4 === 0 ? 7200 : 5200, beat16 % 4 === 0 ? 0.08 : 0.045, this.musicGain, 2.2);
    }
    // Wooden clave accent
    if (beat16 === 3 || beat16 === 10) {
      this.playTone(1480, 0.045, 'triangle', 0.09, this.musicGain, 0.002);
    }

    // Bouncy Latin bassline (root & fifth)
    if (beat16 === 0 || beat16 === 6 || beat16 === 10) {
      const f = beat16 === 10 ? bassRoots[bar] * 1.5 : bassRoots[bar];
      this.playTone(f, 0.28, 'triangle', 0.25, this.musicGain, 0.008);
    }

    // Syncopated nylon-guitar chord chops
    if (beat16 === 2 || beat16 === 6 || beat16 === 11 || beat16 === 14) {
      const chord = chords[bar];
      chord.forEach((n, idx) => {
        this.playTone(n, 0.22, 'triangle', 0.08, this.musicGain!, 0.006 + idx * 0.006);
      });
    }

    // Bright tropical-alpine flute / accordion hook
    const note = leadMelody[step];
    if (note) {
      this.playTone(note, 0.26, 'sine', 0.13, this.musicGain, 0.015);
      this.playTone(note * 2, 0.16, 'triangle', 0.035, this.musicGain, 0.01, 4);
    }
  }

  // Station 2: Cozy Alpine Christmas Chalet Waltz
  private tickAlpineXmas(step: number): void {
    if (!this.musicGain) return;
    const m = step % 24;
    const melody: (number | null)[] = [
      523.25, 659.25, 783.99, 659.25, 587.33, 523.25,
      440.0, 523.25, 659.25, 587.33, null, null,
      493.88, 587.33, 783.99, 659.25, 587.33, 493.88,
      523.25, 659.25, 523.25, 392.0, null, null,
    ];
    const bass: (number | null)[] = [
      130.81, null, null, 196.0, null, null,
      174.61, null, null, 130.81, null, null,
      196.0, null, null, 146.83, null, null,
      130.81, null, null, 130.81, null, null,
    ];

    if (bass[m]) {
      this.playTone(bass[m]!, 0.55, 'sine', 0.22, this.musicGain, 0.02);
    }
    if (m % 3 === 1 || m % 3 === 2) {
      this.playNoiseHit(0.08, 8600, 0.04, this.musicGain, 4);
    }
    if (melody[m]) {
      this.playTone(melody[m]!, 0.45, 'sine', 0.14, this.musicGain, 0.012);
      this.playTone(melody[m]! * 2, 0.35, 'sine', 0.04, this.musicGain, 0.01);
    }
  }

  // =========================================================================
  // PROCEDURAL SFX
  // =========================================================================

  public playClick(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.sfxGain) return;
    this.playTone(620, 0.06, 'sine', 0.16, this.sfxGain, 0.004);
    this.playTone(880, 0.08, 'triangle', 0.1, this.sfxGain, 0.01);
  }

  public playSimlishGreeting(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.sfxGain) return;
    // Playful 3-syllable Sims-style "Sul sul!" melodic chirp!
    const notes = [440, 587.33, 659.25, 523.25];
    notes.forEach((f, i) => {
      window.setTimeout(() => {
        if (!this.sfxGain) return;
        this.playTone(f, 0.11, 'triangle', 0.15, this.sfxGain, 0.008);
        this.playTone(f * 1.5, 0.09, 'sine', 0.08, this.sfxGain, 0.01);
      }, i * 78);
    });
  }

  public playPurchase(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.sfxGain) return;
    // Sparkling Sims cash-register arpeggio!
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      window.setTimeout(() => {
        if (!this.sfxGain) return;
        this.playTone(f, 0.24, 'sine', 0.18, this.sfxGain, 0.005);
        this.playTone(f * 2, 0.18, 'triangle', 0.06, this.sfxGain, 0.005);
      }, i * 65);
    });
  }

  public playSip(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.sfxGain) return;
    [392, 493.88, 587.33].forEach((f, i) => {
      window.setTimeout(() => {
        if (!this.sfxGain) return;
        this.playTone(f, 0.22, 'sine', 0.14, this.sfxGain, 0.02);
      }, i * 110);
    });
  }

  public playCameraShutter(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.sfxGain) return;
    this.playNoiseHit(0.06, 3200, 0.35, this.sfxGain, 1.2);
    window.setTimeout(() => {
      if (!this.sfxGain) return;
      this.playTone(1240, 0.08, 'sine', 0.12, this.sfxGain, 0.004);
    }, 65);
  }

  public playGatePass(combo: number): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.sfxGain) return;
    const base = 523.25 * Math.pow(1.06, Math.min(combo, 10));
    this.playTone(base, 0.16, 'sine', 0.2, this.sfxGain, 0.005);
    window.setTimeout(() => {
      if (this.sfxGain) this.playTone(base * 1.25, 0.22, 'triangle', 0.18, this.sfxGain, 0.005);
    }, 55);
  }

  public playStarCollect(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.sfxGain) return;
    this.playTone(880, 0.12, 'sine', 0.16, this.sfxGain, 0.004);
    window.setTimeout(() => {
      if (this.sfxGain) this.playTone(1318.5, 0.18, 'sine', 0.14, this.sfxGain, 0.004);
    }, 48);
  }

  public playJump(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.22);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);
    this.playNoiseHit(0.18, 1800, 0.18, this.sfxGain, 1.5);
  }

  public playSnowBump(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.sfxGain) return;
    this.playTone(130, 0.18, 'triangle', 0.24, this.sfxGain, 0.005);
    this.playNoiseHit(0.22, 650, 0.26, this.sfxGain, 1.1);
  }

  public playFinishFanfare(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.sfxGain) return;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const times = [0, 110, 220, 340, 500, 620];
    fanfare.forEach((f, idx) => {
      window.setTimeout(() => {
        if (!this.sfxGain) return;
        this.playTone(f, 0.48, 'triangle', 0.2, this.sfxGain, 0.01);
        this.playTone(f * 0.5, 0.48, 'sine', 0.14, this.sfxGain, 0.01);
      }, times[idx]);
    });
  }

  public updateSkiWind(speedRatio: number): void {
    if (!this.sfxEnabled || !this.ctx || !this.sfxGain) return;
    if (!this.windNode) {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 600;
      filter.Q.value = 1.6;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.01;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start();
      this.windNode = src;
      this.windFilter = filter;
      this.windGain = gain;
    }
    if (this.windFilter && this.windGain) {
      this.windFilter.frequency.setTargetAtTime(420 + speedRatio * 1450, this.ctx.currentTime, 0.08);
      this.windGain.gain.setTargetAtTime(0.02 + speedRatio * 0.13, this.ctx.currentTime, 0.08);
    }
  }

  public stopSkiWind(): void {
    if (this.windNode) {
      try {
        this.windNode.stop();
      } catch {
        // ignore if already stopped
      }
      this.windNode.disconnect();
      this.windNode = null;
      this.windFilter = null;
      this.windGain = null;
    }
  }
}

export const soundEngine = new SoundEngine();
