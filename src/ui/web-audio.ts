import type { SpeakerSink } from "../core/sound";

const CPU_HZ = 1_780_000;
const ON_GAIN = 0.06;

export class WebAudioSpeaker implements SpeakerSink {
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private audioTime = 0;
  private lastTick = 0;
  private level: 0 | 1 = 0;
  private enabled = true;
  private unlocked = false;

  unlock(): void {
    this.unlocked = true;
    this.ensure();
    if (this.gain) this.apply(this.level, this.lastTick);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.unlock();
    if (this.gain && this.context) {
      this.gain.gain.setValueAtTime(enabled && this.level ? ON_GAIN : 0, this.context.currentTime);
    }
  }

  setLevel(level: 0 | 1, tick: number): void {
    this.level = level;
    if (!this.unlocked) {
      this.lastTick = tick;
      return;
    }
    this.ensure();
    this.apply(level, tick);
  }

  suspend(): void {
    void this.context?.suspend();
  }

  resume(): void {
    if (!this.unlocked || !this.context) return;
    void this.context.resume();
    this.audioTime = this.context.currentTime;
  }

  private ensure(): void {
    if (this.context) {
      if (this.context.state === "suspended") void this.context.resume();
      return;
    }
    try {
      const context = new AudioContext();
      const buffer = context.createBuffer(1, 1, 48_000);
      buffer.getChannelData(0)[0] = 1;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = context.createGain();
      gain.gain.value = 0;
      source.connect(gain);
      gain.connect(context.destination);
      source.start();
      this.context = context;
      this.gain = gain;
      this.source = source;
      this.audioTime = context.currentTime;
    } catch {
      this.context = null;
    }
  }

  private apply(level: 0 | 1, tick: number): void {
    if (!this.gain || !this.context) return;
    this.gain.gain.setValueAtTime(this.enabled && level ? ON_GAIN : 0, this.when(tick));
  }

  private when(tick: number): number {
    const context = this.context!;
    if (tick < this.lastTick) {
      this.audioTime = context.currentTime;
      this.lastTick = tick;
    } else {
      this.audioTime += (tick - this.lastTick) / CPU_HZ;
      this.lastTick = tick;
    }
    const drift = this.audioTime - context.currentTime;
    if (drift < 0 || drift > 0.1) this.audioTime -= drift;
    return this.audioTime;
  }
}
