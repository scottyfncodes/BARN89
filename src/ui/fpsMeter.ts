/**
 * The `?fps` debug overlay: frame rate, frame time (how long each frame's own work takes, and
 * the worst one lately) and canvas draw calls per frame. Off unless asked for; when it is off
 * nothing is wrapped or measured.
 */
export interface FpsStats {
  /** Frames per second, from the time between frames. */
  fps: number;
  /** Average milliseconds of work per frame (update and draw). */
  work: number;
  /** Slowest frame's work in the last stretch, in milliseconds. */
  worst: number;
  /** Average canvas draw calls per frame. */
  draws: number;
  /** Frames in the last stretch that came more than 20 ms after the one before (under 50 fps). */
  slow: number;
}

const DRAW_METHODS = ['fill', 'stroke', 'fillRect', 'strokeRect', 'drawImage', 'fillText', 'strokeText', 'putImageData'] as const;

export class FpsMeter {
  stats: FpsStats = { fps: 0, work: 0, worst: 0, draws: 0, slow: 0 };
  /** Everything measured since the last reset, for the profiling script (scripts/perf.mjs). */
  all = { frames: 0, slow: 0, work: 0, draws: 0, gaps: 0 };
  /** Work per frame since the last reset, in milliseconds (the most recent few thousand). */
  samples: number[] = [];
  private el: HTMLElement;
  private draws = 0;
  private t0 = 0;
  private last = 0;
  private acc = { frames: 0, gap: 0, work: 0, worst: 0, draws: 0, slow: 0, since: 0 };

  constructor(parent: HTMLElement) {
    const proto = CanvasRenderingContext2D.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    const count = () => this.draws++;
    for (const m of DRAW_METHODS) {
      const orig = proto[m];
      proto[m] = function (this: unknown, ...args: unknown[]) {
        count();
        return orig.apply(this, args);
      };
    }
    this.el = document.createElement('div');
    this.el.className = 'fps-meter';
    this.el.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.el);
  }

  reset(): void {
    this.all = { frames: 0, slow: 0, work: 0, draws: 0, gaps: 0 };
    this.samples = [];
  }

  begin(now: number): void {
    if (this.last) {
      const gap = now - this.last;
      this.acc.gap += gap;
      this.all.gaps += gap;
      if (gap > 20) {
        this.acc.slow++;
        this.all.slow++;
      }
    }
    this.last = now;
    this.draws = 0;
    this.t0 = performance.now();
  }

  end(): void {
    const work = performance.now() - this.t0;
    const a = this.acc;
    a.frames++;
    a.work += work;
    a.worst = Math.max(a.worst, work);
    a.draws += this.draws;
    this.all.frames++;
    if (this.samples.length < 4000) this.samples.push(work);
    this.all.work += work;
    this.all.draws += this.draws;
    if (!a.since) a.since = this.t0;
    if (this.t0 - a.since < 500) return;
    const n = a.frames;
    this.stats = {
      fps: a.gap > 0 ? Math.round((1000 * n) / a.gap) : 0,
      work: a.work / n,
      worst: a.worst,
      draws: Math.round(a.draws / n),
      slow: a.slow,
    };
    const s = this.stats;
    this.el.textContent = `${s.fps} fps  ${s.work.toFixed(1)} ms  worst ${s.worst.toFixed(1)}  ${s.draws} draws`;
    this.el.classList.toggle('low', s.fps < 50);
    this.acc = { frames: 0, gap: 0, work: 0, worst: 0, draws: 0, slow: 0, since: 0 };
  }
}
