// Browser checks on phone-sized viewports.
// Usage: npm run build && npm run test:e2e
// Starts `vite preview` on the built app, drives it with Playwright (touch-enabled iPhone
// profiles), and saves screenshots to test-results/.
// If Playwright can't find its own Chromium, point PW_CHROMIUM at one.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, devices } from 'playwright';
import { preview } from 'vite';

const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
const OUT = 'test-results';
// HaveAnApp Pulse (anonymous, cookieless usage counts) is the one outside origin the app may call.
const PULSE = 'https://haveanapp-pulse-collect.vercel.app/';
mkdirSync(OUT, { recursive: true });

const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'silent' });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
try {
  await installed();
  await portrait();
  await seasons();
  await christmasMorning();
  await presentsForEveryone();
  await afterChristmas();
  await offline();
  await wilderness();
  await landscape();
  await longScores();
} finally {
  await browser.close();
  await server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);

async function newPage(device, opts = {}) {
  // The service worker gets its own check (offline()); everywhere else it would only cache between runs.
  const ctx = await browser.newContext({ ...device, serviceWorkers: 'block', ...opts });
  const page = await ctx.newPage();
  // Answer Pulse here, so a test run works offline and is never counted as a visit.
  await page.route(`${PULSE}**`, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const errors = [];
  const external = [];
  const failedReq = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => !r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith(PULSE) && external.push(r.url()));
  page.on('response', (r) => r.status() >= 400 && failedReq.push(`${r.status()} ${r.url()}`));
  return { page, ctx, errors, external, failedReq };
}

function b89(page, fn, arg) {
  return page.evaluate(fn, arg);
}
function visible(page, sel) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    return !!el && !el.hidden && el.getBoundingClientRect().height > 0;
  }, sel);
}

async function drag(page, x0, y0, dx, dy, ms) {
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x0 + dx, y0 + dy, { steps: 6 });
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

async function tap(page, sel) {
  const box = await page.locator(sel).boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

/** A finger held down for a moment, as a real tap is: the screen an action opens is up before the finger lifts. */
async function press(page, sel, hold = 120) {
  const box = await page.locator(sel).boundingBox();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }] });
  await page.waitForTimeout(hold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/** First launch is a present: open it and say who is holding the phone (an index into the picker). */
async function unwrap(page, who) {
  await page.click('#gift-open');
  await page.waitForTimeout(900);
  await page.locator('.who-item').nth(who).click();
  await page.click('#who-done');
  await page.waitForTimeout(200);
  // An iPhone Safari tab is shown, once, how to keep Barn 89 on the Home Screen.
  if (await visible(page, '#homescreen')) await page.click('#homescreen [data-close]');
}

/** Plays the current family-round turn in `strokes` putts: nudges off the tee, then a tap-in. */
async function holeOut(page, strokes) {
  await tap(page, '#turn-go');
  await page.evaluate(async (strokes) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const party = window.__b89.game.party;
    const g = party.game;
    while (party.prompt === null) {
      if (g.phase === 'aim') {
        if (g.strokes < strokes - 1) g.putt(1, 0, 0.05);
        else {
          g.ball.x = g.hole.cup.x;
          g.ball.y = g.hole.cup.y + 30;
          g.putt(0, -1, 0.14);
        }
      }
      await wait(40);
    }
  }, strokes);
  await page.waitForTimeout(250);
}

