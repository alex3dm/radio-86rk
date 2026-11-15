export interface SpeakerSink {
  setLevel(level: 0 | 1, tick: number): void;
}

export class NullSpeaker implements SpeakerSink {
  setLevel(): void {}
}
