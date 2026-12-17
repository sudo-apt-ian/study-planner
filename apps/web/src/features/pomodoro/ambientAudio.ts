export type AmbientSoundId = 'off' | 'rain' | 'brown' | 'cafe';

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private activeId: AmbientSoundId = 'off';
  private volume = 0.25;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, id: Exclude<AmbientSoundId, 'off'>): AudioBuffer {
    const durationSec = 4;
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const output = buffer.getChannelData(0);

    if (id === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        output[i] = lastOut * 3.2;
      }
      return buffer;
    }

    // Pink-ish base for rain and warm cafe murmur
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      const pink = (b0 + b1 + b2 + white * 0.1848) * 0.14;

      if (id === 'rain') {
        const droplet = Math.random() > 0.9985 ? (Math.random() - 0.5) * 0.35 : 0;
        output[i] = pink + droplet;
      } else {
        // Gentle slow amplitude swell for cozy study room / cafe feel
        const swell = 0.78 + 0.22 * Math.sin((i / ctx.sampleRate) * Math.PI * 0.5);
        output[i] = pink * swell;
      }
    }

    return buffer;
  }

  play(id: AmbientSoundId, volume?: number): void {
    if (typeof volume === 'number') {
      this.volume = Math.min(1, Math.max(0, volume));
    }

    if (id === 'off') {
      this.stop();
      return;
    }

    if (this.activeId === id && this.source) {
      this.setVolume(this.volume);
      return;
    }

    this.stop();

    const ctx = this.ensureContext();
    if (!ctx) return;

    const source = ctx.createBufferSource();
    source.buffer = this.createNoiseBuffer(ctx, id);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (id === 'brown') {
      filter.type = 'lowpass';
      filter.frequency.value = 320;
    } else if (id === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.65;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 680;
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(this.volume * 0.45, ctx.currentTime + 0.35);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.source = source;
    this.gain = gain;
    this.activeId = id;
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.ctx && this.gain) {
      this.gain.gain.setTargetAtTime(this.volume * 0.45, this.ctx.currentTime, 0.08);
    }
  }

  stop(): void {
    if (this.source) {
      try {
        this.source.stop();
        this.source.disconnect();
      } catch {
        // Ignore already-stopped nodes.
      }
      this.source = null;
    }
    if (this.gain) {
      try {
        this.gain.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      this.gain = null;
    }
    this.activeId = 'off';
  }
}

export const ambientAudio = new AmbientSoundEngine();
