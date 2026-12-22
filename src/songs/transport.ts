/**
 * The song clock. Position is in beats; it advances at (bpm / 60) × speed beats per second of `now()`.
 * Changing speed re-anchors the clock so the position never jumps.
 */
export class Transport {
  bpm = 120;
  private speedValue = 1;
  private anchorBeat = 0;
  private anchorTime = 0;
  private running = false;

  constructor(private readonly now: () => number) {}

  get playing(): boolean {
    return this.running;
  }

  get speed(): number {
    return this.speedValue;
  }

  get beatsPerSecond(): number {
    return (this.bpm / 60) * this.speedValue;
  }

  beat(at = this.now()): number {
    return this.running ? this.anchorBeat + (at - this.anchorTime) * this.beatsPerSecond : this.anchorBeat;
  }

  /** The clock time at which `beat` is reached (only meaningful while playing). */
  timeOfBeat(beat: number): number {
    return this.anchorTime + (beat - this.anchorBeat) / this.beatsPerSecond;
  }

  play(): void {
    if (this.running) return;
    this.anchorTime = this.now();
    this.running = true;
  }

  pause(): void {
    if (!this.running) return;
    this.anchorBeat = this.beat();
    this.running = false;
  }

  seek(beat: number): void {
    this.anchorBeat = beat;
    this.anchorTime = this.now();
  }

  setSpeed(speed: number): void {
    const t = this.now();
    this.anchorBeat = this.beat(t);
    this.anchorTime = t;
    this.speedValue = speed;
  }

  setBpm(bpm: number): void {
    const t = this.now();
    this.anchorBeat = this.beat(t);
    this.anchorTime = t;
    this.bpm = bpm;
  }
}
