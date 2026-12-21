// Frame-rate profile of the heaviest homestead scenes, on the e2e iPhone profile (iPhone 13) with
// the CPU slowed down 4x. Usage: npm run build && npm run perf
//
// Two things are measured, because they answer different questions:
// - Frames per second, as this browser manages them. Headless Chromium without a GPU composites
//   the canvas in software, which a phone doesn't, so the same run also times a bare canvas of
//   the same size doing almost nothing: the most this machine can show, whatever the game does.
// - Barn 89's own work per frame (update and draw), from the ?fps meter (src/ui/fpsMeter.ts).
//   That is what has to fit in 20 ms for 50 fps, and it is what fails the run if it doesn't.
import { chromium, devices } from 'playwright';
import { preview } from 'vite';

const PORT = 4181;
const BASE = `http://localhost:${PORT}/`;
const SECONDS = Number(process.env.PERF_SECONDS ?? 6);
const THROTTLE = Number(process.env.PERF_THROTTLE ?? 4);
const BUDGET = 20;
const DEVICE = devices['iPhone 13'];

const SCENES = [
  { name: 'Homestead, rain at night', query: 'weather=rain&time=night', at: [1250, 1050], walk: [1, 0.3] },
  { name: 'Homestead, storm at night', query: 'weather=storm&time=night', at: [1250, 1050], walk: [-1, 0.2] },
  { name: 'Creek woods', query: 'weather=sunny&time=afternoon', at: [700, 2480], walk: [0.6, 0.8] },
  { name: 'Creek woods in the rain', query: 'weather=rain&time=golden', at: [700, 2480], walk: [-0.6, 0.8] },
];

const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'silent' });
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const rows = [];
let ceiling = 0;
try {
  ceiling = await bareCanvas();
  for (const s of SCENES) rows.push({ scene: s.name, ...(await profile(s)) });
} finally {
  await browser.close();
  await server.close();
}

console.log(`\n${DEVICE.viewport.width}x${DEVICE.viewport.height} at ${DEVICE.deviceScaleFactor}x (iPhone 13), CPU throttled ${THROTTLE}x, ${SECONDS} s walking in each scene.`);
console.log(`A bare canvas the same size manages ${ceiling.toFixed(1)} fps here: the ceiling for this browser, not the game.\n`);
console.log('| Scene | fps | Barn 89 work per frame: avg | p95 | slowest | within 20 ms | draw calls per frame |');
console.log('|---|---|---|---|---|---|---|');
for (const r of rows)
  console.log(`| ${r.scene} | ${r.fps.toFixed(1)} | ${r.work.toFixed(1)} ms | ${r.p95.toFixed(1)} ms | ${r.worst.toFixed(1)} ms | ${r.within.toFixed(1)}% | ${Math.round(r.draws)} |`);
const over = rows.filter((r) => r.p95 > BUDGET);
if (over.length) console.log(`\nOver the ${BUDGET} ms budget: ${over.map((r) => r.scene).join(', ')}`);
process.exit(over.length ? 1 : 0);

async function throttle(ctx, page, rate) {
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
}

/** A full-screen canvas filled once a frame and nothing else, to show what the browser itself costs. */
async function bareCanvas() {
  const ctx = await browser.newContext({ ...DEVICE });
  const page = await ctx.newPage();
  await page.setContent(`<body style="margin:0"><canvas id=c style="width:100vw;height:100vh;display:block"></canvas><script>
    const c = document.getElementById('c'); c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
    const x = c.getContext('2d'); window.n = 0;
    const f = () => { n++; x.fillStyle = n % 2 ? '#86c051' : '#88c253'; x.fillRect(0, 0, c.width, c.height); requestAnimationFrame(f); };
    requestAnimationFrame(f);</script>`);
  await throttle(ctx, page, THROTTLE);
  await page.waitForTimeout(500);
  const a = await page.evaluate(() => [window.n, performance.now()]);
  await page.waitForTimeout(3000);
  const z = await page.evaluate(() => [window.n, performance.now()]);
  await ctx.close();
  return ((z[0] - a[0]) * 1000) / (z[1] - a[1]);
}

async function profile(s) {
  const ctx = await browser.newContext({ ...DEVICE, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.route('https://haveanapp-pulse-collect.vercel.app/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.addInitScript(() => localStorage.setItem('barn89.save.v1', JSON.stringify({ v: 1, explorer: 'natalie', seen: ['gift', 'welcome', 'homescreen', 'persist'] })));
  await page.goto(`${BASE}?fps&${s.query}`);
  await page.waitForTimeout(800);
  const play = await page.locator('#play-btn').boundingBox();
  await page.touchscreen.tap(play.x + play.width / 2, play.y + play.height / 2);
  await page.waitForTimeout(800);
  await page.evaluate(([x, y]) => {
    window.__b89.hub.teleport(x, y);
    window.__b89.hubView.snap();
  }, s.at);
  // Let the terrain tiles and tree sprites around this spot be drawn once before measuring.
  await page.waitForTimeout(1500);
  await throttle(ctx, page, THROTTLE);
  // Walk while measuring: the camera moving is the expensive case.
  const vw = page.viewportSize().width;
  await page.mouse.move(vw / 2, 520);
  await page.mouse.down();
  await page.mouse.move(vw / 2 + s.walk[0] * 70, 520 + s.walk[1] * 70, { steps: 4 });
  await page.evaluate(() => window.__b89.fpsMeter.reset());
  await page.waitForTimeout(SECONDS * 1000);
  const m = await page.evaluate(() => ({ all: window.__b89.fpsMeter.all, samples: window.__b89.fpsMeter.samples }));
  await page.mouse.up();
  await ctx.close();
  const sorted = [...m.samples].sort((a, b) => a - b);
  const n = Math.max(1, m.all.frames);
  return {
    fps: (1000 * n) / Math.max(1, m.all.gaps),
    work: m.all.work / n,
    p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
    worst: sorted[sorted.length - 1] ?? 0,
    within: (100 * sorted.filter((w) => w <= BUDGET).length) / Math.max(1, sorted.length),
    draws: m.all.draws / n,
  };
}
