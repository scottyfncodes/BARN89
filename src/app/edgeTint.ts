/** Seconds between looks at the scene. */
const EVERY = 0.4;
/** The smallest change (0..255, any channel) worth showing, so the strip doesn't shimmer as you walk. */
const STEP = 4;
/** Where the color is kept between launches (read in index.html). */
const KEPT = 'barn89.edge';
/** Samples across the top of the scene. */
const SAMPLES = 8;

/**
 * Some iPhones keep the status bar strip for themselves, even for a Home Screen app that asks for
 * the whole screen, and fill it with the page's theme color. This keeps that color the same as
 * the top edge of whatever is on screen: winter grass, a night sky, the arena sand.
 *
 * Some of those iPhones only look at the color once, at launch. So the homestead's color, where
 * most of the time is spent, is remembered, and index.html starts the next launch with it.
 */
export class EdgeTint {
  private readonly small = document.createElement('canvas');
  private readonly app = document.getElementById('app')!;
  private readonly meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  private wait = 0;
  private from: HTMLCanvasElement | null = null;
  private shown = [-STEP, -STEP, -STEP];

  constructor() {
    this.small.width = SAMPLES;
    this.small.height = 1;
  }

  /** `keep`: remember this color for the next launch. */
  update(dt: number, scene: HTMLCanvasElement, keep: boolean): void {
    this.wait -= dt;
    if (this.wait > 0 && scene === this.from) return;
    this.wait = EVERY;
    this.from = scene;
    const g = this.small.getContext('2d');
    if (!g || !scene.width || !scene.height) return;
    // Shrunk first, so only a few pixels are ever read back.
    g.clearRect(0, 0, SAMPLES, 1);
    g.drawImage(scene, 0, 0, scene.width, Math.max(1, Math.round(scene.height * 0.02)), 0, 0, SAMPLES, 1);
    const px = g.getImageData(0, 0, SAMPLES, 1).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 255) return; // Not painted yet.
      for (let c = 0; c < 3; c++) sum[c] += px[i + c];
    }
    const next = sum.map((v) => Math.round(v / SAMPLES));
    if (next.every((v, c) => Math.abs(v - this.shown[c]) < STEP)) return;
    this.shown = next;
    const color = `#${next.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    if (keep) {
      try {
        localStorage.setItem(KEPT, color);
      } catch {
        // Private browsing: the next launch starts with the usual color.
      }
    }
    this.meta?.setAttribute('content', color);
    document.documentElement.style.backgroundColor = color;
    // The game fades into the strip (html.strip in style.css).
    document.documentElement.style.setProperty('--edge', color);
    document.body.style.backgroundColor = color;
    // Newer Safari ignores the theme color and looks for a fixed element touching the top edge.
    this.app.style.backgroundColor = color;
  }
}