/** Opened from the Home Screen: the page is screen-tall, the game fills it, and the strip iOS keeps matches the scene. */
async function installed() {
  const { page, ctx, errors } = await newPage(devices['iPhone 13']);
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.goto(`${BASE}?date=2026-12-23T10:00`);
  await page.waitForTimeout(800);
  await unwrap(page, 4);
  // Phones tint their own bars with whatever backs the page or touches its edges.
  const backs = () =>
    page.evaluate(() => [document.documentElement, document.body, document.getElementById('app'), document.getElementById('title')].map((el) => getComputedStyle(el).backgroundColor));
  await page.waitForTimeout(600);
  const title = await backs();
  check('installed: everything behind the title is the color of its sky', new Set(title).size === 1 && title[0] !== 'rgb(134, 192, 81)', title.join(' '));
  await page.click('#play-btn');
  await page.waitForTimeout(1500);
  const layout = () =>
    page.evaluate(() => {
      const c = document.getElementById('game').getBoundingClientRect();
      return { flow: getComputedStyle(document.body).position, page: document.body.offsetHeight, top: c.top, bottom: c.bottom, screen: window.innerHeight };
    });
  const full = (l) => l.flow === 'static' && l.page >= l.screen && l.top === 0 && l.bottom === l.screen;
  let l = await layout();
  check('installed: the game fills the screen', full(l), JSON.stringify(l));
  const strip = () => page.evaluate(() => ({ meta: document.querySelector('meta[name="theme-color"]').content, kept: localStorage.getItem('barn89.edge'), app: getComputedStyle(document.getElementById('app')).backgroundColor }));
  const day = await strip();
  check('installed: the status bar strip takes the color of the scene', /^#[0-9a-f]{6}$/.test(day.meta) && !!day.kept, JSON.stringify(day));
  const fade = await page.evaluate(() => {
    const s = getComputedStyle(document.getElementById('touch'), '::before');
    return { height: s.height, color: s.backgroundColor, app: getComputedStyle(document.getElementById('app')).backgroundColor };
  });
  check('installed: the scene fades into the strip', fade.height === '72px' && fade.color === fade.app, JSON.stringify(fade));
  await page.screenshot({ path: `${OUT}/p-installed.png` });
  // iOS hands over the rest of the screen a moment after launch.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  l = await layout();
  check('installed: the game grows with the screen', l.screen === 844 && full(l), JSON.stringify(l));
  // Some iPhones read the strip's color only as the page opens: it has to be in the page before the game runs.
  await page.route('**/assets/*.js', (r) => r.abort());
  await page.reload();
  const first = await strip();
  check('installed: the next launch opens with the homestead color', first.meta === first.kept && first.meta !== '#aea67d', JSON.stringify(first));
  const early = await backs();
  const kept = await page.evaluate((c) => { const d = document.createElement('i'); d.style.color = c; return d.style.color; }, first.kept);
  check('installed: that color is behind everything from the first paint', early.every((c) => c === kept), early.join(' '));
  errors.splice(0, errors.length, ...errors.filter((e) => !e.includes('ERR_FAILED')));
  check('installed: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function portrait() {
  const { page, ctx, errors, external, failedReq } = await newPage(devices['iPhone 13']);
  await page.goto(BASE);
  await page.waitForTimeout(800);
  const vw = page.viewportSize().width;

  // First launch is a present with a tag on it.
  check('first launch shows the gift tag', await visible(page, '#gift'));
  check('the tag is addressed and signed', (await page.textContent('#gift-to')).length > 2 && (await page.textContent('#gift-from')).length > 2);
  await page.screenshot({ path: `${OUT}/p-gift.png` });
  await tap(page, '#gift-open');
  await page.waitForTimeout(900);
  check('opening it asks who is opening it', (await visible(page, '#who')) && (await page.textContent('#who-title')) === "Who's opening this?");
  check('nobody is picked for them', await page.locator('#who-done').isDisabled());
  await page.locator('.who-item').nth(3).click();
  check('choosing Natalie saves the explorer', (await b89(page, () => window.__b89.store.data.explorer)) === 'natalie');
  await tap(page, '#who-done');
  await page.waitForTimeout(300);

  // In a Safari tab, the next thing is how to keep it on the Home Screen. Once.
  check('a Safari tab is shown how to add Barn 89 to the Home Screen', (await visible(page, '#homescreen')) && (await b89(page, () => window.__b89.stack.join())) === 'homescreen');
  await page.screenshot({ path: `${OUT}/p-homescreen.png` });
  await tap(page, '#homescreen [data-close]');
  await page.waitForTimeout(200);
  check('the Home Screen card is remembered as seen', await b89(page, () => window.__b89.store.data.seen.includes('homescreen')));
  await page.reload();
  await page.waitForTimeout(800);
  check('it does not come back on the next launch', !(await visible(page, '#homescreen')) && (await visible(page, '#title')));

  check('title screen shows once the gift is open', (await visible(page, '#title')) && !(await visible(page, '#gift')));
  check('title shows Barn 89 logo', (await page.textContent('.logo')).replace(/\s+/g, '') === 'BARN89');
  await page.screenshot({ path: `${OUT}/p-title.png` });

  // Explorer picker.
  await tap(page, '#who-btn');
  check('explorer picker opens', await visible(page, '#who'));
  await page.locator('.who-item').nth(4).click();
  check('choosing Grandpa saves the explorer', (await b89(page, () => window.__b89.store.data.explorer)) === 'grandpa');
  await tap(page, '#who-done');

  // Into the homestead.
  await tap(page, '#play-btn');
  await page.waitForTimeout(600);
  check('explore enters the homestead', (await b89(page, () => window.__b89.mode)) === 'hub');
  check('homestead HUD visible', await visible(page, '#hub-hud'));
  // Grandpa's golf cart is his from the start, and the ride button puts him on it or off it.
  const wheels = () => page.evaluate(() => ({ ride: window.__b89.hub.ride, pressed: document.getElementById('wheels-btn').getAttribute('aria-pressed'), shown: !document.getElementById('wheels-btn').hidden }));
  const cart = await wheels();
  check('Grandpa starts out in his golf cart, with the ride button showing it', cart.ride === 'golfcart' && cart.pressed === 'true' && cart.shown, JSON.stringify(cart));
  await tap(page, '#wheels-btn');
  await page.waitForTimeout(150);
  const afoot = await wheels();
  check('a tap on the ride button and he walks', afoot.ride === null && afoot.pressed === 'false' && afoot.shown, JSON.stringify(afoot));
  await tap(page, '#wheels-btn');
  await page.waitForTimeout(150);
  check('another tap and he is back in the cart', (await wheels()).ride === 'golfcart');
  await page.screenshot({ path: `${OUT}/p-cart.png` });
  await tap(page, '#wheels-btn');
  await page.waitForTimeout(150);
  await page.waitForTimeout(600);
  check('the bluebird has settled somewhere near the explorer', await b89(page, () => { const h = window.__b89.hub; const b = h.bluebird; return Math.hypot(b.x - h.player.x, b.y - h.player.y) < 320; }));
  const p0 = await b89(page, () => ({ x: window.__b89.hub.player.x, y: window.__b89.hub.player.y }));
  await drag(page, vw / 2, 520, 0, 70, 900);
  const p1 = await b89(page, () => ({ x: window.__b89.hub.player.x, y: window.__b89.hub.player.y }));
  check('joystick walks the explorer', p1.y - p0.y > 60, `moved ${(p1.y - p0.y).toFixed(0)}`);
  await page.screenshot({ path: `${OUT}/p-hub.png` });

  // Board and map.
  await page.click('#hub-hud [data-open="board"]');
  check('activity board opens', await visible(page, '#board'));
  check('board lists all fifteen activities', (await page.locator('#board-list li').count()) === 15);
  check('board shows Hat Day progress for all five', (await page.locator('#hatday-list li').count()) === 5);
  await page.screenshot({ path: `${OUT}/p-board.png` });
  await page.click('#board [data-close]');
  await page.click('#hub-wild');
  check('field guide opens with all sixteen species', (await visible(page, '#field')) && (await page.locator('#field-list li').count()) === 16);
  await page.click('#field [data-close]');
  await page.click('#hub-hud [data-open="map"]');
  await page.waitForTimeout(200);
  check('map opens and is drawn', (await page.evaluate(() => document.getElementById('map-canvas').getBoundingClientRect().width)) > 200);
  await page.screenshot({ path: `${OUT}/p-map.png` });
  // Tap Jay's marker (wherever he's got to) to travel.
  const jay = await page.evaluate(() => {
    const r = document.getElementById('map-canvas').getBoundingClientRect();
    const st = window.__b89.hub.npcs.find((n) => n.who === 'jay');
    const s = r.width / 2400;
    return { x: r.left + st.x * s, y: r.top + st.y * s };
  });
  await page.mouse.click(jay.x, jay.y);
  await page.waitForTimeout(400);
  check('map travel closes the map', !(await visible(page, '#map')));
  check('map travel lands next to Jay', (await b89(page, () => window.__b89.hub.nearStation?.id)) === 'mower');
  check('station prompt shows', await visible(page, '#prompt'));
  await page.screenshot({ path: `${OUT}/p-prompt.png` });

  // Yard Boss through the intro card.
  await tap(page, '#prompt-go');
  check('intro card opens', await visible(page, '#intro'));
  check('intro card says what each star takes', (await page.locator('.chal-btn.on .goals > span').allInnerTexts()).join('|').includes('In 1:16 or less'));
  check('locked challenges are disabled', (await page.locator('.chal-btn.locked').count()) === 2);
  await tap(page, '#intro-start');
  await page.waitForTimeout(500);
  check('Yard Boss starts', (await b89(page, () => window.__b89.game?.challenge)) === 'mower-1');
  check('game HUD visible', await visible(page, '#hud'));
  const cov0 = await b89(page, () => window.__b89.game.game.coverage);
  await drag(page, vw / 2, 520, 0, -60, 1500);
  const cov1 = await b89(page, () => window.__b89.game.game.coverage);
  check('driving mows the lawn', cov1 > cov0 + 0.01, `${(cov0 * 100).toFixed(1)}% -> ${(cov1 * 100).toFixed(1)}%`);
  await page.screenshot({ path: `${OUT}/p-mower.png` });
  await tap(page, '#pause-btn');
  check('pause opens', await visible(page, '#pause'));
  const t0 = await b89(page, () => window.__b89.game.game.elapsed);
  await page.waitForTimeout(500);
  check('pause freezes the clock', (await b89(page, () => window.__b89.game.game.elapsed)) === t0);
  await tap(page, '#restart-btn');
  check('restart resets the lawn', (await b89(page, () => window.__b89.game.game.coverage)) < cov1);
  await tap(page, '#pause-btn');
  await tap(page, '#quit-btn');
  check('back to the homestead from a game', (await b89(page, () => window.__b89.mode)) === 'hub');

  // Kitten Cowgirl.
  await b89(page, () => window.__b89.startChallenge('kitten-1'));
  await page.waitForTimeout(400);
  check('Kitten Cowgirl starts', (await b89(page, () => window.__b89.game?.challenge)) === 'kitten-1');
  check('whistle and treat buttons visible', await visible(page, '#actions'));
  await tap(page, '#whistle-btn');
  await page.waitForTimeout(200);
  check('whistle works', (await b89(page, () => window.__b89.game.game.player.whistleCooldown)) > 0);
  await page.screenshot({ path: `${OUT}/p-kitten.png` });

  // Mom's Barrel Pattern and Hide and Seek run out on the homestead.
  await b89(page, () => window.__b89.startChallenge('barrels-1'));
  await page.waitForTimeout(400);
  check('Barrel Pattern starts in the arena', (await b89(page, () => window.__b89.hub.mission?.kind)) === 'barrels' && (await visible(page, '#mission')));
  await page.screenshot({ path: `${OUT}/p-barrels.png` });
  await b89(page, () => window.__b89.hub.endMission());
  await b89(page, () => window.__b89.startChallenge('seek-1'));
  await page.waitForTimeout(400);
  check('Hide and Seek starts with someone hiding', (await b89(page, () => window.__b89.hub.seekHider()?.outing)) === 'seek');
  await page.screenshot({ path: `${OUT}/p-seek.png` });
  await b89(page, () => window.__b89.hub.endMission());

  // Woodpile, finished quickly with a tiny goal.
  await b89(page, () => window.__b89.startChallenge('woodpile-1'));
  await page.waitForTimeout(400);
  check('Woodpile starts', (await b89(page, () => window.__b89.game?.challenge)) === 'woodpile-1');
  check('toss button shows while aiming', await visible(page, '#toss-btn'));
  await b89(page, () => {
    window.__b89.game.game.round.goal = 2;
  });
  for (let i = 0; i < 400; i++) {
    const done = await b89(page, () => {
      const g = window.__b89.game?.game;
      if (!g) return true;
      if ((g.phase === 'aim' || g.phase === 'ready') && Math.abs(g.meter - g.sweet) < g.sweetW / 8) g.tap();
      else if (g.phase === 'slide' && Math.abs(g.slider.x - g.rowRight) < 4) g.tap();
      return document.getElementById('results') && !document.getElementById('results').hidden;
    });
    if (done) break;
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(500);
  check('finishing shows results', await visible(page, '#results'));
  const stars = await b89(page, () => window.__b89.store.data.stars['woodpile-1'] ?? 0);
  check('result stars saved', stars >= 1, `${stars} stars`);
  check('next challenge offered', await visible(page, '#next-btn'));
  await page.screenshot({ path: `${OUT}/p-results.png` });
  await tap(page, '#home-btn');
  check('results return to the homestead', (await b89(page, () => window.__b89.mode)) === 'hub');

  // The barn and arena games, and the fishing hole. Each station offers its game where it stands.
  for (const [id, x, y] of [['hoops', 1642, 2800], ['passing', 1952, 2826], ['volley', 1492, 2016], ['batting', 1930, 1596], ['fishing', 462, 2534]]) {
    await b89(page, ([x, y]) => window.__b89.hub.teleport(x, y), [x, y]);
    await page.waitForTimeout(300);
    check(`the ${id} station offers its game`, (await b89(page, () => window.__b89.hub.nearStation?.id)) === id);
    // The right person asks (Grandpa is exploring here).
    const asks = { hoops: 'Natalie', passing: 'Jay', volley: 'Natalie', batting: 'Dad', fishing: 'Dad' }[id];
    const line = await b89(page, () => document.getElementById('prompt-line').textContent);
    check(`the ${id} station is ${asks}'s`, line.startsWith(asks), line);
  }
  // Barn Hoops: pull back and down, let go, and the ball is in the air.
  await b89(page, () => window.__b89.startChallenge('hoops-1'));
  await page.waitForTimeout(500);
  check('Barn Hoops starts', (await b89(page, () => window.__b89.game?.challenge)) === 'hoops-1');
  await drag(page, vw / 2, 500, -18, 30, 250);
  await page.waitForTimeout(200);
  check('pulling back and letting go shoots the ball', (await b89(page, () => window.__b89.game.game.shots)) === 1);
  await page.screenshot({ path: `${OUT}/p-hoops.png` });
  // Arena Volleyball: the joystick walks you along the sand.
  await b89(page, () => window.__b89.startChallenge('volley-1'));
  await page.waitForTimeout(400);
  const volleyX = await b89(page, () => window.__b89.game.game.you.x);
  await drag(page, vw / 2, 500, 50, 0, 500);
  check('Arena Volleyball: dragging right walks toward the net', (await b89(page, () => window.__b89.game.game.you.x)) > volleyX + 20);
  await page.screenshot({ path: `${OUT}/p-volley.png` });
  // Batting Practice: a tap during the pitch is a swing.
  await b89(page, () => window.__b89.startChallenge('batting-1'));
  await page.waitForFunction(() => window.__b89.game?.challenge === 'batting-1' && window.__b89.game.game.phase === 'pitch', null, { timeout: 8000 });
  await page.touchscreen.tap(vw / 2, 420);
  await page.waitForTimeout(100);
  check('Batting Practice: a tap swings the bat', (await b89(page, () => window.__b89.game.game.swingAt !== null || window.__b89.game.game.last !== null)));
  await page.screenshot({ path: `${OUT}/p-batting.png` });
  // Go Long: a tap on the field throws the ball there.
  await b89(page, () => window.__b89.startChallenge('passing-1'));
  await page.waitForFunction(() => window.__b89.game?.challenge === 'passing-1' && window.__b89.game.game.phase === 'live', null, { timeout: 8000 });
  await page.touchscreen.tap(vw / 2, 330);
  await page.waitForTimeout(100);
  check('Go Long: a tap on the field throws the ball', (await b89(page, () => window.__b89.game.game.ball !== null)));
  await page.screenshot({ path: `${OUT}/p-passing.png` });
  // A pause must not leave the field deaf to taps.
  await tap(page, '#pause-btn');
  await tap(page, '#resume-btn');
  await page.waitForFunction(() => window.__b89.game.game.phase === 'live' && window.__b89.game.game.ball === null, null, { timeout: 12000 });
  await page.touchscreen.tap(vw / 2, 330);
  await page.waitForTimeout(100);
  check('Go Long: still takes a tap after a pause', (await b89(page, () => window.__b89.game.game.ball !== null)));
  // Creek Fishing: a tap on the water drops the worm there.
  await b89(page, () => window.__b89.startChallenge('fishing-1'));
  await page.waitForFunction(() => window.__b89.game?.challenge === 'fishing-1' && window.__b89.game.game.phase === 'ready', null, { timeout: 8000 });
  check('Creek Fishing starts with a full can of worms', (await b89(page, () => window.__b89.game.game.worms)) === 8);
  await page.touchscreen.tap(vw * 0.6, 560);
  await page.waitForTimeout(1500);
  const cast = await b89(page, () => { const g = window.__b89.game.game; return { phase: g.phase, x: Math.round(g.hook.x), to: Math.round(g.hook.to), d: Math.round(g.hook.d) }; });
  check('Creek Fishing: a tap on the water drops the worm there', ['wait', 'bite'].includes(cast.phase) && cast.x > 150 && cast.to > 60 && cast.d > 0, JSON.stringify(cast));
  await page.screenshot({ path: `${OUT}/p-fishing.png` });
  await tap(page, '#pause-btn');
  await tap(page, '#quit-btn');
  check('back to the homestead from the arena games', (await b89(page, () => window.__b89.mode)) === 'hub');

  // Putt-Putt: pull back and let go.
  await b89(page, () => window.__b89.startChallenge('putt-1'));
  await page.waitForTimeout(1300);
  check('Putt-Putt starts', (await b89(page, () => window.__b89.game?.challenge)) === 'putt-1');
  const ball0 = await b89(page, () => ({ ...window.__b89.game.game.ball }));
  await drag(page, vw / 2, 400, 0, 50, 400);
  await page.waitForTimeout(700);
  const putt1 = await b89(page, () => ({ strokes: window.__b89.game.game.strokes, card: window.__b89.game.game.card.length, y: window.__b89.game.game.ball.y }));
  check('pulling back and letting go putts the ball up the hole', (putt1.strokes === 1 || putt1.card === 1) && putt1.y < ball0.y - 20, JSON.stringify(putt1));
  await page.screenshot({ path: `${OUT}/p-putt.png` });

  // Family round: one phone, passed around. Started from Grandpa's intro card.
  await tap(page, '#pause-btn');
  await tap(page, '#quit-btn');
  await b89(page, () => window.__b89.hub.teleport(1965, 785));
  await page.waitForTimeout(400);
  check("Grandpa's green offers Putt-Putt", (await b89(page, () => window.__b89.hub.nearStation?.id)) === 'putt');
  await tap(page, '#prompt-go');
  await page.click('#intro-party');
  check('family round setup opens', await visible(page, '#party'));
  check('one player is not a round', await page.locator('#party-start').isDisabled());
  await page.locator('#party-who button').nth(2).click();
  check('two players can tee off', await page.locator('#party-start').isEnabled());
  await page.screenshot({ path: `${OUT}/p-party.png` });
  await page.click('#party-start');
  await page.waitForTimeout(600);
  check('the first player is called up', (await visible(page, '#turn')) && (await page.textContent('#turn-title')).startsWith('Grandpa'));
  await page.screenshot({ path: `${OUT}/p-turn.png` });
  await holeOut(page, 2);
  check('the phone goes to the next player', (await visible(page, '#turn')) && (await page.textContent('#turn-title')).startsWith('Jay'));
  await holeOut(page, 3);
  check('the scorecard comes up after the hole', (await visible(page, '#card')) && (await page.locator('#card-table tbody tr').count()) === 2);
  await page.screenshot({ path: `${OUT}/p-card.png` });
  for (let hole = 1; hole < 3; hole++) {
    await page.click('#card-next');
    await page.waitForTimeout(300);
    await holeOut(page, 2);
    await holeOut(page, 2);
  }
  check('the round ends with a winner', (await page.textContent('#card-title')) === 'Grandpa wins!');
  check('the win goes on the family tally', (await b89(page, () => window.__b89.store.data.familyWins.grandpa)) === 1);
  check('a family round never touches solo stars', (await b89(page, () => window.__b89.store.data.stars['putt-1'])) === undefined);
  await page.screenshot({ path: `${OUT}/p-card-final.png` });
  await page.click('#card-home');
  await page.waitForTimeout(300);
  check('the round ends back on the homestead', (await b89(page, () => window.__b89.mode)) === 'hub');

  // Barn Puzzles: drag a bale along its row, tap a pipe to turn it.
  const walked = await b89(page, () => ['rounds-1', 'seek-1', 'barrels-1'].map((id) => {
    const g = window.__b89;
    g.store.data.cosmetics.dirtbike = true;
    g.startChallenge(id);
    return g.hub.ride;
  }));
  check('Rounds, Hide and Seek and Barrels are on foot', walked.every((r) => r === null), JSON.stringify(walked));
  await b89(page, () => { window.__b89.store.data.cosmetics.dirtbike = false; window.__b89.hub.endMission(); window.__b89.applyLook(); });
  await b89(page, () => window.__b89.startChallenge('puzzle-1'));
  await page.waitForTimeout(900);
  check('Barn Puzzles starts', (await b89(page, () => window.__b89.game?.challenge)) === 'puzzle-1');
  const loft = await b89(page, () => {
    const v = window.__b89.game.view;
    const a = window.__b89.game.game.pieces.find((p) => p.id === 'A');
    return { x: v.bx + (a.x + 1.5) * v.cell, y: v.by + (a.y + 0.5) * v.cell, cell: v.cell, ax: a.x };
  });
  await drag(page, loft.x, loft.y, loft.cell * 1.1, 0, 200);
  await page.waitForTimeout(200);
  const slid = await b89(page, () => ({ moves: window.__b89.game.game.moves, ax: window.__b89.game.game.pieces.find((p) => p.id === 'A').x }));
  check('dragging a bale slides it along its row', slid.moves === 1 && slid.ax === loft.ax + 1, JSON.stringify(slid));
  await page.screenshot({ path: `${OUT}/p-hayloft.png` });
  await b89(page, () => { window.__b89.store.data.stars['puzzle-1'] = 1; window.__b89.startChallenge('puzzle-2'); });
  await page.waitForTimeout(900);
  const pipe = await b89(page, () => {
    const v = window.__b89.game.view;
    return { x: v.bx + 1.5 * v.cell, y: v.by + 1.5 * v.cell, mask: window.__b89.game.game.tiles[5].mask };
  });
  await page.touchscreen.tap(pipe.x, pipe.y);
  await page.waitForTimeout(200);
  const turned = await b89(page, () => ({ moves: window.__b89.game.game.moves, mask: window.__b89.game.game.tiles[5].mask }));
  check('tapping a pipe turns it', turned.moves === 1 && turned.mask !== pipe.mask, JSON.stringify(turned));
  await page.screenshot({ path: `${OUT}/p-pipes.png` });

  // Morning Rounds and the hunt.
  await b89(page, () => window.__b89.startChallenge('rounds-1'));
  await page.waitForTimeout(300);
  check('Morning Rounds shows the chore card', await visible(page, '#mission'));
  await b89(page, () => window.__b89.hub.endMission());
  await b89(page, () => window.__b89.startChallenge('hunt-1'));
  await page.waitForTimeout(300);
  check("Grandpa's hunt shows a clue", (await page.textContent('#mission-body')).length > 20);
  await page.screenshot({ path: `${OUT}/p-hunt.png` });
  await b89(page, () => window.__b89.hub.endMission());

  // Sunday at the Barn: optional, walk up to the long table.
  await b89(page, () => window.__b89.hub.teleport(1670, 2955));
  await page.waitForTimeout(300);
  check('long table offers Sunday breakfast', (await page.textContent('#act-label')) === 'Sunday breakfast');
  await tap(page, '#act-btn');
  await page.waitForTimeout(400);
  check('Sunday at the Barn opens', await visible(page, '#sunday'));
  check('the family gathers at the table', await b89(page, () => window.__b89.hub.gathered));
  await page.screenshot({ path: `${OUT}/p-sunday.png` });
  for (let i = 0; i < 40 && (await visible(page, '#sunday')); i++) {
    const n = await page.locator('#sunday-choices button').count();
    if (n) await page.locator('#sunday-choices button').nth(n - 1).click();
    else await page.click('#sunday-next');
  }
  check('Sunday ends back on the homestead', !(await visible(page, '#sunday')) && !(await b89(page, () => window.__b89.hub.gathered)));
  check("the barn's next chapter is remembered", (await b89(page, () => window.__b89.store.data.barnPlan)) === 'dance');
  check('no stars for Sunday', (await b89(page, () => Object.keys(window.__b89.store.data.stars).every((k) => !k.includes('sunday')))));

  // Blue Star workshop: sand, paint and star the cabinet with Grandpa, and it stays out front.
  await b89(page, () => window.__b89.hub.teleport(1792, 728));
  await page.waitForTimeout(300);
  check('the cabinet offers the workshop', /Grandpa|workshop/.test(await page.textContent('#act-label')));
  await tap(page, '#act-btn');
  await page.waitForTimeout(400);
  check('Blue Star workshop opens', (await b89(page, () => window.__b89.game?.challenge)) === 'workshop');
  const wb = await b89(page, () => { const v = window.__b89.game.view; const p = window.__b89.game.piece; return { x: v.px, y: v.py, w: p.w * v.s, h: p.h * v.s, s: v.s }; });
  for (let y = wb.y; y <= wb.y + wb.h; y += 7 * wb.s) await drag(page, wb.x - 4, y, wb.w + 8, 0, 10);
  check('painting covers the cabinet', await b89(page, () => window.__b89.game.game.covered));
  const db = await b89(page, () => window.__b89.game.view.doneBox());
  await page.mouse.click(db.x + db.w / 2, db.y + db.h / 2);
  await page.mouse.click(wb.x + wb.w * 0.7, wb.y + wb.h * 0.3);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/p-workshop.png` });
  await page.mouse.click(db.x + db.w / 2, db.y + db.h / 2);
  await page.waitForTimeout(500);
  check('the cabinet goes out front, back on the homestead', (await b89(page, () => window.__b89.mode)) === 'hub' && (await b89(page, () => !!window.__b89.store.data.restored.cabinet?.star)));
  check('no stars for the workshop', (await b89(page, () => !('workshop' in window.__b89.store.data.stars))));

  // Persistence across a reload.
  await page.reload();
  await page.waitForTimeout(600);
  check('the gift is only unwrapped once', (await visible(page, '#title')) && !(await visible(page, '#gift')));
  check('progress survives a reload', (await b89(page, () => window.__b89.store.data.stars['woodpile-1'] ?? 0)) >= 1);
  check('the restored cabinet survives a reload', await b89(page, () => !!window.__b89.store.data.restored.cabinet));
  check('explorer survives a reload', (await b89(page, () => window.__b89.store.data.explorer)) === 'grandpa');

  // Family scrapbook: earned pages are pasted in, announced, and shown with their photos.
  await tap(page, '#play-btn');
  await page.waitForTimeout(400);
  const pages = await b89(page, () => Object.keys(window.__b89.store.data.scrapbook));
  check('scrapbook pastes in the earned pages', pages.includes('home') && pages.includes('woodpile') && pages.includes('workshop'), pages.join(','));
  check('menu button shows there is something new', await page.evaluate(() => document.querySelector('#hub-hud [data-open="menu"]').classList.contains('news')));
  await page.click('#hub-hud [data-open="menu"]');
  await page.click('#menu-scrapbook');
  await page.waitForTimeout(300);
  check('scrapbook opens', await visible(page, '#scrapbook'));
  const book = await page.evaluate(() => {
    const got = [...document.querySelectorAll('#scrapbook-pages li.got canvas')];
    const painted = got.filter((c) => {
      const d = c.getContext('2d').getImageData(c.width / 2, c.height / 4, 1, 1).data;
      return d[3] > 0;
    }).length;
    return { got: got.length, painted, empty: document.querySelectorAll('#scrapbook-pages li.empty').length };
  });
  check('every filled page has its photo', book.got === pages.length && book.painted === book.got, JSON.stringify(book));
  check('empty pages say how to fill them', book.empty === 18 - pages.length);
  await page.screenshot({ path: `${OUT}/p-scrapbook.png` });
  await page.click('#scrapbook [data-close]');
  await page.click('#menu [data-close]');
  check('reading the scrapbook clears the dot', !(await page.evaluate(() => document.querySelector('#hub-hud [data-open="menu"]').classList.contains('news'))));

  // Back up progress, then put it back from the code.
  await page.click('#hub-hud [data-open="menu"]');
  check('the menu offers a Home Screen reminder in a Safari tab', await visible(page, '#menu-home'));
  await page.click('#menu-backup');
  await page.waitForTimeout(300);
  const code = await page.inputValue('#backup-code');
  check('Back up progress shows a Barn 89 code', (await visible(page, '#backup')) && /^B89\.1\.[\w-]+\.[0-9a-f]{8}$/.test(code), `${code.length} chars`);
  await page.screenshot({ path: `${OUT}/p-backup.png` });
  await page.click('#backup .big-btn');
  const before = await b89(page, () => JSON.stringify(window.__b89.store.data.stars));
  await page.click('#menu [data-open="restore"]');
  await page.fill('#restore-code', 'hello there');
  await page.click('#restore-check');
  check('Restore turns away something that is not a code', (await page.textContent('#restore-msg')).includes('start with B89') && !(await visible(page, '#restore-confirm')));
  await page.fill('#restore-code', `  ${code}\n`);
  await page.click('#restore-check');
  await page.waitForTimeout(200);
  const rows = await page.$$eval('#restore-table tr', (trs) => trs.map((tr) => tr.textContent.trim()));
  check('Restore shows what the code holds before replacing anything', (await visible(page, '#restore-confirm')) && rows.length === 4 && rows[0].startsWith('Stars'), rows.join(' | '));
  await page.screenshot({ path: `${OUT}/p-restore.png` });
  await b89(page, () => { window.__b89.store.data.stars = {}; window.__b89.store.save(); });
  await Promise.all([page.waitForEvent('load'), page.click('#restore-go')]);
  await page.waitForTimeout(800);
  check('Replace my progress brings the stars back', (await b89(page, () => JSON.stringify(window.__b89.store.data.stars))) === before);

  // ?fps: the frame-time overlay, for checking on a real phone.
  await page.goto(`${BASE}?fps`);
  await page.waitForTimeout(1500);
  check('?fps shows frame time and draw calls', /\d+ fps .* ms .* draws/.test((await page.textContent('.fps-meter')) ?? ''), await page.textContent('.fps-meter'));

  check('page never scrolls', (await page.evaluate(() => window.scrollY + document.documentElement.scrollTop)) === 0);
  check('no horizontal overflow', (await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)));
  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  check('no external network requests besides Pulse', external.length === 0, external.slice(0, 3).join(' '));
  check('no failed requests', failedReq.length === 0, failedReq.slice(0, 3).join(' '));
  await ctx.close();
}

async function seasons() {
  // The real calendar: Christmas Eve after sundown lights the place up without any reward.
  const { page, ctx, errors } = await newPage(devices['iPhone 13']);
  await page.goto(`${BASE}?date=2026-12-24T19:00`);
  await page.waitForTimeout(600);
  check('the tag says Merry Christmas in December', (await page.textContent('#gift-title')) === 'Merry Christmas!');
  await unwrap(page, 0);
  await tap(page, '#play-btn');
  await page.waitForTimeout(500);
  const d = await b89(page, () => window.__b89.hubView.decor);
  check('Christmas Eve evening: lights and snow come on by themselves', d.light.lamps > 0.5 && d.holiday);
  await page.screenshot({ path: `${OUT}/p-christmas.png` });
  await page.goto(`${BASE}?date=2026-10-15T11:00`);
  await page.waitForTimeout(600);
  await tap(page, '#play-btn');
  await page.waitForTimeout(500);
  const o = await b89(page, () => window.__b89.hubView.decor);
  check('October morning: pumpkins out, daylight, no Christmas', o.touch === 'pumpkins' && o.light.dark === 0 && o.light.lamps === 0 && !o.holiday);
  check('seasons: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function christmasMorning() {
  // Christmas Day, on a save that has beaten everybody: presents under the porch tree, the Music
  // switch, and the Hat Day photo.
  const { page, ctx, errors } = await newPage(devices['iPhone 13']);
  const stars = {};
  for (const id of ['kitten-1', 'kitten-2', 'mower-1', 'mower-2', 'mower-3', 'woodpile-1', 'woodpile-2', 'woodpile-3', 'rounds-1', 'hunt-1']) stars[id] = 2;
  const save = { v: 1, explorer: 'natalie', seen: ['gift', 'welcome'], stars, hunt: { found: [], done: true } };
  await page.addInitScript((d) => localStorage.getItem('barn89.save.v1') || localStorage.setItem('barn89.save.v1', JSON.stringify(d)), save);
  await page.goto(`${BASE}?date=2026-12-25T09:00`);
  await page.waitForTimeout(600);
  await tap(page, '#title-music');
  check('the title screen turns the music off by itself', await b89(page, () => !window.__b89.store.data.music && window.__b89.store.data.sound));
  await tap(page, '#title-music');
  await tap(page, '#play-btn');
  await page.waitForTimeout(500);
  check('Christmas morning: a present is waiting for whoever is exploring', await b89(page, () => window.__b89.hub.presentWaiting && window.__b89.hubView.presents.size === 0));
  await b89(page, () => { window.__b89.hub.teleport(1562, 780); window.__b89.hubView.snap(); });
  await page.waitForTimeout(400);
  check('the porch tree offers the present', (await page.textContent('#act-label')) === 'Open your present');
  // "Open it" comes up right under the finger that pressed "Open your present": the one tap must not press both.
  await press(page, '#act-btn');
  await page.waitForTimeout(700);
  check('the tag has her name on it', (await visible(page, '#gift')) && (await page.textContent('#gift-to')).includes('Natalie'));
  check('one tap shows the wrapped present and leaves it wrapped', (await page.textContent('#gift-open')) === 'Open it' && (await b89(page, () => !document.querySelector('#gift').classList.contains('opening') && window.__b89.store.data.presents.length === 0)));
  await page.click('#gift-open');
  await page.waitForTimeout(1100);
  check('unwrapping it is remembered', (await b89(page, () => window.__b89.store.data.presents.join())) === 'natalie');
  await page.screenshot({ path: `${OUT}/p-present.png` });
  await page.click('#gift-open');
  await page.waitForTimeout(500);
  check('she wears what was inside, and the prompt is gone', !(await visible(page, '#gift')) && (await b89(page, () => !window.__b89.hub.presentWaiting)) && (await page.textContent('#act-label')) !== 'Open your present');
  await page.click('#hub-hud [data-open="menu"]');
  await page.click('#menu-music');
  check('the menu has a Music switch of its own', await b89(page, () => !window.__b89.store.data.music && window.__b89.store.data.sound));
  await page.click('#menu-music');
  await page.click('#menu [data-close]');

  // Hat Day: the flash fades, and a print of the photo develops over the lawn.
  await b89(page, () => { window.__b89.hub.teleport(1210, 470); window.__b89.hubView.snap(); });
  await page.waitForTimeout(400);
  check('the front lawn offers Hat Day', (await page.textContent('#act-label')) === 'Hat Day');
  await tap(page, '#act-btn');
  await page.waitForTimeout(600);
  let print = false;
  for (let i = 0; i < 40 && (await visible(page, '#sunday')); i++) {
    if (!print && (await visible(page, '#sunday-photo'))) {
      print = true;
      await page.waitForTimeout(2200);
      await page.screenshot({ path: `${OUT}/p-hatday-photo.png` });
      check('the camera flash fades after the photo', await b89(page, () => window.__b89.hubView.flashT <= 0));
    }
    await page.click('#sunday-next');
    await page.waitForTimeout(120);
  }
  check('Hat Day hands over a print of the photo', print);
  await page.waitForTimeout(300);
  check('Hat Day is in the scrapbook', await b89(page, () => window.__b89.store.data.hatDay && 'hatday' in window.__b89.store.data.scrapbook));
  check('Christmas morning: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/** Opens the present under the porch tree for whoever is exploring. Returns the tag's name, or null. */
async function openPresent(page) {
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 10000 }).then(() => true, () => false);
  await b89(page, () => { window.__b89.hub.teleport(1562, 780); window.__b89.hubView.snap(); });
  if (!(await until(() => document.querySelector('#act-label')?.textContent === 'Open your present'))) return null;
  await press(page, '#act-btn');
  if (!(await until(() => !document.querySelector('#gift').hidden && document.querySelector('#gift-open').textContent === 'Open it'))) return null;
  const to = await page.textContent('#gift-to');
  await page.click('#gift-open');
  const who = await b89(page, () => window.__b89.store.data.explorer);
  if (!(await until((id) => window.__b89.store.data.presents.includes(id) && document.querySelector('#gift-open').textContent === 'Put it on', who))) return null;
  await page.click('#gift-open');
  if (!(await until(() => document.querySelector('#gift').hidden))) return null;
  return to;
}

async function presentsForEveryone() {
  // Christmas morning on a brand new phone: each of the five explorers finds a present with their name on it.
  const { page, ctx, errors } = await newPage(devices['iPhone 13']);
  await page.goto(`${BASE}?date=2026-12-25T09:00`);
  await page.waitForTimeout(600);
  await unwrap(page, 0);
  await tap(page, '#play-btn');
  await page.waitForTimeout(500);
  const tags = [];
  for (let i = 0; i < 5; i++) {
    if (i > 0) {
      await page.click('#hub-hud [data-open="menu"]');
      await page.click('#menu [data-open="who"]');
      await page.locator('.who-item').nth(i).click();
      await page.click('#who-done');
      await page.click('#menu [data-close]');
      await page.waitForTimeout(300);
    }
    const tag = await openPresent(page);
    if (!tag) await page.screenshot({ path: `${OUT}/p-present-${i}-failed.png` });
    tags.push(tag);
  }
  const opened = await b89(page, () => window.__b89.store.data.presents);
  check('Christmas Day: all five explorers open a present of their own', opened.length === 5 && new Set(opened).size === 5 && tags.every(Boolean), tags.join(', '));
  check('everybody wears their bandana', await b89(page, () => window.__b89.store.data.cosmetics.bandanas && !window.__b89.hub.presentWaiting));
  await page.screenshot({ path: `${OUT}/p-presents-all.png` });
  check('presents for everyone: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function afterChristmas() {
  // January 10, after Epiphany: the presents are packed away, the bandanas stay on, and the tag is the everyday one.
  const { page, ctx, errors } = await newPage(devices['iPhone 13']);
  const save = { v: 1, explorer: 'jay', seen: ['gift', 'welcome', 'homescreen'], presents: ['megan', 'jason', 'jay', 'natalie', 'grandpa'] };
  await page.addInitScript((d) => localStorage.getItem('barn89.save.v1') || localStorage.setItem('barn89.save.v1', JSON.stringify(d)), save);
  await page.goto(`${BASE}?date=2027-01-10T11:00`);
  await page.waitForTimeout(600);
  await tap(page, '#play-btn');
  await page.waitForTimeout(500);
  check('January 10: the presents are gone from the porch tree', await b89(page, () => window.__b89.hubView.presents === null && !window.__b89.hub.presentWaiting));
  await b89(page, () => { window.__b89.hub.teleport(1562, 780); window.__b89.hubView.snap(); });
  await page.waitForTimeout(400);
  check('nothing to open under the tree', (await page.textContent('#act-label')) !== 'Open your present');
  check('the bandanas stay on', await b89(page, () => window.__b89.store.data.presents.length === 5 && window.__b89.store.data.cosmetics.bandanas));
  await page.click('#hub-hud [data-open="menu"]');
  await page.click('#menu-gift');
  await page.waitForTimeout(500);
  check('the gift tag reads its everyday line in January', (await page.textContent('#gift-title')) === 'For all of you');
  check('after Christmas: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function offline() {
  // The built app keeps itself: after one visit it opens again with no signal at all.
  const { page, ctx, errors } = await newPage(devices['iPhone 13'], { serviceWorkers: 'allow' });
  await page.goto(BASE);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
  const cached = await page.evaluate(async () => {
    const urls = [];
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) urls.push(r.url);
    return urls;
  });
  check('the service worker keeps the app shell, code and icons', cached.some((u) => u.endsWith('/')) && cached.some((u) => /assets\/index-.*\.js$/.test(u)) && cached.some((u) => u.endsWith('icon-192.png')), `${cached.length} files`);
  check('nothing from Pulse is ever cached', !cached.some((u) => u.includes('haveanapp')));
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForTimeout(800);
  check('with the network off, Barn 89 reloads and opens', (await visible(page, '#gift')) && (await page.textContent('#gift-title')).length > 0);
  await unwrap(page, 1);
  await tap(page, '#play-btn');
  await page.waitForTimeout(500);
  check('offline: the homestead plays', await b89(page, () => window.__b89.mode === 'hub'));
  // A new version comes out while the game is open: the title offers it, and one tap brings it in.
  await ctx.setOffline(false);
  const built = readFileSync('dist/sw.js', 'utf8');
  try {
    writeFileSync('dist/sw.js', built.replace(/const VERSION = "[^"]+"/, 'const VERSION = "next"'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForFunction(() => !document.getElementById('update-btn').hidden, null, { timeout: 8000 });
    check('update: nothing pops up in the middle of play', !(await visible(page, '#update-btn')) && (await b89(page, () => window.__b89.mode)) === 'hub');
    await page.evaluate(() => document.getElementById('menu-title').click());
    await page.waitForTimeout(300);
    check('update: the title offers the new version', await visible(page, '#update-btn'));
    await page.screenshot({ path: `${OUT}/p-update.png` });
    await Promise.all([page.waitForEvent('load'), tap(page, '#update-btn')]);
    await page.waitForTimeout(500);
    const kept = await page.evaluate(() => caches.keys());
    check('update: one tap switches to it', kept.join() === 'barn89-next' && !(await visible(page, '#update-btn')), kept.join());
    check('update: progress is kept', await b89(page, () => window.__b89.store.data.seen.includes('gift')));
  } finally {
    writeFileSync('dist/sw.js', built);
  }
  check('offline: no console errors', errors.filter((e) => !/net::ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e)).length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function wilderness() {
  // The treehouse (the existing one, up its ladder), the hens' second button, rain and night.
  const { page, ctx, errors } = await newPage(devices['iPhone 13']);
  await page.addInitScript(() => localStorage.setItem('barn89.save.v1', JSON.stringify({ v: 1, explorer: 'natalie', seen: ['gift', 'welcome'] })));
  await page.goto(`${BASE}?date=2026-07-04T15:00&weather=sunny`);
  await page.waitForTimeout(600);
  await tap(page, '#play-btn');
  await page.waitForTimeout(500);
  await b89(page, () => {
    window.__b89.hub.teleport(1186, 986);
    window.__b89.hubView.snap();
  });
  await page.waitForTimeout(300);
  check('treehouse: "Climb up" at the ladder', (await visible(page, '#act-btn')) && (await page.textContent('#act-label')) === 'Climb up');
  await press(page, '#act-btn');
  await page.waitForTimeout(600);
  check('treehouse: climbing up opens the room', (await b89(page, () => document.body.dataset.scene)) === 'treehouse');
  await page.screenshot({ path: `${OUT}/p-treehouse.png` });
  // Tap the binoculars on the sill: the lookout, then back, then climb down.
  const box = await page.locator('#game').boundingBox();
  await page.touchscreen.tap(box.x + box.width * 0.555, box.y + box.height * 0.35);
  await page.waitForTimeout(400);
  const look = await b89(page, () => window.__b89.game.mode);
  check('treehouse: the binoculars open the lookout', look === 'lookout', look);
  await page.screenshot({ path: `${OUT}/p-lookout.png` });
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 60);
  await page.waitForTimeout(300);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 60);
  await page.waitForTimeout(600);
  check('treehouse: "Climb down" goes back to the homestead', (await b89(page, () => window.__b89.mode)) === 'hub');
  // Among the hens: two buttons, feed on one of them.
  await b89(page, () => {
    const h = window.__b89.hub;
    const hen = h.flock.hens[2];
    h.teleport(hen.x, hen.y + 30);
    h.flock.eggs.push({ x: h.player.x + 8, y: h.player.y, brown: true });
    window.__b89.hubView.snap();
  });
  await page.waitForTimeout(300);
  const two = (await visible(page, '#act-btn')) && (await visible(page, '#act2-btn'));
  check('hens: an egg on the big button and feed on the small one', two && (await page.textContent('#act-label')) === 'Pick up egg' && (await page.textContent('#act2-label')) === 'Scatter feed');
  await press(page, '#act-btn');
  await page.waitForTimeout(300);
  check('hens: tapping picks the egg up', (await b89(page, () => window.__b89.hub.flock.eggs.length)) === 0);
  await page.screenshot({ path: `${OUT}/p-hens.png` });
  // The kids off on one of their own adventures: walk up, they say hi, and you can join in.
  const started = await b89(page, () => {
    const h = window.__b89.hub;
    const f = h.family;
    if (!f.startAdventure(h.npcs, 'fort')) return false;
    for (const n of f.adv.kids) {
      const s = f.adv.def.stand[n.who];
      n.x = s.x;
      n.y = s.y;
    }
    return true;
  });
  await page.waitForTimeout(400);
  check('adventure: the kids get to their fort', started && (await b89(page, () => window.__b89.hub.family.adv?.phase)) === 'play');
  await b89(page, () => {
    const h = window.__b89.hub;
    const k = h.family.adv.kids[0];
    h.teleport(k.x, k.y + 60);
    window.__b89.hubView.snap();
  });
  await page.waitForTimeout(400);
  const joinBtn = (await page.textContent('#act-label')) === 'Join in' ? '#act-btn' : (await page.textContent('#act2-label')) === 'Join in' ? '#act2-btn' : null;
  check('adventure: walking up offers "Join in"', !!joinBtn);
  if (joinBtn) await press(page, joinBtn);
  await page.waitForTimeout(300);
  check('adventure: joining in', await b89(page, () => window.__b89.hub.family.adv?.joined === true));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/p-adventure.png` });
  for (const [q, name] of [
    ['weather=rain', 'rain'],
    ['weather=storm', 'storm'],
    ['weather=snow', 'snow'],
    ['time=night', 'night'],
    ['time=golden', 'golden'],
  ]) {
    await page.goto(`${BASE}?date=2026-07-04T15:00&${q}`);
    await page.waitForTimeout(600);
    await tap(page, '#play-btn');
    await page.waitForTimeout(800);
    const d = await b89(page, () => ({ w: window.__b89.hubView.decor.weather, l: window.__b89.hubView.decor.light }));
    const ok = name === 'snow' ? d.w.snow > 0.3 && d.w.cover > 0.5 : name === 'rain' ? d.w.rain > 0.5 : name === 'storm' ? d.w.storm > 0.5 : name === 'night' ? d.l.dark > 0.5 && d.l.lamps > 0.5 : d.l.warm > 0.05 && d.l.dark < 0.3;
    check(`?${q} shows ${name}`, ok);
    await page.screenshot({ path: `${OUT}/p-${name}.png` });
  }
  check('wilderness: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/** The longest a game's clock and score get, on a narrow iPhone: both have to be readable in full. */
async function longScores() {
  const { page, ctx, errors } = await newPage(devices['iPhone SE']);
  await page.setViewportSize({ width: 375, height: 547 });
  await page.addInitScript(() => localStorage.setItem('barn89.save.v1', JSON.stringify({ v: 1, explorer: 'natalie', seen: ['gift', 'welcome', 'homescreen', 'persist'] })));
  await page.goto(BASE);
  await page.waitForTimeout(500);
  await page.click('#play-btn');
  const longest = { 'woodpile-1': ['1:34', '100% neat'], 'kitten-1': ['12:34', '2450 pts'], 'mower-1': ['2:30 left', '+15s'], 'putt-1': ['Par 3 · +12', '14 strokes'], 'puzzle-1': ['Par 24', '136 moves'] };
  for (const [id, text] of Object.entries(longest)) {
    await b89(page, (c) => window.__b89.startChallenge(c), id);
    await page.waitForTimeout(150);
    const cut = await page.evaluate((text) => {
      // Paused, so the game doesn't write its own numbers back.
      window.__b89.pauseGame();
      const els = ['time', 'score'].map((id) => document.getElementById(id));
      els.forEach((el, i) => (el.textContent = text[i]));
      const right = document.querySelector('#hud .stat').getBoundingClientRect();
      const left = document.querySelector('#hud .objective').getBoundingClientRect();
      const out = els.filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible').map((el) => el.id);
      if (right.left < left.right) out.push('overlap');
      return out.join(', ');
    }, text);
    check(`narrow phone: clock and score fit in ${id}`, cut === '', cut);
  }
  check('narrow phone: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function landscape() {
  const { page, ctx, errors } = await newPage(devices['iPhone 13 landscape']);
  await page.goto(`${BASE}?date=2026-07-04T10:00`);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/l-gift.png` });
  check('landscape: the tag drops the Christmas greeting out of season', (await visible(page, '#gift')) && (await page.textContent('#gift-title')) !== 'Merry Christmas!');
  await unwrap(page, 1);
  await page.screenshot({ path: `${OUT}/l-title.png` });
  const fits = await page.evaluate(() => {
    const head = document.querySelector('#title .title-head').getBoundingClientRect();
    const r = document.querySelector('#title-controls').getBoundingClientRect();
    return head.top >= 0 && head.bottom <= r.top + 1 && r.bottom <= window.innerHeight + 1;
  });
  check('landscape: the title lettering and buttons fit', fits);
  const roomy = await page.evaluate(() => {
    const b = document.getElementById('update-btn');
    b.hidden = false;
    const head = document.querySelector('#title .title-head').getBoundingClientRect();
    const r = document.querySelector('#title-controls').getBoundingClientRect();
    b.hidden = true;
    return head.bottom <= r.top + 1 && r.bottom <= window.innerHeight + 1;
  });
  check('landscape: the title still fits with the update button', roomy);
  await page.click('#play-btn');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/l-hub.png` });
  // The welcome is up: it may not sit on a counter or a button.
  check('landscape: the welcome covers no counter or button', (await underToast(page)) === '', await underToast(page));
  await mapFits(page);
  for (const id of ['kitten-1', 'mower-1', 'woodpile-1', 'putt-1', 'puzzle-1', 'hoops-1', 'volley-1', 'batting-1', 'passing-1', 'fishing-1']) {
    await b89(page, (c) => window.__b89.startChallenge(c), id);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/l-${id}.png` });
    check(`landscape: ${id} runs`, (await b89(page, () => window.__b89.mode)) === 'game');
    const covered = await underToast(page, '<b>Rotten log!</b>Soft, mossy logs go on the burn pile. Tap <em>Toss rotten</em>.');
    check(`landscape: a toast covers no counter in ${id}`, covered === '', covered);
  }
  // Woodpile's coaching keeps to the right of the "Split, Stack" steps drawn at the top left.
  await b89(page, () => window.__b89.startChallenge('woodpile-1'));
  await page.waitForTimeout(500);
  const tip = await page.evaluate(() => {
    const r = document.getElementById('hint').getBoundingClientRect();
    return { left: r.left / window.innerWidth, right: r.right / window.innerWidth };
  });
  check('landscape: Woodpile tips keep off the steps', tip.left >= 0.43 && tip.right <= 1, JSON.stringify(tip));
  await b89(page, () => window.__b89.startTreehouse());
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/l-treehouse.png` });
  check('landscape: the treehouse opens', (await b89(page, () => document.body.dataset.scene)) === 'treehouse');
  // The smallest iPhone, sideways.
  await page.setViewportSize({ width: 667, height: 331 });
  await b89(page, () => window.__b89.enterHub());
  await page.waitForTimeout(500);
  await mapFits(page);
  check('landscape: no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/** Names whatever at the top of the screen the toast is sitting on ('' for nothing). Puts one up first if given. */
async function underToast(page, html) {
  return page.evaluate((html) => {
    const toast = document.getElementById('toast');
    if (html) window.__b89.toast.show(html, 1);
    const t = toast.getBoundingClientRect();
    return [...document.querySelectorAll('.hud:not([hidden]) .pill, .hud:not([hidden]) .bar, .hud:not([hidden]) .pips, .hud:not([hidden]) .round-btn, #wheels-btn')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && Math.min(r.right, t.right) - Math.max(r.left, t.left) > 1 && Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top) > 1;
      })
      .map((el) => el.id || el.getAttribute('aria-label') || el.className)
      .join(', ');
  }, html);
}

/** Opens the map and checks that all of it, and the way out, are on the screen. */
async function mapFits(page) {
  const { width, height } = page.viewportSize();
  await page.click('#hub-hud [data-open="map"]');
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/l-map-${width}.png` });
  const off = await page.evaluate(() =>
    ['#map-canvas', '#map [data-close]'].filter((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return r.top < 0 || r.left < 0 || r.bottom > window.innerHeight || r.right > window.innerWidth;
    }),
  );
  check(`landscape: the whole map and Close fit at ${width}x${height}`, off.length === 0, off.join(', '));
  await page.click('#map [data-close]');
  await page.waitForTimeout(150);
}
