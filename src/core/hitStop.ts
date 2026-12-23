/**
 * How long the game holds still on the best hits, in seconds: long enough to feel the axe bite and
 * the bat connect, short enough never to notice as a pause.
 */
export const HOLD = { perfectChop: 0.065, homer: 0.08, triple: 0.05 };

/** A beat of stillness at the moment of contact. Taps made during it are kept for after. */
export class HitStop {
  private left = 0;

  get holding(): boolean {
    return this.left > 1e-6;
  }

  start(seconds: number): void {
    this.left = seconds;
  }

  clear(): void {
    this.left = 0;
  }

  /** Counts down one step. True while the game should stay where it is. */
  step(dt: number): boolean {
    if (!this.holding) return false;
    this.left -= dt;
    return true;
  }
}
