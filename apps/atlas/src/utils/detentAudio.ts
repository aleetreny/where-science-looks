/**
 * Synthesized WebAudio mechanical detent click (inspired by tactile iPod click-wheel).
 * Uses a 2400 Hz narrow-Q bandpass-filtered white noise burst (~28ms) with sharp attack
 * and fast exponential decay. Zero external audio assets; initialized lazily on user gesture.
 */
class DetentAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private lastTickMs = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.max(1, Math.floor(sampleRate * 0.032));
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        // Subtle deterministic-feeling micro-click envelope over white noise
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
  }

  /**
   * Triggers a crisp 28ms 2400 Hz bandpass detent click.
   * @param speedHint Optional angular speed in items/sec to subtly tighten timbre during fast spins.
   */
  public playTick(speedHint = 1): void {
    if (!this.enabled) return;
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Rate-limit ticks to max ~45 Hz so super-fast momentum spins stay crisp instead of buzzing
    if (nowPerf - this.lastTickMs < 22) return;
    this.lastTickMs = nowPerf;

    if (!this.ctx) {
      this.unlock();
    }
    if (!this.ctx || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    const duration = 0.028;

    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const clampedSpeed = Math.min(Math.max(speedHint, 0.5), 25);
    filter.frequency.setValueAtTime(2350 + clampedSpeed * 12, now);
    filter.Q.setValueAtTime(8.5, now);

    const gain = this.ctx.createGain();
    const peakGain = Math.min(0.24, 0.14 + Math.min(clampedSpeed, 12) * 0.006);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.0016);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    source.start(now);
    source.stop(now + duration + 0.002);
  }
}

export const detentAudio = new DetentAudioEngine();
