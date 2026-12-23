import './core/polyfill';
import './style.css';
import { KittenScene } from './app/kittenScene';
import { $, formatTenths, Hint, setText, show, starRow, starSvg, Toast } from './app/dom';
import { EdgeTint } from './app/edgeTint';
import { Hero } from './app/hero';
import { Hud } from './app/hud';
import { paintMap, type MapHit } from './app/mapScreen';
import { MowerScene } from './app/mowerScene';
import type { GameScene, SceneContext, SceneResult } from './app/scene';
import { PuttPartyScene } from './app/puttPartyScene';
import { BattingScene } from './app/battingScene';
import { HoopsScene } from './app/hoopsScene';
import { FishingScene } from './app/fishingScene';
import { PassingScene } from './app/passingScene';
import { PuttScene } from './app/puttScene';
import { VolleyScene } from './app/volleyScene';
import { PuzzleScene } from './app/puzzleScene';
import { PUZZLE_ROUNDS } from './games/puzzle/puzzle';
import { WoodScene } from './app/woodScene';
import { WorkshopScene } from './app/workshopScene';
import { TreehouseScene } from './app/treehouseScene';
import { treasure, TREASURE_COUNT } from './content/treasures';
import { KEEPSAKES } from './content/adventures';
import { joinRounds } from './games/putt/party';
import { PUTT_ROUNDS } from './games/putt/putt';
import { BATTING_ROUNDS } from './games/sports/batting';
import { HOOPS_ROUNDS } from './games/sports/hoops';
import { FISHING_ROUNDS } from './games/fishing/fishing';
import { PASSING_ROUNDS } from './games/sports/passing';
import { VOLLEY_ROUNDS } from './games/sports/volley';
import { Sfx } from './audio/sfx';
import {
  ACTIVITIES,
  activity,
  activityStars,
  ALL_CHALLENGES,
  CAT_COUNT,
  challenge as challengeDef,
  FAMILY_ROUND_TIE,
  FAMILY_ROUND_WINS,
  hostFor,
  hostNames,
  HOWTO,
  isUnlocked,
  MAX_STARS,
  ORNAMENT_COUNT,
  REWARDS,
  rewardUnlocked,
  RIDE_IDS,
  nextWheels,
  rideUnlocked,
  setWheels,
  totalStars,
  unlockedRewards,
  wheelsFor,
  wheelsOn,
  type GameId,
} from './content/activities';
import { starGoals } from './content/goals';
import { BIKES, RIDES, rideForRace, WHEELS_NOUN, wheelsSpec, type RideId, type WheelsId } from './content/rides';
import { drawRide, RIDE_BOX } from './render/vehicles';
import { PIECES } from './content/blueStar';
import { greeting, PERKS } from './content/explorers';
import { CHIHUAHUAS, DOGS, DONKEYS, FAMILY, FAMILY_ORDER, GIFT, PRESENTS, type FamilyId, type HatKind } from './content/cast';
import { SaveStore, type SaveData } from './core/save';
import { decodeBackup, encodeBackup, summarize, type BackupProblem, type BackupSummary } from './core/backup';
import { iosSafariTab } from './core/device';
import { toastSpot, type TopRow } from './core/toastSpot';
import { clockNow, seasonAt, seasonOf } from './content/seasons';
import { Sky } from './content/sky';
import { fillPages, PAGES, prettyDay, type PageDef } from './content/scrapbook';
import { paintPage } from './app/scrapbookView';
import { shade } from './render/furniture';
import { BARN_PLAN_LABEL, BARN_PLAN_SIGN, sundayScript, type Beat } from './content/sunday';
import { PERSONALITIES } from './games/kitten/kittenTypes';
import { LEVELS } from './games/kitten/levels';
import { MOW_LEVELS } from './games/mower/levels';
import { WOOD_ROUNDS } from './games/woodpile/woodpile';
import { Homestead, LONG_TABLE, type HubEvent } from './hub/homestead';
import { HubView } from './hub/hubView';
import { BARREL_STAR_TIMES, BARRELS, HUNT_ITEMS, LOCKBOX_CODE, RACE_GATES, RACE_LAPS, ROUNDS_TASKS, SEEK_ROUNDS, SEEK_STAR_TIMES, SNIFF_COST, timeStars } from './hub/missions';
import { beaten, beatenCount, hatDayReady, hatDayScript, HAT_ORDER, PRIMARY_GAME, SILLY_HAT_NAME, type HatBeat } from './content/hatday';
import { SPECIES, SPECIES_COUNT, species } from './content/wildlife';
import { paintSpecies } from './render/wildlife';
import { drawDog, drawDonkey } from './render/animals';
import { drawKittenFigure } from './render/characters';
import { cleanName, NAME_MAX, NAMEABLE, NAMED_BY_FAMILY, nameFor } from './content/names';
import { paintPortrait } from './render/people';
import type { Decor } from './render/worldView';
import { Controls } from './ui/input';
import { FpsMeter } from './ui/fpsMeter';
import { sharedWorld } from './world/shared';

const STEP = 1 / 60;
/** A phone held sideways; the same test as the landscape rules in style.css. */
const sideways = window.matchMedia('(orientation: landscape) and (max-height: 500px)');
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// --- Core objects ----------------------------------------------------------------------------
const store = new SaveStore();
const sfx = new Sfx();
sfx.setMuted(!store.data.sound);
sfx.setMusic(store.data.music);
const shared = sharedWorld();
const canvas = $<HTMLCanvasElement>('game');
const controls = new Controls($('touch'), $('stick-base'), $('stick-knob'));
const hud = new Hud();
const toast = new Toast($('toast'), placeToast);
const hint = new Hint($('hint'));

/** The day going round and the weather (see content/sky.ts). */
const sky = new Sky(clockNow(), location.search);

const hub = new Homestead(shared, {
  explorer: store.data.explorer,
  ornaments: store.data.ornaments,
  discoveries: store.data.discoveries,
  huntFound: store.data.hunt.found,
  wildlife: store.data.wildlife,
  treasures: store.data.treasures,
  keepsakes: store.data.keepsakes,
  season: seasonOf(clockNow()),
});
const hubView = new HubView(canvas, hub);
hubView.calm = reducedMotion;
hubView.overview = new URLSearchParams(location.search).has('overview');
for (const c of store.data.pets) hubView.petted.add(c);
const ctx: SceneContext = { canvas, controls, sfx, hud, toast, hint, caches: hubView.sharedCaches };

controls.bindButton($('whistle-btn'), 'whistle');
controls.bindButton($('treat-btn'), 'treat');
controls.bindButton($('act-btn'), 'act');
controls.bindButton($('act2-btn'), 'act2');
controls.bindButton($('toss-btn'), 'toss');

type Mode = 'title' | 'hub' | 'game';
let mode: Mode = 'title';
let game: GameScene | null = null;
let paused = false;
let resultsUp = false;
/** Screens open over the current mode, top last. */
const stack: string[] = [];
let acc = 0;
let last = performance.now();
let playT = 0;
/** The first visit starts quietly: scrapbook notes wait until this far into play. */
let pagesHeldFor = 0;
let lastStation: string | null = null;
let lastAction = '';
let lastMission = '';
let motoEngine = false;
let mapHits: MapHit[] = [];
let introActivity: GameId = 'kitten';
let introChallenge = '';
/** Where the explorer stood when they went off to play a minigame; they come back to it. */
let returnSpot: { x: number; y: number } | null = null;
/** Whose game was just played well enough to earn a star (they're pleased about it). */
let cheerFor: FamilyId | null = null;
const dial = [0, 0];
/** The Hat Day scene is playing (hats go on one at a time, so applyLook leaves them be). */
let hatDayRunning = false;
/** Seconds until the coyotes next tune up (evenings only). */
let coyoteT = 25;
const top = (): string | undefined => stack[stack.length - 1];
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

// --- Cosmetics and decorations ---------------------------------------------------------------
function decor(): Decor {
  const u = unlockedRewards(store.data);
  const c = store.data.cosmetics;
  const now = seasonAt(clockNow());
  return {
    // The day lights the place up on its own (see syncSky); the reward keeps it golden all day.
    evening: c.evening && u.has('evening'),
    light: sky.light,
    weather: mode === 'hub' || mode === 'title' ? sky.weather : undefined,
    fixedBulbs: store.data.hunt.done,
    holiday: now.christmas || (c.holiday && u.has('holiday')),
    touch: now.touch,
    sign: store.data.barnPlan ? BARN_PLAN_SIGN[store.data.barnPlan] : null,
    restored: store.data.restored,
  };
}

function explorerHat(): HatKind | undefined {
  const h = store.data.cosmetics.hat;
  if (h === 'default') return undefined;
  const r = REWARDS.find((x) => x.hat === h);
  return r && rewardUnlocked(store.data, r) ? h : undefined;
}

function applyLook(): void {
  grantRides();
  const u = unlockedRewards(store.data);
  const c = store.data.cosmetics;
  if (c.mower !== 'red' && !u.has(`mower-${c.mower}`)) c.mower = 'red';
  if (c.ride && !u.has('ride-deputy')) c.ride = false;
  for (const id of RIDE_IDS) if (c[id] && !u.has(id)) c[id] = false;
  // The explorer rides whatever they have out (their own ride, or a kid's bicycle); in a race, everyone rides the race's.
  const m = hub.mission;
  // Barrels, the rounds and hide and seek are on foot, so the clock measures the player and not the ride.
  const ride: WheelsId | null = m?.kind === 'race' ? m.ride : m?.kind === 'barrels' || m?.kind === 'rounds' || m?.kind === 'seek' ? null : wheelsOn(store.data, store.data.explorer);
  hub.raceOpen = RIDE_IDS.some((id) => rideUnlocked(store.data, id));
  hub.ride = ride;
  hubView.ride = ride;
  hub.speedBase = ride ? wheelsSpec(ride).speed : 260;
  hub.player.maxSpeed = hub.speedBase;
  hub.player.accel = ride ? wheelsSpec(ride).accel : undefined;
  paintWheels();
  hubView.decor = decor();
  hubView.hat = explorerHat();
  hubView.mowerPaint = c.mower;
  hubView.untried = new Set(ACTIVITIES.filter((a) => activityStars(store.data, a.id).got === 0).map((a) => a.id));
  // Hat Day: open once everyone's been beaten; the hats stay on afterwards unless switched off.
  hub.hatDayOpen = hatDayReady(store.data);
  hubView.hatDayCall = hub.hatDayOpen && !store.data.hatDay;
  if (!hatDayRunning) {
    hubView.hatsOn.clear();
    if (store.data.hatDay && c.silly) for (const id of [...FAMILY_ORDER, 'dogs']) hubView.hatsOn.add(id);
  }
  syncPresents();
  checkScrapbook();
}

/**
 * Christmas morning through Epiphany the presents are out under Grandpa's porch tree, and the one
 * with the explorer's name on it can be opened. Whoever has opened theirs wears what was inside.
 */
function syncPresents(): void {
  const opened = new Set(store.data.presents);
  const out = seasonAt(clockNow()).presents;
  hubView.presents = out ? opened : null;
  hub.presentWaiting = out && !opened.has(store.data.explorer);
  hubView.presentCall = hub.presentWaiting;
  for (const id of FAMILY_ORDER) {
    if (opened.has(id) && store.data.cosmetics.bandanas) FAMILY[id].look.bandana = PRESENTS[id].color;
    else delete FAMILY[id].look.bandana;
  }
}

// --- Family scrapbook ------------------------------------------------------------------------
/** Pages pasted in but not yet announced on the homestead. */
let pendingPages: PageDef[] = [];

/** Pastes in any page the save has earned since last time, to be announced when it's quiet. */
function checkScrapbook(): void {
  const fresh = fillPages(store.data, clockNow());
  if (!fresh.length) return;
  store.save();
  pendingPages.push(...fresh);
  markNews();
}

const unreadPages = (): PageDef[] => PAGES.filter((p) => store.data.scrapbook[p.id] && !store.data.seen.includes(`page-${p.id}`));

function markNews(): void {
  document.querySelector('#hub-hud [data-open="menu"]')?.classList.toggle('news', unreadPages().length > 0);
}

/** One note for whatever's new, once nothing else is being said and no screen is open. */
function announcePages(): void {
  if (!pendingPages.length || playT < pagesHeldFor || mode !== 'hub' || stack.length || toast.busy || hub.mission) return;
  const [first, ...rest] = pendingPages;
  pendingPages = [];
  toast.show(
    rest.length
      ? `<b>${rest.length + 1} new pages in the scrapbook</b>${first.title}, ${rest[0].title}${rest.length > 1 ? ' and more' : ''}. They're in the menu.`
      : `<b>New page in the scrapbook</b>${first.title}. It's in the menu.`,
    4.2,
  );
  sfx.discover();
  hub.holdFinds = Math.max(hub.holdFinds, 4.6);
}

/** Christmas morning, once for each person: there is something under the tree with their name on it. */
function announcePresent(): void {
  if (!hub.presentWaiting || mode !== 'hub' || stack.length || toast.busy || hub.mission) return;
  if (!store.addTo('seen', `present-note-${store.data.explorer}`)) return;
  toast.show(`<b>Presents under the tree</b>One of them has your name on it. They are by Grandpa's porch.`, 4.6);
  sfx.discover();
  hub.holdFinds = Math.max(hub.holdFinds, 5);
}

function buildScrapbook(): void {
  const s = store.data;
  const got = PAGES.filter((p) => s.scrapbook[p.id]);
  $('scrapbook-sub').textContent = got.length === PAGES.length ? `Every page filled. ${PAGES.length} of ${PAGES.length}.` : `${got.length} of ${PAGES.length} pages filled in.`;
  const unread = new Set(unreadPages().map((p) => p.id));
  const ol = $('scrapbook-pages');
  ol.innerHTML = '';
  const paint: [HTMLCanvasElement, PageDef][] = [];
  for (const p of PAGES) {
    const li = document.createElement('li');
    const day = s.scrapbook[p.id];
    if (day) {
      li.className = 'got';
      const c = document.createElement('canvas');
      c.className = 'photo';
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', p.title);
      const h = document.createElement('h3');
      h.textContent = p.title;
      if (unread.has(p.id)) h.insertAdjacentHTML('beforeend', '<span class="new">New</span>');
      const cap = document.createElement('p');
      cap.textContent = p.caption(s);
      const t = document.createElement('time');
      t.dateTime = day;
      t.textContent = prettyDay(day);
      li.append(c, h, cap, t);
      paint.push([c, p]);
    } else {
      li.className = 'empty';
      li.innerHTML = '<div class="slot" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
      const hint = document.createElement('p');
      hint.textContent = p.hint;
      li.append(hint);
    }
    ol.append(li);
  }
  requestAnimationFrame(() => {
    for (const [c, p] of paint) paintPage(c, p.id, s);
  });
  for (const id of unread) store.addTo('seen', `page-${id}`);
  markNews();
}

/**
 * A newly unlocked ride goes straight into use, once (after that its switch in Rewards is the
 * player's). Also covers saves that already had the stars before the ride existed.
 */
function grantRides(): void {
  let changed = false;
  for (const id of RIDE_IDS) {
    if (!rideUnlocked(store.data, id) || store.data.seen.includes(`ride-${id}`)) continue;
    store.data.seen.push(`ride-${id}`);
    store.data.cosmetics[id] = true;
    changed = true;
  }
  if (changed) store.save();
}

/** Announce rewards that became available since `before`. */
function announceUnlocks(before: Set<string>): string[] {
  const after = unlockedRewards(store.data);
  const fresh = REWARDS.filter((r) => after.has(r.id) && !before.has(r.id));
  applyLook();
  return fresh.map((r) => r.name);
}

// --- Layout ------------------------------------------------------------------------------------
/** Safe-area insets in CSS pixels (notch, home indicator), read from a probe styled with env(). */
function safeInsets(): { top: number; right: number; bottom: number; left: number } {
  const s = getComputedStyle($('safe-probe'));
  return { top: parseFloat(s.paddingTop) || 0, right: parseFloat(s.paddingRight) || 0, bottom: parseFloat(s.paddingBottom) || 0, left: parseFloat(s.paddingLeft) || 0 };
}

/** A quick fade up from dark when the scene changes. Instant, so it never delays a tap. */
function reveal(): void {
  if (reducedMotion) return;
  const el = $('curtain');
  el.classList.add('on');
  void el.offsetWidth;
  el.classList.remove('on');
}

function insetTop(): number {
  const el = mode === 'game' ? hud.root : $('hub-hud');
  if (el.hidden) return 0;
  return el.getBoundingClientRect().bottom;
}

function resize(): void {
  // The installed page can be taller than the screen (style.css); the keyboard may leave it scrolled.
  if (window.scrollY && !(document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement)) window.scrollTo(0, 0);
  // Fill the whole app area. On iPhone the visual viewport can come up shorter than the screen
  // (Safari's collapsed toolbar, the home indicator), which left a bare strip along the bottom.
  const box = $('app').getBoundingClientRect();
  const vv = window.visualViewport;
  const w = Math.round(Math.max(box.width, vv?.width ?? 0) || window.innerWidth);
  const h = Math.round(Math.max(box.height, vv?.height ?? 0, window.innerHeight));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const dpr = window.devicePixelRatio || 1;
  const inset = insetTop();
  const safe = safeInsets();
  // An installed iPhone app, upright, with nothing to clear at the top: iOS has kept the status bar strip.
  document.documentElement.classList.toggle('strip', document.documentElement.classList.contains('installed') && h > w && safe.top === 0);
  if (mode === 'game' && game) game.resize(w, h, dpr, inset);
  else {
    hubView.resize(w, h, dpr);
    const missionBottom = $('mission').hidden ? inset : $('mission').getBoundingClientRect().bottom;
    const dialog = top() === 'sunday' ? document.querySelector('#sunday .dialog')!.getBoundingClientRect().height + 16 : 0;
    const bottom = dialog || ($('prompt').hidden ? 0 : $('prompt').getBoundingClientRect().height);
    hubView.insets = { top: mode === 'hub' ? missionBottom : 0, bottom };
    // Edge markers stay clear of the notch, the home indicator and the prompt card.
    hubView.guideRect = { left: safe.left, top: missionBottom + 6, right: w - safe.right, bottom: h - Math.max(safe.bottom, bottom ? bottom + 14 + safe.bottom : 0) };
  }
  placeToast();
  if (top() === 'map') openMap();
}

/** Toasts keep clear of whatever is pinned to the top: the counters, the buttons, the chore card. */
function placeToast(): void {
  const bar = mode === 'game' ? hud.root : $('hub-hud');
  const card = $('mission');
  const carded = mode === 'hub' && !card.hidden;
  let row: TopRow | null = null;
  if (sideways.matches && !bar.hidden && !carded) {
    const edges = (side: string) => [...bar.querySelectorAll(`${side} > *`)].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
    row = { left: Math.max(...edges('.hud-left').map((r) => r.right)), right: Math.min(...edges('.hud-right').map((r) => r.left)) };
  }
  const wheels = $('wheels-btn');
  const hanging = mode === 'hub' && !wheels.hidden ? wheels.getBoundingClientRect().left : Infinity;
  const spot = toastSpot($('app').clientWidth, safeInsets().top, carded ? card.getBoundingClientRect().bottom : insetTop(), row, hanging);
  const root = document.documentElement.style;
  root.setProperty('--toast-x', `${Math.round(spot.x)}px`);
  root.setProperty('--toast-top', `${Math.round(spot.top)}px`);
  root.setProperty('--toast-max', `${Math.floor(spot.maxWidth)}px`);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));
window.visualViewport?.addEventListener('resize', resize);
// iOS can hand over the rest of the screen a moment after launch.
new ResizeObserver(resize).observe($('app'));

// --- No page scrolling, zooming or callouts during play --------------------------------------
document.addEventListener(
  'touchmove',
  (e) => {
    const t = e.target as HTMLElement | null;
    if (t && t.closest('.scrollable')) return;
    e.preventDefault();
  },
  { passive: false },
);
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());

// --- Screens ---------------------------------------------------------------------------------
const SCREENS = ['title', 'who', 'intro', 'pause', 'results', 'board', 'rewards', 'map', 'menu', 'herd', 'lockbox', 'notice', 'sunday', 'names', 'scrapbook', 'field', 'gift', 'party', 'turn', 'card', 'backup', 'restore', 'homescreen'];

function syncScreens(): void {
  document.body.dataset.scene =
    mode !== 'game' ? mode : game instanceof WoodScene ? 'woodpile' : game instanceof FishingScene ? 'fishing' : game instanceof TreehouseScene ? 'treehouse' : mode;
  const topId = top() ?? null;
  const covered = !!topId;
  for (const id of SCREENS) show($(id), id === topId || (id === 'title' && mode === 'title' && !covered));
  const inHub = mode === 'hub';
  show($('hub-hud'), inHub && !covered);
  show($('hud'), mode === 'game' && !resultsUp);
  const m = hub.mission;
  show($('mission'), inHub && !!m && !covered);
  // Mid-mission the card sits where a wrapped third pill would go, and the guide can wait.
  show($('hub-wild'), !m);
  show($('prompt'), inHub && !covered && !!hub.nearStation && !m);
  show($('act-btn'), inHub && !covered && !!hub.action);
  show($('act2-btn'), inHub && !covered && !!hub.action && !!hub.alt);
  // Hop on and off between things, not in the middle of one.
  show($('wheels-btn'), inHub && !covered && !m && !hub.gathered && !hub.family.moto?.player && !!$('wheels-btn').dataset.wheels);
  controls.enabled =
    !covered && (mode === 'hub' || (mode === 'game' && !paused && !(game instanceof WoodScene) && !(game instanceof PuzzleScene) && !(game instanceof WorkshopScene) && !(game instanceof TreehouseScene)));
  // Puzzles, the workshop, Go Long and fishing take raw touches: drag a bale, sand and paint, tap a spot, hold to reel.
  controls.pointerMode =
    mode === 'game' &&
    (game instanceof PuzzleScene || game instanceof WorkshopScene || game instanceof PassingScene || game instanceof FishingScene || game instanceof TreehouseScene) &&
    !covered &&
    !paused &&
    !resultsUp;
  if (covered || mode !== 'game' || paused) {
    hint.set(null);
    if (mode === 'game') controls.reset();
  }
  if (covered && mode === 'hub') controls.reset();
  if (covered || mode !== 'hub') sfx.setHum(0);
  if ((covered || mode !== 'hub') && motoEngine) {
    sfx.setEngine(-1);
    motoEngine = false;
  }
  if (mode === 'game' && game instanceof WoodScene) controls.tapMode = !covered && !paused && !resultsUp;
  resize();
}

// A press that opens a screen must not also press whatever that screen puts under the finger.
// The action button fires on touch down, so its screen is up before the finger lifts, and the
// click that follows the lift lands on the new screen: "Open your present" sits right over the
// gift tag's "Open it", so one tap unwrapped the present before anyone could read the tag.
let presses = 0;
let pressing = false;
let pressToSwallow = -1;
window.addEventListener('pointerdown', () => { presses++; pressing = true; }, true);
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { pressing = false; }, true);
window.addEventListener(
  'click',
  (e) => {
    // A keyboard or scripted click (detail 0) belongs to no press.
    if (e.detail === 0 || pressToSwallow !== presses) return;
    pressToSwallow = -1;
    e.stopPropagation();
    e.preventDefault();
  },
  true,
);

function open(id: string): void {
  if (top() === id) return;
  stack.push(id);
  if (pressing) pressToSwallow = presses;
  if (id === 'board') buildBoard();
  else if (id === 'rewards') buildRewards();
  else if (id === 'who') buildWho();
  else if (id === 'herd') buildRoster();
  else if (id === 'names') buildNames();
  else if (id === 'field') buildField();
  else if (id === 'scrapbook') buildScrapbook();
  else if (id === 'party') buildParty();
  else if (id === 'restore') {
    restoring = null;
    $<HTMLTextAreaElement>('restore-code').value = '';
    $('restore-msg').textContent = '';
    restoreStep(false);
  }
  else if (id === 'menu') {
    $('menu-sub').textContent = `${totalStars(store.data)} of ${MAX_STARS} stars · ${store.data.ornaments.length} of ${ORNAMENT_COUNT} ornaments`;
    const n = unreadPages().length;
    $('menu-scrapbook').innerHTML = n ? `Scrapbook <span class="count" aria-label="${n} new">${n}</span>` : 'Scrapbook';
  }
  syncScreens();
  // A screen opens at its top, however far down it was scrolled the last time it was up.
  $(id).querySelector('.scrollable')?.scrollTo(0, 0);
}

function close(): void {
  const was = stack.pop();
  if (top() === 'board') buildBoard();
  if (was === 'scrapbook' && top() === 'menu') $('menu-scrapbook').textContent = 'Scrapbook';
  syncScreens();
  last = performance.now();
}

function closeAll(): void {
  stack.length = 0;
  syncScreens();
}

document.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('[data-open],[data-close]') as HTMLElement | null;
  if (!t) return;
  sfx.unlock();
  sfx.click();
  if (t.dataset.open) open(t.dataset.open);
  else close();
});

function notice(title: string, text: string, ok = 'OK', onOk?: () => void, cancel?: string): void {
  $('notice-title').textContent = title;
  $('notice-text').innerHTML = text;
  $('notice-ok').textContent = ok;
  show($('notice-cancel'), !!cancel);
  if (cancel) $('notice-cancel').textContent = cancel;
  noticeOk = onOk ?? null;
  open('notice');
}
let noticeOk: (() => void) | null = null;
$('notice-ok').addEventListener('click', () => {
  sfx.click();
  const f = noticeOk;
  noticeOk = null;
  close();
  f?.();
});
$('notice-cancel').addEventListener('click', () => {
  sfx.click();
  noticeOk = null;
  close();
});

// --- Sound -----------------------------------------------------------------------------------
function syncSound(): void {
  for (const id of ['sound-btn', 'menu-sound', 'title-sound']) {
    const b = $(id);
    b.textContent = `Sound: ${store.data.sound ? 'on' : 'off'}`;
    b.setAttribute('aria-pressed', String(store.data.sound));
  }
  // The tune has its own switch, so the rest of the place can be heard without it.
  for (const id of ['music-btn', 'menu-music', 'title-music']) {
    const b = $<HTMLButtonElement>(id);
    const on = store.data.sound && store.data.music;
    b.textContent = `Music: ${on ? 'on' : 'off'}`;
    b.setAttribute('aria-pressed', String(on));
    b.disabled = !store.data.sound;
  }
}
for (const id of ['music-btn', 'menu-music', 'title-music']) {
  $(id).addEventListener('click', () => {
    store.data.music = !store.data.music;
    store.save();
    sfx.unlock();
    sfx.setMusic(store.data.music);
    syncSound();
    sfx.click();
  });
}
for (const id of ['sound-btn', 'menu-sound', 'title-sound']) {
  $(id).addEventListener('click', () => {
    store.data.sound = !store.data.sound;
    store.save();
    sfx.unlock();
    sfx.setMuted(!store.data.sound);
    syncSound();
    sfx.click();
  });
}

// --- Title -----------------------------------------------------------------------------------
function refreshTitle(): void {
  const who = FAMILY[store.data.explorer];
  $('who-name').textContent = who.name;
  paintPortrait($<HTMLCanvasElement>('who-face'), who.look, { hat: explorerHat() });
  const stars = totalStars(store.data);
  $('title-best').textContent = stars ? `${stars} of ${MAX_STARS} stars` : '';
  show($('storage-note'), !store.persistent);
}

$('play-btn').addEventListener('click', () => {
  sfx.unlock();
  sfx.click();
  enterHub();
});
$('who-btn').addEventListener('click', () => {
  sfx.unlock();
  sfx.click();
  open('who');
});

/** The first time the game is opened on a device, the picker asks who is holding it. */
let whoFirst = false;
let whoPicked = false;

function buildWho(): void {
  $('who-title').textContent = whoFirst ? "Who's opening this?" : "Who's exploring?";
  $('who-sub').textContent = whoFirst ? 'Pick yourself. You can swap any time.' : 'Pick anyone. Everybody else will be out on the homestead.';
  $('who-done').textContent = whoFirst ? "That's me" : 'Done';
  $<HTMLButtonElement>('who-done').disabled = whoFirst && !whoPicked;
  const ul = $('who-list');
  ul.innerHTML = '';
  for (const id of FAMILY_ORDER) {
    const m = FAMILY[id];
    const li = document.createElement('li');
    const b = document.createElement('button');
    const on = store.data.explorer === id && (!whoFirst || whoPicked);
    b.className = 'who-item' + (on ? ' on' : '');
    b.setAttribute('aria-pressed', String(on));
    const c = document.createElement('canvas');
    b.append(c);
    const t = document.createElement('span');
    // Whoever's picked shows what's theirs alone.
    t.innerHTML = `<b>${m.name}</b><small>${m.role}</small>${on ? `<small class="perk">${PERKS[id]}</small>` : ''}`;
    b.append(t);
    b.addEventListener('click', () => {
      sfx.click();
      setExplorer(id);
      whoPicked = true;
      buildWho();
    });
    li.append(b);
    ul.append(li);
    requestAnimationFrame(() => paintPortrait(c, m.look));
  }
}

function setExplorer(id: FamilyId): void {
  store.data.explorer = id;
  store.save();
  hub.setExplorer(id);
  applyLook();
  refreshTitle();
}
$('who-done').addEventListener('click', () => {
  sfx.click();
  if (!whoFirst) {
    close();
    return;
  }
  // The present is open: on to the title, as whoever is holding the phone.
  whoFirst = false;
  store.addTo('seen', 'gift');
  closeAll();
  // In a Safari tab, once: how to keep it on the Home Screen, before there's progress to lose.
  if (offerHomeScreen && store.addTo('seen', 'homescreen')) open('homescreen');
});

/** Safari on an iPhone or iPad, not opened from the Home Screen (see core/device.ts). */
const offerHomeScreen = iosSafariTab(navigator as Navigator & { standalone?: boolean }, matchMedia('(display-mode: standalone)').matches);
show($('menu-home'), offerHomeScreen);

// --- The present this game arrives in --------------------------------------------------------
/**
 * What the gift screen is showing: the game itself being opened for the first time, its tag
 * being read again, or someone's Christmas present from under the porch tree (wrapped, then open).
 */
let giftMode: 'first' | 'read' | 'wrapped' | 'unwrapped' = 'read';

/** Dresses the gift screen: the tag's words, the button, and the wrapping paper (the game's own red when none is given). */
function showGift(t: { to: string; title: string; note: string; button: string; wrap?: string }): void {
  const el = $('gift');
  $('gift-to').textContent = t.to;
  $('gift-from').textContent = GIFT.from;
  $('gift-title').textContent = t.title;
  $('gift-note').textContent = t.note;
  $('gift-open').textContent = t.button;
  el.classList.remove('opening', 'opened');
  for (const [k, v] of [['--wrap', t.wrap], ['--wrap-lid', t.wrap && shade(t.wrap, 1.12)], ['--ribbon', t.wrap && '#fff3d6']] as const) {
    if (v) el.style.setProperty(k, v);
    else el.style.removeProperty(k);
  }
}

function openGift(first: boolean): void {
  giftMode = first ? 'first' : 'read';
  showGift({ to: GIFT.to, title: seasonAt(clockNow()).christmas ? GIFT.merry : GIFT.anytime, note: GIFT.note, button: first ? 'Open it' : 'Close' });
  open('gift');
}

/** The explorer's own present from under Grandpa's porch tree. */
function openPresent(): void {
  const who = store.data.explorer;
  if (store.data.presents.includes(who)) return;
  giftMode = 'wrapped';
  toast.clear();
  showGift({ to: PRESENTS[who].to, title: GIFT.merry, note: 'This one has your name on it.', button: 'Open it', wrap: PRESENTS[who].color });
  open('gift');
}

/** The lid is off: what was inside, and it is theirs from here on. */
function unwrapPresent(): void {
  const who = store.data.explorer;
  giftMode = 'unwrapped';
  const el = $('gift');
  el.classList.remove('opening');
  el.classList.add('opened');
  $('gift-note').textContent = PRESENTS[who].inside;
  $('gift-open').textContent = 'Put it on';
  store.addTo('presents', who);
  store.data.cosmetics.bandanas = true;
  store.save();
  sfx.collect();
}

function wearPresent(): void {
  close();
  applyLook();
  hubView.hatPop(hub.player.x, hub.player.y);
  const left = FAMILY_ORDER.filter((id) => !store.data.presents.includes(id)).map((id) => FAMILY[id].name);
  const names = left.length > 1 ? `${left.slice(0, -1).join(', ')} and ${left[left.length - 1]}` : left[0];
  toast.show(
    left.length
      ? `<b>It suits you</b>Still wrapped under the tree: ${names}. Swap who is exploring to open ${left.length > 1 ? 'theirs' : 'it'}.`
      : '<b>It suits you</b>That is every present opened. Merry Christmas, all of you.',
    5,
  );
}

$('gift-open').addEventListener('click', () => {
  sfx.unlock();
  const el = $('gift');
  if (el.classList.contains('opening')) return;
  if (giftMode === 'read') {
    sfx.click();
    close();
    return;
  }
  if (giftMode === 'unwrapped') {
    sfx.click();
    wearPresent();
    return;
  }
  sfx.discover();
  if (giftMode === 'wrapped') {
    if (reducedMotion) unwrapPresent();
    else {
      el.classList.add('opening');
      setTimeout(unwrapPresent, 560);
    }
    return;
  }
  const next = () => {
    stack.length = 0;
    whoFirst = true;
    whoPicked = false;
    open('who');
  };
  if (reducedMotion) next();
  else {
    // The lid comes off, then the question of whose present it is.
    el.classList.add('opening');
    setTimeout(next, 560);
  }
});
$('menu-gift').addEventListener('click', () => {
  sfx.click();
  openGift(false);
});

// --- Homestead -------------------------------------------------------------------------------
function enterHub(): void {
  mode = 'hub';
  stack.length = 0;
  applyLook();
  const firstTime = !store.data.seen.includes('welcome');
  if (firstTime) hubView.arrive();
  else hubView.snap();
  reveal();
  sfx.startMusic();
  playT = 0;
  syncScreens();
  markNews();
  const note = seasonAt(clockNow()).note;
  pagesHeldFor = firstTime ? 30 : 0;
  if (firstTime) {
    store.addTo('seen', 'welcome');
    const name = FAMILY[store.data.explorer].name;
    toast.show(`<b>${seasonAt(clockNow()).christmas ? `Merry Christmas, ${name}!` : `Welcome to Barn 89, ${name}!`}</b>Walk up to anyone in a glowing ring to play with them.`, 5);
    hub.holdFinds = 5.4;
  } else if (note && store.addTo('seen', note.key)) {
    toast.show(`<b>${note.title}</b>${note.text}`, 4.6);
    hub.holdFinds = 5;
    checkScrapbook();
  }
}

function toTitle(): void {
  game?.exit();
  game = null;
  mode = 'title';
  paused = false;
  resultsUp = false;
  hub.endMission();
  stack.length = 0;
  sfx.stopMusic();
  sfx.setEngine(-1);
  toast.clear();
  refreshTitle();
  syncScreens();
}
$('menu-title').addEventListener('click', () => {
  sfx.click();
  toTitle();
});
$('erase-btn').addEventListener('click', () => {
  sfx.click();
  notice(
    'Erase progress?',
    'This clears stars, rewards and secrets saved in this browser. It does not affect anyone else\'s phone.',
    'Erase',
    () => {
      store.reset();
      location.reload();
    },
    'Keep my progress',
  );
});

// --- Back up and restore ---------------------------------------------------------------------
/** "23 of 60 stars, 5 of 8 ornaments, 9 of 16 in the field guide and 2 of 4 pieces restored." */
function progressLine(m: BackupSummary): string {
  return `${m.stars} of ${m.maxStars} stars, ${m.ornaments} of ${m.maxOrnaments} ornaments, ${m.wildlife} of ${m.maxWildlife} in the field guide and ${m.restored} of ${m.maxRestored} pieces restored.`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function copyBackup(code: string): void {
  // Straight from the tap, so the clipboard allows it.
  void copyText(code).then((ok) => {
    $('backup-sub').innerHTML = ok
      ? 'Copied. Paste it somewhere it will keep, like a note or a message to yourself. <b>Restore progress</b> puts it back, on this phone or another one.'
      : "Couldn't copy it by itself. Press and hold the code, choose <b>Select All</b>, then <b>Copy</b>, and paste it somewhere it will keep.";
    $('backup-copy').textContent = ok ? 'Copy it again' : 'Try copying again';
  });
}

$('menu-backup').addEventListener('click', () => {
  sfx.click();
  const code = encodeBackup(store.data, clockNow());
  $<HTMLTextAreaElement>('backup-code').value = code;
  $('backup-what').textContent = `In this code: ${progressLine(summarize(store.data))}`;
  $('backup-sub').textContent = '';
  copyBackup(code);
  open('backup');
});
$('backup-copy').addEventListener('click', () => {
  sfx.click();
  copyBackup($<HTMLTextAreaElement>('backup-code').value);
});
// A tap on the code selects all of it, ready to copy by hand.
$('backup-code').addEventListener('focus', (e) => (e.target as HTMLTextAreaElement).select());

let restoring: SaveData | null = null;

function restoreStep(confirm: boolean): void {
  show($('restore-ask'), !confirm);
  show($('restore-confirm'), confirm);
  $('restore').querySelector('.scrollable')?.scrollTo(0, 0);
}

const RESTORE_PROBLEM: Record<BackupProblem, string> = {
  empty: 'Paste a code in the box first.',
  notACode: "That isn't a Barn 89 backup code. They start with B89.",
  damaged: 'That code is missing a piece. Copy the whole thing again and paste it here.',
  newer: 'That code is from a newer Barn 89. Open the game again to update it, then try once more.',
};

$('restore-paste').addEventListener('click', async () => {
  sfx.click();
  const box = $<HTMLTextAreaElement>('restore-code');
  try {
    box.value = await navigator.clipboard.readText();
    $('restore-msg').textContent = '';
  } catch {
    box.focus();
    $('restore-msg').textContent = 'Press and hold in the box, then choose Paste.';
  }
});

$('restore-check').addEventListener('click', () => {
  sfx.click();
  const r = decodeBackup($<HTMLTextAreaElement>('restore-code').value);
  if (!r.ok) {
    $('restore-msg').textContent = RESTORE_PROBLEM[r.problem];
    return;
  }
  restoring = r.save;
  $('restore-msg').textContent = '';
  $('restore-when').textContent = r.at ? `Backed up on ${prettyDay(r.at)}.` : 'Here is what this code holds.';
  const now = summarize(store.data);
  const rows: [string, number, number, number][] = [
    ['Stars', r.summary.stars, now.stars, r.summary.maxStars],
    ['Ornaments', r.summary.ornaments, now.ornaments, r.summary.maxOrnaments],
    ['Field guide', r.summary.wildlife, now.wildlife, r.summary.maxWildlife],
    ['Furniture', r.summary.restored, now.restored, r.summary.maxRestored],
  ];
  // The code's column is marked where it has less than this phone, so nothing is lost by accident.
  $('restore-table').innerHTML = rows
    .map(([label, code, here, max]) => `<tr><th scope="row">${label}</th><td class="${code < here ? 'less' : code > here ? 'more' : ''}">${code} of ${max}</td><td>${here} of ${max}</td></tr>`)
    .join('');
  restoreStep(true);
});

$('restore-back').addEventListener('click', () => {
  sfx.click();
  restoring = null;
  close();
});

$('restore-go').addEventListener('click', () => {
  if (!restoring) return;
  sfx.click();
  store.data = restoring;
  store.save();
  // Start the place over from the restored save, the way a fresh launch would.
  location.reload();
});

function onHubEvent(e: HubEvent): void {
  hubView.handleEvent(e);
  queueMicrotask(checkScrapbook);
  switch (e.type) {
    case 'ornament': {
      sfx.collect();
      store.addTo('ornaments', e.id);
      if (e.count >= ORNAMENT_COUNT) toast.show("<b>Every ornament found!</b>Grandpa's porch tree is complete. Go take a look.", 5);
      else toast.show(`<b>Christmas ornament!</b>${e.count} of ${ORNAMENT_COUNT}. It's on Grandpa's porch tree now.`, 3.6);
      break;
    }
    case 'discover':
      sfx.discover();
      store.addTo('discoveries', e.id);
      toast.show(`<b>${e.title}</b>${e.text}`, 4.2);
      break;
    case 'throw':
      sfx.whistle();
      break;
    case 'fetched':
      sfx.bark();
      store.data.fetches++;
      store.save();
      if (store.data.fetches === 1 || store.data.fetches % 5 === 0) toast.show(`<b>Good dog, ${e.dog}!</b>Fetches so far: ${store.data.fetches}.`, 2.6);
      break;
    case 'bark':
      if (Math.random() < 0.6) sfx.bark();
      break;
    case 'carrot':
      if (e.ok) {
        sfx.crunch();
        store.data.carrots++;
        store.save();
        toast.show(`<b>${e.donkey} takes the carrot.</b>Very politely, for a donkey.`, 2.4);
      } else {
        sfx.denied();
        toast.show(`<b>${e.donkey} considers your offer...</b>and declines. Donkeys.`, 2.4);
      }
      break;
    case 'bray':
      sfx.bray();
      break;
    case 'moto':
      if (e.ride) toast.show(`<b>Hop on!</b>${e.partner}'s on the way. Hold on tight.`, 3);
      else sfx.setEngine(-1);
      break;
    case 'yip':
      if (Math.random() < 0.7) sfx.yip();
      break;
    case 'pupPet':
      sfx.yip();
      toast.show(`<b>${e.name}</b>${e.text}`, 2.8);
      break;
    case 'pet': {
      sfx.meow(1 + Math.random() * 0.2);
      const before = unlockedRewards(store.data);
      const first = store.addTo('pets', e.cat);
      toast.show(`<b>${e.name}</b>${e.text}${first ? ` <span class="tag">${store.data.pets.length}/${CAT_COUNT} cats met</span>` : ''}`, 3.2);
      const fresh = announceUnlocks(before);
      if (fresh.length) setTimeout(() => toast.show(`<b>Unlocked: ${fresh.join(', ')}</b>Find it under Rewards.`, 4), 3300);
      break;
    }
    case 'task':
      sfx.penned();
      toast.show(`<b>${ROUNDS_TASKS.find((t) => t.id === e.id)?.label}</b>${e.text}`, 2.4);
      break;
    case 'roundsDone': {
      sfx.victory();
      const m = hub.mission;
      const seconds = m?.kind === 'rounds' ? m.t : e.seconds;
      showResults('rounds-1', {
        stars: e.stars,
        score: Math.max(0, Math.round(2000 - seconds * 10)),
        title: 'Rounds done!',
        sub: `All six chores in ${formatTenths(seconds)}. Mom says thanks.`,
        lines: ROUNDS_TASKS.map((t) => ({ label: t.label, value: 'done' })),
        finished: true,
      });
      break;
    }
    case 'huntItem':
      sfx.collect();
      store.data.hunt.found = [...hub.huntFound];
      store.save();
      toast.show(`<b>${HUNT_ITEMS.find((h) => h.id === e.id)?.name}</b>${e.text}`, 3.6);
      break;
    case 'sunday':
      openSunday();
      break;
    case 'workshop':
      startWorkshop();
      break;
    case 'treehouse':
      startTreehouse();
      break;
    case 'hen':
      if (e.what === 'crow') sfx.crow();
      else sfx.cluck(e.what === 'scatter' || e.what === 'lay');
      if (e.what === 'lay' && store.addTo('seen', 'egg-laid')) toast.show('<b>An egg!</b>One of the hens just laid it, right there in the grass. Anyone can pick it up.', 3.4);
      break;
    case 'feed':
      sfx.cluck(true);
      if (store.addTo('seen', 'feed')) toast.show(`<b>Scratch grains</b>${e.n ? 'Every hen on the place comes running. They will follow you about for a bit, in case there is more.' : 'Nobody close enough to notice. The sparrows are grateful.'}`, 3.6);
      break;
    case 'egg':
      sfx.collect();
      store.data.eggs += 1;
      store.save();
      toast.show(`<b>Fresh egg</b>Still warm. That's ${store.data.eggs} gathered so far.`, 2.4);
      break;
    case 'frog':
      if (e.croak) sfx.croak();
      else sfx.plop();
      break;
    case 'stone':
      sfx.tock(e.n);
      break;
    case 'rock':
      sfx.scrape();
      toast.show(`<b>Under the rock</b>${e.text}`, 2.8);
      break;
    case 'treasure': {
      const t = treasure(e.id);
      if (!t) break;
      sfx.discover();
      store.addTo('treasures', e.id);
      const n = store.data.treasures.length;
      toast.show(`<b>${t.name}</b>${t.text} <span class="tag">${n === 1 ? 'On the treehouse shelf now' : `${n}/${TREASURE_COUNT} on the treehouse shelf`}</span>`, 5);
      break;
    }
    case 'made':
      store.data.keepsakes = { made: { ...hub.keep.made }, art: hub.keep.art, finds: [...hub.keep.finds] };
      store.save();
      if (e.text) toast.show(`<b>${e.joined ? 'Made it together' : e.who}</b>${e.text}`, 3.6);
      break;
    case 'join':
      sfx.collect();
      toast.show(`<b>Join in</b>${e.text}`, 3.2);
      break;
    case 'keepsake':
      store.data.keepsakes = { made: { ...hub.keep.made }, art: hub.keep.art, finds: [...hub.keep.finds] };
      store.save();
      toast.show(`<b>${KEEPSAKES[e.id]?.name ?? ''}</b>${e.text}`, 3.2);
      break;
    case 'tracks':
      toast.show(`<b>${e.name}</b>${e.text}`, 3.6);
      break;
    case 'kidsFx':
      if (e.kind === 'clack') sfx.tock(2);
      else if (e.kind === 'splash') sfx.plop();
      else sfx.scrape();
      break;
    case 'washed':
      store.data.keepsakes.art = false;
      store.save();
      break;
    case 'dogPet':
      sfx.yip();
      toast.show(`<b>${e.dog}</b>${e.text}`, 2.6);
      break;
    case 'zoomies':
      sfx.bark();
      break;
    case 'shake':
      sfx.splash();
      break;
    case 'brush':
      sfx.scrape();
      toast.show(`<b>${e.donkey}</b>${e.text}`, 2.6);
      break;
    case 'play':
      if (e.ok) sfx.meow(1.3);
      toast.show(`<b>${e.name}</b>${e.text}`, 2.4);
      break;
    case 'eggs':
      if (e.n) {
        sfx.collect();
        store.data.eggs += e.n;
        store.save();
        toast.show(`<b>${e.n === 1 ? 'One egg' : `${e.n} eggs`}</b>Still warm. That's ${store.data.eggs} gathered so far.`, 2.8);
      } else toast.show('<b>Nothing yet.</b>The hens are working on it. Give them a minute.', 2.6);
      break;
    case 'truck':
      sfx.bark();
      toast.show(e.on ? '<b>Load up!</b>Annie and Axle hop in the back. Best seats on the place.' : '<b>Everybody out.</b>Back to heel.', 2.8);
      break;
    case 'parade':
      sfx.meow(1.2);
      toast.show(`<b>Cat parade!</b>${e.count} barn cats in a line behind Natalie. They'll follow her anywhere.`, 3.6);
      break;
    case 'splash':
      sfx.splash();
      break;
    case 'flutter':
      sfx.flutter();
      break;
    case 'hop':
      sfx.whistle();
      if (store.addTo('seen', 'ramp')) toast.show('<b>Air time!</b>Hit the dirt ramps on the Loop with some speed.', 2.6);
      break;
    case 'boing':
      sfx.whistle();
      if (store.addTo('seen', 'trampoline')) toast.show('<b>Boing!</b>Tap <em>Jump!</em> for a big one. Cats are still banned.', 3);
      break;
    case 'catChase':
      sfx.meow(1.3);
      setTimeout(() => sfx.bark(), 200);
      if (store.addTo('seen', 'catChase')) toast.show(`<b>${e.dog} is after ${e.cat}!</b>The cats always make it up the treehouse.`, 3);
      break;
    case 'skunk': {
      sfx.oops();
      setTimeout(() => sfx.bark(), 250);
      toast.show(store.addTo('seen', 'skunk') ? '<b>Annie vs. the skunk</b>The skunk wins. Annie will smell like it for a while.' : '<b>Annie got skunked.</b>Again.', 3);
      break;
    }
    case 'snake': {
      sfx.oops();
      // Explained once; after that, Grandpa's "SNAKE!" says it all.
      if (store.addTo('seen', 'snake')) toast.show(`<b>Snake!</b>Grandpa is deathly afraid of snakes.${e.chased ? ' Axle is not.' : ''}`, 3.4);
      break;
    }
    case 'raceGo':
      sfx.whistle();
      toast.show('<b>Go!</b>Follow the arrows and the glowing gates.', 1.6);
      break;
    case 'raceGate':
      sfx.tick();
      break;
    case 'raceRival':
      sfx.denied();
      toast.show(`<b>${e.name} crossed the line!</b>Finish anyway, for the time.`, 2.6);
      break;
    case 'raceDone': {
      sfx.victory();
      const ride = RIDES[e.ride];
      // Fast gets stars; winning is what gets the third.
      const stars = Math.min(timeStars(e.seconds, ride.starTimes), e.won ? 3 : 2);
      showResults(ride.race, {
        stars,
        score: Math.max(0, Math.round(3000 - e.seconds * 40 + (e.won ? 500 : 0))),
        title: e.won ? 'You win!' : `${e.rival} wins this time`,
        // Win or lose, everybody shakes hands at the line.
        sub: e.won ? `Two laps in ${formatTenths(e.seconds)}, and home before ${e.rival}. "Good race," says ${e.rival}, and means it.` : `Two laps in ${formatTenths(e.seconds)}. You shake hands at the line, and ${e.rival} says it was closer than it looked.`,
        lines: [
          { label: 'Your time', value: formatTenths(e.seconds) },
          { label: e.rival, value: e.rivalSeconds !== null ? formatTenths(e.rivalSeconds) : 'still racing' },
        ],
        finished: true,
      });
      break;
    }
    case 'wild': {
      sfx.discover();
      if (store.addTo('wildlife', e.species)) {
        const sp = species(e.species)!;
        const n = store.data.wildlife.length;
        toast.show(`<b>Field guide: ${sp.name}</b>${sp.fact} (${n} of ${SPECIES_COUNT})`, 5.5);
        if (n >= SPECIES_COUNT) {
          const before = new Set(unlockedRewards(store.data));
          before.delete('hat-boonie');
          announceUnlocks(before);
          setTimeout(() => toast.show('<b>Field guide complete!</b>Every Big Country critter spotted. The field hat is yours: wear it from Rewards.', 5), 5600);
        }
      }
      break;
    }
    case 'mimic':
      if (store.addTo('seen', 'mimic')) toast.show(`<b>"${e.song}"</b>That was the mockingbird. It does everybody.`, 3.2);
      break;
    case 'ants':
      sfx.ouch();
      toast.show(store.addTo('seen', 'ants') ? '<b>Fire ants!</b>Every Texan steps in a mound eventually. Now you have.' : '<b>Fire ants.</b>Again.', 2.8);
      break;
    case 'tumbleweed':
      sfx.thud();
      if (store.addTo('seen', 'tumbleweed')) toast.show('<b>Tumbleweed!</b>The wind is out of the west today.', 2.8);
      break;
    case 'barrelsGo':
      sfx.whistle();
      toast.show('<b>Go!</b>All the way round the glowing barrel.', 1.6);
      break;
    case 'barrelRound':
      sfx.collect();
      if (e.n >= BARRELS.length) toast.show('<b>Run it home!</b>Back out the gate.', 1.8);
      break;
    case 'barrelKnock':
      sfx.clunk();
      break;
    case 'barrelsDone': {
      sfx.victory();
      const stars = timeStars(e.seconds, BARREL_STAR_TIMES);
      showResults('barrels-1', {
        stars,
        score: Math.max(0, Math.round(3000 - e.seconds * 60)),
        title: e.knocks ? 'Pattern done!' : 'Clean run!',
        sub: e.knocks
          ? `${formatTenths(e.seconds)} with ${e.knocks === 1 ? 'one barrel' : `${e.knocks} barrels`} knocked. "Tighter turns, less bumping," says Mom.`
          : `${formatTenths(e.seconds)}, and not a barrel touched. Mom whoops from the fence.`,
        lines: [
          { label: 'Time', value: formatTenths(e.seconds - e.penalty) },
          { label: 'Knocked barrels', value: e.penalty ? `+${e.penalty}s` : 'none' },
        ],
        finished: true,
      });
      break;
    }
    case 'seekFound':
      sfx.penned();
      toast.show(
        e.round >= SEEK_ROUNDS ? `<b>Found ${e.who}!</b>${capital(e.where)}.` : `<b>Found ${e.who} ${e.where}!</b>Round ${e.round + 1} of ${SEEK_ROUNDS}: eyes shut while they hide again.`,
        3,
      );
      break;
    case 'seekDone': {
      sfx.victory();
      const total = e.seconds + e.sniffs * SNIFF_COST;
      const stars = timeStars(total, SEEK_STAR_TIMES);
      showResults('seek-1', {
        stars,
        score: Math.max(0, Math.round(3000 - total * 12)),
        title: 'Found every time!',
        sub: `${SEEK_ROUNDS} rounds in ${formatTenths(e.seconds)}. "Okay, okay. Your turn to hide," says ${e.who}.`,
        lines: [
          { label: 'Seeking', value: formatTenths(e.seconds) },
          { label: 'Axle sniffed', value: e.sniffs ? `${e.sniffs} (+${e.sniffs * SNIFF_COST}s)` : 'not needed' },
        ],
        finished: true,
      });
      break;
    }
    case 'hatday':
      openHatDay();
      break;
    case 'present':
      openPresent();
      break;
    case 'huntReady':
      sfx.discover();
      setTimeout(() => toast.show("<b>That's everything!</b>Take it all back to Grandpa.", 4), 3700);
      break;
  }
}

function updatePrompt(): void {
  const a = hub.nearStation;
  const id = a?.id ?? null;
  if (id !== lastStation) {
    lastStation = id;
    if (a) {
      const host = hostFor(a, hub.explorer);
      const who = FAMILY[host];
      $('prompt-who').textContent = a.title;
      // Who you are changes how they say hello.
      const hello = greeting(host, hub.explorer, sky.part);
      $('prompt-line').textContent = hub.explorer === host ? `${who.name}, this one is yours. Ready?` : `${who.name}: "${hello ? `${hello} ` : ''}${a.line}"`;
      const st = activityStars(store.data, a.id);
      $('prompt-stars').innerHTML = `${starSvg(st.got > 0, 14)} ${st.got}/${st.max}`;
      requestAnimationFrame(() => paintPortrait($<HTMLCanvasElement>('prompt-face'), who.look, { wave: true }));
      if (!stack.length) sfx.tick();
    }
    syncScreens();
  }
  const act = `${hub.action?.label ?? ''}|${hub.alt?.label ?? ''}`;
  if (act !== lastAction) {
    lastAction = act;
    $('act-label').textContent = hub.action?.label ?? '';
    $('act2-label').textContent = hub.alt?.label ?? '';
    syncScreens();
  }
}

$('prompt-go').addEventListener('click', () => {
  sfx.unlock();
  sfx.click();
  if (hub.nearStation) openIntro(hub.nearStation.id);
});

function updateMissionHud(): void {
  const m = hub.mission;
  let key = '';
  if (m?.kind === 'rounds') {
    key = `r${m.done.size}`;
    setText($('mission-time'), formatTenths(m.t));
  } else if (m?.kind === 'hunt') key = `h${m.step}${m.ready}${m.hints}`;
  else if (m?.kind === 'race') {
    key = `c${Math.ceil(m.countdown)}g${m.gate}r${m.rivalGate}${m.rivalDone !== null}`;
    setText($('mission-time'), m.countdown > 0 ? String(Math.ceil(m.countdown)) : formatTenths(m.t));
  } else if (m?.kind === 'barrels') {
    key = `b${Math.ceil(m.countdown)}n${m.next}p${m.penalty}`;
    setText($('mission-time'), m.countdown > 0 ? String(Math.ceil(m.countdown)) : formatTenths(m.t + m.penalty));
  } else if (m?.kind === 'seek') {
    key = `s${m.round}c${Math.ceil(m.countT)}w${m.warmth}n${m.sniffs}`;
    setText($('mission-time'), m.countT > 0 ? String(Math.ceil(m.countT)) : formatTenths(m.t + m.sniffs * SNIFF_COST));
  }
  if (key === lastMission) return;
  lastMission = key;
  if (!m) {
    syncScreens();
    return;
  }
  if (m.kind === 'race') {
    const per = RACE_GATES.length;
    const lap = Math.min(RACE_LAPS, Math.floor(m.gate / per) + 1);
    const gate = (m.gate % per) + 1;
    const rival = FAMILY[m.rival].name;
    const status =
      m.rivalDone !== null ? `${rival} is home already. Finish strong!` : m.countdown > 0 ? `Racing ${rival}. Ready...` : m.rivalGate > m.gate ? `${rival} is ahead.` : m.rivalGate < m.gate ? `You're ahead of ${rival}.` : `Neck and neck with ${rival}.`;
    $('mission-title').textContent = RIDES[m.ride].raceTitle;
    $('mission-body').innerHTML = `<p class="clue">Lap ${lap} of ${RACE_LAPS} · Gate ${gate} of ${per}. ${status}</p>`;
    show($('mission-hint'), false);
  } else if (m.kind === 'barrels') {
    $('mission-title').textContent = 'Barrel Pattern';
    const steps = BARRELS.map((_, i) => `<li class="${i < m.next ? 'done' : ''}"><span>${i + 1}</span>Barrel ${i + 1}</li>`).join('');
    const home = `<li class="${m.next > BARRELS.length ? 'done' : m.next < BARRELS.length ? 'wait' : ''}"><span>${BARRELS.length + 1}</span>Out the gate</li>`;
    $('mission-body').innerHTML = `<ol class="chores">${steps}${home}</ol>${m.penalty ? `<p class="clue">Knocked barrels: +${m.penalty}s</p>` : ''}`;
    show($('mission-hint'), false);
  } else if (m.kind === 'seek') {
    const who = FAMILY[m.hider].name;
    $('mission-title').textContent = `Hide and Seek · ${Math.min(m.round + 1, SEEK_ROUNDS)} of ${SEEK_ROUNDS}`;
    const warm = { start: `${who} is hiding somewhere on the place. Go look!`, warmer: 'Warmer...', colder: 'Colder.', hot: 'Red hot! Check behind things.' }[m.warmth];
    $('mission-body').innerHTML = `<p class="clue">${m.countT > 0 ? `Eyes shut! ${who} is finding somewhere to hide...` : warm}</p>`;
    show($('mission-hint'), m.countT <= 0);
    $('mission-hint').textContent = m.sniffs ? `Ask Axle (${m.sniffs})` : 'Ask Axle';
  } else if (m.kind === 'rounds') {
    $('mission-title').textContent = "Mom's Morning Rounds";
    $('mission-body').innerHTML = `<ol class="chores">${ROUNDS_TASKS.map((t, i) => `<li class="${m.done.has(t.id) ? 'done' : t.needs && !m.done.has(t.needs) ? 'wait' : ''}"><span>${i + 1}</span>${t.short}</li>`).join('')}</ol>`;
    show($('mission-hint'), false);
  } else {
    $('mission-title').textContent = "Grandpa's Treasure Hunt";
    setText($('mission-time'), `${Math.min(m.step, HUNT_ITEMS.length)}/${HUNT_ITEMS.length}`);
    $('mission-body').innerHTML = m.ready
      ? '<p class="clue">You found everything! Take it all back to Grandpa and open his lockbox.</p>'
      : `<p class="clue">"${HUNT_ITEMS[m.step].clue}"</p>`;
    show($('mission-hint'), !m.ready);
    $('mission-hint').textContent = m.hints ? `Hint (${m.hints} used)` : 'Hint';
  }
  syncScreens();
}

$('mission-hint').addEventListener('click', () => {
  sfx.click();
  lastMission = '';
  if (hub.mission?.kind === 'seek') {
    hub.sniff();
    toast.show(`<b>Axle's on it.</b>Follow the arrow. Adds ${SNIFF_COST} seconds.`, 2.4);
    return;
  }
  hub.useHint();
  toast.show('<b>Follow the arrow.</b>Hints cost a star at the end.', 2.4);
});
$('mission-quit').addEventListener('click', () => {
  sfx.click();
  const m = hub.mission;
  const stop: Record<string, [string, string]> = {
    hunt: ['Stop the hunt?', 'Things you found stay found. Talk to Grandpa to pick it back up.'],
    race: ['Stop the race?', 'Race again any time from the start line by the treehouse.'],
    rounds: ['Stop the rounds?', 'The chores will wait. You can start again from Mom or the board.'],
    barrels: ['Stop the run?', 'Mom will be at the arena gate whenever you want another go.'],
    seek: ['Stop hide and seek?', `${m?.kind === 'seek' ? FAMILY[m.hider].name : 'They'} will come out. Start again from the treehouse.`],
  };
  const [stopTitle, stopText] = stop[m?.kind ?? 'rounds'];
  notice(
    stopTitle,
    stopText,
    'Stop',
    () => {
      hub.endMission();
      applyLook();
      lastMission = '';
      syncScreens();
    },
    'Keep going',
  );
});

function hubFrame(dt: number): void {
  const top = stack.length > 0;
  if (!top) {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 6) {
      const s = controls.stick();
      hub.step({ moveX: s.x, moveY: s.y, whistle: false, treat: false }, STEP, controls.consume('act'), controls.consume('act2'));
      for (const e of hub.drainEvents()) onHubEvent(e);
      acc -= STEP;
      steps++;
    }
    if (steps === 6) acc = 0;
    playT += dt;
    // The motorcycle's engine, while you're aboard and moving.
    const ride = hub.family.moto;
    const motoOn = !!ride?.player && ride.phase !== 'gather';
    if (motoOn) sfx.setEngine(0.5);
    else if (motoEngine) sfx.setEngine(-1);
    motoEngine = motoOn;
    // Grandpa's humming, louder the closer you are (and right there when you're him).
    const hum = hub.hummer();
    const near = hum ? Math.hypot(hum.x - hub.player.x, hum.y - hub.player.y) : Infinity;
    sfx.setHum(hub.explorer === 'grandpa' ? (hum ? 0.75 : 0) : clamp01(1 - (near - 60) / 300));
    updatePrompt();
    updateMissionHud();
    // Back at Grandpa's with everything: open the lockbox.
    const m = hub.mission;
    const grandpa = hub.stationPos(activity('hunt'));
    if (m?.kind === 'hunt' && m.ready && Math.hypot(hub.player.x - grandpa.x, hub.player.y - grandpa.y) < 110 && !stack.length) {
      dial[0] = 0;
      dial[1] = 0;
      syncDials();
      $('lock-line').textContent = '"Two numbers. It\'s painted on the big red barn, plain as day."';
      open('lockbox');
    }
    // Coaching for first-timers.
    if (hub.nearStation || stack.length || hub.family.moto?.player) hint.set(null);
    else if (!hub.mission && playT < 14 && !controls.moved) hint.set('<em>Drag anywhere</em> to walk around the homestead.');
    else if (!hub.mission && playT > 4 && playT < 18 && !hub.nearStation && totalStars(store.data) === 0) hint.set('Look for the <em>glowing rings</em>. Each family member has a game.');
    else if (!hub.mission && playT > 18 && playT < 30 && !$('wheels-btn').hidden && !store.data.seen.includes(`wheels-${hub.explorer}`)) {
      const w = $('wheels-btn').dataset.wheels as WheelsId;
      hint.set(hub.ride ? `Rather walk? Tap the <em>${WHEELS_NOUN[w]}</em> button, top right, to hop off.` : `Fancy a ride? Tap the <em>${WHEELS_NOUN[w]}</em> button, top right, to hop on.`);
    } else hint.set(null);
  }
  // Coyotes, way off past the creek, on golden evenings and at night.
  if (!top && (sky.phase === 'golden' || sky.phase === 'night') && !hub.mission) {
    coyoteT -= dt;
    if (coyoteT <= 0) {
      coyoteT = 70 + Math.random() * 70;
      sfx.howl();
      if (store.addTo('seen', 'coyotes')) toast.show('<b>Coyotes</b>Way off past the creek. The donkeys keep an eye out; it is their job.', 4);
    }
  }
  hubView.update(top ? 0 : dt, 'play');
  // Hat Day holds everyone still, but the photo's flash still fades and the confetti still falls.
  if (top && hatDayRunning) hubView.effects(dt);
  hubView.render(top ? 1 : acc / STEP);
  setText($('hub-stars-n'), String(totalStars(store.data)));
  setText($('hub-orn-n'), `${store.data.ornaments.length}/${ORNAMENT_COUNT}`);
  setText($('hub-wild-n'), `${store.data.wildlife.length}/${SPECIES_COUNT}`);
}

// --- Sunday at the Barn ----------------------------------------------------------------------
// Optional, unrewarded, and always available: sit down whenever you like.
let sundayBeats: Beat[] = [];
let sundayAt = 0;

function openSunday(): void {
  sundayBeats = sundayScript();
  sundayAt = 0;
  hub.gather(true);
  sfx.discover();
  showSundayBeat();
  open('sunday');
  frameTable();
}

/** Keep the table in view above the dialogue card. */
function frameTable(): void {
  hubView.snapTo(LONG_TABLE.x, LONG_TABLE.y);
  hubView.cam.y += hubView.insets.bottom / 2 / hubView.cam.zoom;
  hubView.clampCam();
}

function closeSunday(): void {
  store.data.sundays++;
  store.save();
  hub.gather(false);
  close();
  hubView.snap();
  if (store.data.barnPlan) toast.show(`<b>Barn 89, next chapter</b>${BARN_PLAN_LABEL[store.data.barnPlan]}. Check the old sign out by the road.`, 4);
}

function showSundayBeat(): void {
  const beat = sundayBeats[sundayAt];
  const face = $<HTMLCanvasElement>('sunday-face');
  const who = 'line' in beat ? beat.line.who : beat.choice.who;
  const text = 'line' in beat ? beat.line.text : beat.choice.prompt;
  show(face, who !== 'narrator');
  $('sunday-who').textContent = who === 'narrator' ? '' : FAMILY[who].name;
  const p = $('sunday-text');
  p.textContent = text;
  p.classList.toggle('narration', who === 'narrator');
  if (who !== 'narrator') requestAnimationFrame(() => paintPortrait(face, FAMILY[who].look));
  const choices = $('sunday-choices');
  choices.innerHTML = '';
  show($('sunday-next'), 'line' in beat);
  $('sunday-next').textContent = sundayAt === sundayBeats.length - 1 ? 'Back to it' : 'Next';
  if ('choice' in beat) {
    for (const opt of beat.choice.options) {
      const b = document.createElement('button');
      b.textContent = opt.label;
      b.addEventListener('click', () => {
        sfx.click();
        if (opt.plan) {
          store.data.barnPlan = opt.plan;
          store.save();
          applyLook();
        }
        sundayBeats.splice(sundayAt + 1, 0, ...opt.reply.map((line) => ({ line })));
        sundayAt++;
        showSundayBeat();
      });
      choices.append(b);
    }
  }
  if (top() === 'sunday') {
    resize();
    frameTable();
  }
}

$('sunday-next').addEventListener('click', () => {
  sfx.click();
  if (hatDayRunning) {
    if (hatAt >= hatBeats.length - 1) closeHatDay();
    else {
      hatAt++;
      showHatBeat();
    }
    return;
  }
  if (sundayAt >= sundayBeats.length - 1) closeSunday();
  else {
    sundayAt++;
    showSundayBeat();
  }
});
$('sunday-leave').addEventListener('click', () => {
  sfx.click();
  if (hatDayRunning) closeHatDay();
  else closeSunday();
});

// --- Hat Day ---------------------------------------------------------------------------------
// Everyone beaten at their own game: the family gathers under the big tree for silly hats.
let hatBeats: HatBeat[] = [];
let hatAt = 0;

function openHatDay(): void {
  hatBeats = hatDayScript(hub.explorer);
  hatAt = 0;
  hatDayRunning = true;
  hubView.hatsOn.clear();
  show($('sunday-photo'), false);
  hub.gather(true, 'lawn');
  sfx.discover();
  $('sunday').querySelector('.dialog')!.setAttribute('aria-label', 'Hat Day');
  $('sunday-leave').textContent = 'Head back out';
  showHatBeat();
  open('sunday');
  frameLawn();
}

function frameLawn(): void {
  hubView.snapTo(1210, 430);
  hubView.cam.y += hubView.insets.bottom / 2 / hubView.cam.zoom;
  hubView.clampCam();
}

function showHatBeat(): void {
  const beat = hatBeats[hatAt];
  if (!('line' in beat)) return;
  const face = $<HTMLCanvasElement>('sunday-face');
  const who = beat.line.who;
  show(face, who !== 'narrator');
  $('sunday-who').textContent = who === 'narrator' ? '' : FAMILY[who].name;
  const p = $('sunday-text');
  p.textContent = beat.line.text;
  p.classList.toggle('narration', who === 'narrator');
  // Hats go on as they come out of the box (and stay on for everyone already given one).
  hubView.hatsOn.clear();
  for (let i = 0; i <= hatAt; i++) {
    const h = hatBeats[i].hat;
    if (h) hubView.hatsOn.add(h);
  }
  if (beat.hat && beat.hat !== 'dogs') {
    sfx.collect();
    const n = beat.hat === hub.explorer ? hub.player : hub.npcs.find((x) => x.who === beat.hat);
    if (n) hubView.hatPop(n.x, n.y);
  }
  if (beat.photo) {
    sfx.shutter();
    hubView.flashT = 0.6;
    setTimeout(() => hubView.confetti(), 250);
  }
  // Once it's taken, the print comes up out of the flash and stays for the rest of the scene.
  const print = $<HTMLCanvasElement>('sunday-photo');
  const taken = hatBeats.slice(0, hatAt + 1).some((b) => b.photo);
  if (taken && print.hidden) {
    show(print, true);
    print.classList.toggle('developing', !!beat.photo && !reducedMotion);
    requestAnimationFrame(() => paintPage(print, 'hatday', store.data));
  } else if (!taken) show(print, false);
  if (who !== 'narrator') requestAnimationFrame(() => paintPortrait(face, FAMILY[who].look, { hat: hubView.sillyHat(who) }));
  $('sunday-choices').innerHTML = '';
  show($('sunday-next'), true);
  $('sunday-next').textContent = hatAt === hatBeats.length - 1 ? 'Back to it' : 'Next';
  if (top() === 'sunday') {
    resize();
    frameLawn();
  }
}

function closeHatDay(): void {
  const first = !store.data.hatDay;
  hatDayRunning = false;
  // Leaving early still counts: the hats are handed out either way.
  if (first) {
    const before = unlockedRewards(store.data);
    store.data.hatDay = true;
    store.data.cosmetics.silly = true;
    store.save();
    announceUnlocks(before);
  }
  $('sunday').querySelector('.dialog')!.setAttribute('aria-label', 'Sunday at the Barn');
  show($('sunday-photo'), false);
  hub.gather(false);
  close();
  applyLook();
  hubView.snap();
  if (first) toast.show('<b>Silly hats for everyone</b>They stay on around the homestead. Switch them off in Rewards if you must.', 4.5);
}

// --- Lockbox ---------------------------------------------------------------------------------
function syncDials(): void {
  $('dial-0').textContent = String(dial[0]);
  $('dial-1').textContent = String(dial[1]);
}
document.querySelectorAll<HTMLElement>('.dial-btn').forEach((b) =>
  b.addEventListener('click', () => {
    const i = Number(b.dataset.dial);
    dial[i] = (dial[i] + Number(b.dataset.d) + 10) % 10;
    sfx.tick();
    syncDials();
  }),
);
$('lock-close').addEventListener('click', () => {
  sfx.click();
  close();
  // Step away so the lockbox doesn't pop straight back up.
  const g = hub.stationPos(activity('hunt'));
  hub.teleport(g.x, g.y + 150);
});
$('lock-open').addEventListener('click', () => {
  if (dial[0] !== LOCKBOX_CODE[0] || dial[1] !== LOCKBOX_CODE[1]) {
    sfx.denied();
    const lines = ['"Not quite. Go have a look at the barn, kiddo."', '"Nope. Big red barn. Big white letters."', '"Close! Well, no. But keep trying."'];
    $('lock-line').textContent = lines[Math.floor(Math.random() * lines.length)];
    return;
  }
  sfx.victory();
  const m = hub.mission;
  const hints = m?.kind === 'hunt' ? m.hints : 0;
  const stars = hints === 0 ? 3 : hints <= 2 ? 2 : 1;
  const before = unlockedRewards(store.data);
  store.data.hunt.done = true;
  store.data.hunt.found = [];
  hub.huntFound.clear();
  hub.endMission();
  store.save();
  stack.length = 0;
  showResults(
    'hunt-1',
    {
      stars,
      score: 1000 - hints * 150,
      title: 'Lockbox open!',
      sub: 'Inside, wrapped in a handkerchief: a box of new bulbs and a note. "For the string lights at Barn 89. Every one of them should shine." Grandpa winks.',
      lines: [
        { label: 'Lost things found', value: '5 of 5' },
        { label: 'Hints used', value: String(hints) },
      ],
      finished: true,
    },
    before,
  );
});

// --- Activity board, rewards, map -----------------------------------------------------------
/** Star rows for the open challenges, then one chip saying how many are still to come. */
function chalChips(chs: readonly { id: string; name: string }[]): string {
  const s = store.data;
  const open = chs.filter((ch) => isUnlocked(s, ch.id));
  const shut = chs.length - open.length;
  return (
    open.map((ch) => `<span class="chal" title="${ch.name}">${starRow(s.stars[ch.id] ?? 0, 3, 13)}</span>`).join('') +
    (shut ? `<span class="chal locked">${shut} more to unlock</span>` : '')
  );
}

function buildBoard(): void {
  const s = store.data;
  buildHatDay();
  $('board-sub').textContent = `${totalStars(s)} of ${MAX_STARS} stars earned. Stars unlock rewards.`;
  const ul = $('board-list');
  ul.innerHTML = '';
  for (const a of ACTIVITIES) {
    const who = FAMILY[a.who];
    const li = document.createElement('li');
    const c = document.createElement('canvas');
    c.className = 'face';
    const st = activityStars(s, a.id);
    const best = Math.max(0, ...a.challenges.map((ch) => s.best[ch.id] ?? 0));
    const info = document.createElement('div');
    info.className = 'board-info';
    info.innerHTML = `<b>${a.title}</b><small>with ${hostNames(a)}</small><span class="chals">${chalChips(a.challenges)}</span>${best ? `<small>Best score ${best}</small>` : ''}`;
    const b = document.createElement('button');
    b.className = 'go-btn';
    b.textContent = st.got ? 'Play' : 'Try it';
    b.addEventListener('click', () => {
      sfx.click();
      openIntro(a.id);
    });
    li.append(c, info, b);
    ul.append(li);
    requestAnimationFrame(() => paintPortrait(c, who.look));
  }
  const sec = $('secrets');
  sec.innerHTML = [
    `<li><b>${s.ornaments.length}/${ORNAMENT_COUNT}</b> Christmas ornaments found</li>`,
    `<li><b>${s.pets.length}/${CAT_COUNT}</b> barn cats petted</li>`,
    `<li><b>${s.discoveries.length}/${shared.map.discoveries.length}</b> places discovered</li>`,
    `<li><b>${s.wildlife.length}/${SPECIES_COUNT}</b> wild animals in the field guide</li>`,
    `<li><b>${s.fetches}</b> fetches · <b>${s.carrots}</b> carrots for the donkeys · <b>${s.eggs}</b> eggs gathered</li>`,
    ...(familyTally() ? [`<li><b>Family rounds won</b> ${familyTally()}</li>`] : []),
    ...(s.presents.length || seasonAt(clockNow()).presents ? [`<li><b>${s.presents.length}/${FAMILY_ORDER.length}</b> Christmas presents opened</li>`] : []),
    `<li><b>${Object.keys(s.restored).length}/${PIECES.length}</b> pieces restored in the Blue Star workshop</li>`,
    `<li><b>Sunday at the Barn</b> ${s.barnPlan ? `Next chapter: ${BARN_PLAN_LABEL[s.barnPlan].toLowerCase()}.` : 'Pull up a chair at the long table under the string lights, whenever you like.'}</li>`,
  ].join('');
}

/** Short names for each person's own game, to fit under their face. */
const HAT_DAY_GAME: Record<FamilyId, string> = { natalie: 'Kitten Cowgirl', jay: 'Yard Boss', megan: 'Morning Rounds', jason: 'Woodpile', grandpa: 'Treasure Hunt' };

/** Hat Day progress: everyone's face, ticked once you've beaten them at their own game. */
function buildHatDay(): void {
  const s = store.data;
  const n = beatenCount(s);
  $('hatday-sub').textContent = s.hatDay
    ? 'Everyone got a silly hat. Walk up to the big tree on the front lawn for another family photo.'
    : n >= FAMILY_ORDER.length
      ? 'Everyone is beaten! The family is waiting under the big tree on the front lawn.'
      : 'Beat each of them at their own game (every challenge, at least one star) and the whole family gets together for something silly.';
  const ul = $('hatday-list');
  ul.innerHTML = '';
  for (const who of HAT_ORDER) {
    const f = FAMILY[who];
    const won = beaten(s, who);
    const li = document.createElement('li');
    li.className = won ? 'beat' : '';
    const c = document.createElement('canvas');
    const game = activity(PRIMARY_GAME[who]);
    const label = document.createElement('span');
    label.textContent = f.name;
    const small = document.createElement('small');
    small.textContent = won ? (s.hatDay ? SILLY_HAT_NAME[who] : 'Beaten') : HAT_DAY_GAME[who];
    li.setAttribute('aria-label', `${f.name}: ${won ? 'beaten' : `not yet beaten at ${game.title}`}`);
    li.append(c, label, small);
    ul.append(li);
    requestAnimationFrame(() => paintPortrait(c, f.look, { hat: s.hatDay && won ? hubView.sillyHat(who) ?? undefined : undefined }));
  }
}

/** The Big Country Field Guide: everything you've spotted, and silhouettes of what's still out there. */
function buildField(): void {
  const s = store.data;
  const n = s.wildlife.length;
  $('field-sub').textContent =
    n >= SPECIES_COUNT ? 'Every one of them spotted. A true Big Country naturalist.' : `${n} of ${SPECIES_COUNT} spotted. Walk close enough for a good look and it goes in the guide.`;
  const ul = $('field-list');
  ul.innerHTML = '';
  for (const sp of SPECIES) {
    const seen = s.wildlife.includes(sp.id);
    const li = document.createElement('li');
    li.className = seen ? 'seen' : '';
    const c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    const info = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = seen ? sp.name : 'Not spotted yet';
    const p = document.createElement('p');
    p.textContent = seen ? sp.fact : sp.where;
    info.append(b, p);
    li.append(c, info);
    ul.append(li);
    paintSpecies(c, sp.id, seen);
  }
}

/** What's left to unlock a ride, e.g. "2/3 Yard Boss stars". */
function rideNeed(id: RideId): string {
  const u = RIDES[id].unlock;
  return u ? `${Math.min(u.stars, activityStars(store.data, u.game).got)}/${u.stars} ${u.label} stars` : '';
}

/** Whose a ride or a bicycle in the Rewards list is, and what it is. */
function rewardWheels(r: { id: string; how?: string }): { who: FamilyId; w: WheelsId } {
  return r.how === 'bike' ? { who: r.id.replace('bike-', '') as FamilyId, w: 'bike' } : { who: RIDES[r.id as RideId].owner, w: r.id as RideId };
}

/**
 * The ride button under the menu: whoever is exploring hops on and off their wheels with it
 * (a kid with a bicycle and a ride goes round all three: on foot, bicycle, ride).
 */
function paintWheels(): void {
  const who = store.data.explorer;
  const on = wheelsOn(store.data, who);
  const shown = on ?? wheelsFor(store.data, who)[0];
  const btn = $('wheels-btn');
  btn.dataset.wheels = shown ?? '';
  if (!shown) return;
  btn.classList.toggle('on', !!on);
  btn.setAttribute('aria-pressed', String(!!on));
  btn.setAttribute('aria-label', on ? `Riding the ${WHEELS_NOUN[shown]}. Tap to change.` : `Ride the ${WHEELS_NOUN[shown]}`);
  const cv = $<HTMLCanvasElement>('wheels-ico');
  const size = 36;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  cv.width = cv.height = size * dpr;
  const g = cv.getContext('2d')!;
  const box = RIDE_BOX[shown];
  const k = Math.min((size - 4) / box.w, (size - 4) / box.h);
  g.setTransform(dpr * k, 0, 0, dpr * k, (dpr * size) / 2, dpr * (size / 2 + (box.h * k) / 2 - 1));
  g.clearRect(-size, -size * 4, size * 2, size * 8);
  drawRide(g, shown, 0, 0, 1, false, 0.6, BIKES[who]);
  drawRide(g, shown, 0, 0, 1, true, 0.6, BIKES[who]);
}
$('wheels-btn').addEventListener('click', () => {
  const who = store.data.explorer;
  sfx.click();
  setWheels(store.data, who, nextWheels(store.data, who));
  store.addTo('seen', `wheels-${who}`);
  store.save();
  applyLook();
});

function buildRewards(): void {
  const s = store.data;
  const stars = totalStars(s);
  $('rewards-sub').textContent = `${stars} of ${MAX_STARS} stars. Play the family's games to unlock more.`;
  const ul = $('reward-list');
  ul.innerHTML = '';
  const c = s.cosmetics;
  for (const r of REWARDS) {
    const got = rewardUnlocked(s, r);
    const li = document.createElement('li');
    li.className = got ? 'got' : 'locked';
    const need =
      r.stars !== undefined
        ? `${starSvg(false, 14)} ${r.stars} stars`
        : r.how === 'pets'
          ? `${s.pets.length}/${CAT_COUNT} cats petted`
          : r.how === 'ride'
            ? rideNeed(r.id as RideId)
            : r.how === 'wildlife'
              ? `${s.wildlife.length}/${SPECIES_COUNT} spotted`
              : r.how === 'hatday'
                ? `${beatenCount(s)}/${FAMILY_ORDER.length} beaten`
                : r.how === 'presents'
                  ? 'At Christmas'
                  : 'Secret';
    let control = '';
    if (got) {
      if (r.kind === 'hat') control = `<button class="toggle ${c.hat === r.hat ? 'on' : ''}" data-hat="${r.hat}">${c.hat === r.hat ? 'Wearing' : 'Wear'}</button>`;
      else if (r.kind === 'mower') {
        const paint = r.id.replace('mower-', '');
        control = `<button class="toggle ${c.mower === paint ? 'on' : ''}" data-mower="${paint}">${c.mower === paint ? 'In use' : 'Use'}</button>`;
      } else if (r.kind === 'ride') control = `<button class="toggle ${c.ride ? 'on' : ''}" data-flag="ride">${c.ride ? 'On' : 'Off'}</button>`;
      else if (r.kind === 'vehicle') {
        const { who, w } = rewardWheels(r);
        const on = wheelsOn(s, who) === w;
        control = `<button class="toggle ${on ? 'on' : ''}" data-wheels="${r.id}">${on ? 'On' : 'Off'}</button>`;
      }
      else if (r.id === 'evening' || r.id === 'holiday' || r.id === 'silly' || r.id === 'bandanas') control = `<button class="toggle ${c[r.id] ? 'on' : ''}" data-flag="${r.id}">${c[r.id] ? 'On' : 'Off'}</button>`;
      else control = '<span class="have">Done</span>';
    }
    li.innerHTML = `<div><b>${r.name}</b><small>${got ? r.desc : r.how === 'hunt' ? "Finish Grandpa's Treasure Hunt." : r.desc}</small></div>${got ? control : `<span class="need">${need}</span>`}`;
    ul.append(li);
  }
  ul.querySelectorAll<HTMLElement>('[data-hat]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx.click();
      const h = b.dataset.hat as HatKind;
      c.hat = c.hat === h ? 'default' : h;
      store.save();
      applyLook();
      buildRewards();
    }),
  );
  ul.querySelectorAll<HTMLElement>('[data-mower]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx.click();
      const p = b.dataset.mower as 'green' | 'gold';
      c.mower = c.mower === p ? 'red' : p;
      store.save();
      applyLook();
      buildRewards();
    }),
  );
  ul.querySelectorAll<HTMLElement>('[data-flag]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx.click();
      const f = b.dataset.flag as 'ride' | 'evening' | 'holiday' | 'silly' | 'bandanas';
      c[f] = !c[f];
      store.save();
      applyLook();
      buildRewards();
    }),
  );
  // A ride and a bicycle are one or the other: switching one on parks the other.
  ul.querySelectorAll<HTMLElement>('[data-wheels]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx.click();
      const { who, w } = rewardWheels(REWARDS.find((r) => r.id === b.dataset.wheels)!);
      setWheels(s, who, wheelsOn(s, who) === w ? null : w);
      store.save();
      applyLook();
      buildRewards();
    }),
  );
}

function openMap(): void {
  const cv = $<HTMLCanvasElement>('map-canvas');
  const panel = cv.parentElement!;
  let maxW = Math.min(Math.max(200, panel.clientWidth - 36), 560);
  let maxH = Math.max(200, window.innerHeight - 230);
  if (sideways.matches) {
    // Sideways, the words and Close stand beside the map (style.css), so it gets the full height.
    const inside = (el: HTMLElement) => {
      const s = getComputedStyle(el);
      return parseFloat(s.paddingTop) + parseFloat(s.paddingBottom);
    };
    maxW = 560;
    maxH = Math.max(200, $('map').clientHeight - inside($('map')) - inside(panel) - (panel.offsetHeight - panel.clientHeight));
  }
  mapHits = paintMap(cv, shared.map, { x: hub.player.x, y: hub.player.y, who: hub.explorer }, maxW, maxH, (id) => hub.stationPos(activity(id)), (id) => id === 'race' && !hub.raceOpen);
}
$('map-canvas').addEventListener('click', (e) => {
  const r = (e.target as HTMLElement).getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  let best: MapHit | null = null;
  let bd = Infinity;
  for (const h of mapHits) {
    const d = Math.hypot(h.x - x, h.y - y);
    if (d < h.r + 14 && d < bd) {
      bd = d;
      best = h;
    }
  }
  if (!best) return;
  sfx.click();
  // Straight over to wherever they are right now.
  const at = hub.stationPos(activity(best.id));
  hub.teleport(at.x, at.y + 70);
  hubView.snap();
  closeAll();
});

// --- Intro / challenge picker ---------------------------------------------------------------
function openIntro(id: GameId): void {
  const a = activity(id);
  introActivity = id;
  const who = FAMILY[hostFor(a, hub.explorer)];
  $('intro-title').textContent = a.title;
  $('intro-who').textContent = a.also ? `with ${hostNames(a)}. ${who.name}: "${a.line}"` : `with ${who.name}: "${a.line}"`;
  requestAnimationFrame(() => paintPortrait($<HTMLCanvasElement>('intro-face'), who.look, { wave: true }));
  // Default to the first unlocked challenge without three stars.
  const unlocked = a.challenges.filter((c) => isUnlocked(store.data, c.id));
  introChallenge = (unlocked.find((c) => (store.data.stars[c.id] ?? 0) < 3) ?? unlocked[unlocked.length - 1] ?? a.challenges[0]).id;
  buildIntroChallenges();
  $('intro-howto').innerHTML = HOWTO[id].map((l) => `<li>${l}</li>`).join('');
  show($('intro-extra'), id === 'kitten');
  show($('intro-party'), id === 'putt');
  $('intro-start').textContent = id === 'hunt' && store.data.hunt.found.length && !store.data.hunt.done ? 'Keep looking' : 'Start';
  if (top() !== 'intro') open('intro');
}

/** What each star takes, a line apiece. */
function goalList(id: string): string {
  return `<span class="goals">${starGoals(id).map((g, i) => `<span><i role="img" aria-label="${i + 1} star${i ? 's' : ''}">${starRow(i + 1, i + 1, 14)}</i>${g}</span>`).join('')}</span>`;
}

function buildIntroChallenges(): void {
  const a = activity(introActivity);
  const box = $('intro-challenges');
  box.innerHTML = '';
  a.challenges.forEach((c, i) => {
    const b = document.createElement('button');
    const un = isUnlocked(store.data, c.id);
    b.className = `chal-btn ${c.id === introChallenge ? 'on' : ''} ${un ? '' : 'locked'}`;
    b.disabled = !un;
    b.setAttribute('aria-pressed', String(c.id === introChallenge));
    const lockedWhy = c.game === 'race' ? `Comes with ${rideForRace(c.id).name}: ${rideNeed(rideForRace(c.id).id)}` : `Get 1 star on ${a.challenges[i - 1]?.name} to unlock`;
    b.innerHTML = `<b>${c.name}</b><span>${un ? starRow(store.data.stars[c.id] ?? 0, 3, 14) : lockedWhy}</span><small>${c.blurb}</small>${c.id === introChallenge ? goalList(c.id) : ''}`;
    b.addEventListener('click', () => {
      sfx.click();
      introChallenge = c.id;
      buildIntroChallenges();
    });
    box.append(b);
  });
  ($('intro-start') as HTMLButtonElement).disabled = !isUnlocked(store.data, introChallenge);
}

$('intro-start').addEventListener('click', () => {
  sfx.unlock();
  sfx.click();
  startChallenge(introChallenge);
});
$('intro-close').addEventListener('click', () => {
  sfx.click();
  close();
});
$('intro-extra').addEventListener('click', () => {
  sfx.click();
  open('herd');
});
$('intro-party').addEventListener('click', () => {
  sfx.click();
  open('party');
});
$('herd-close').addEventListener('click', () => {
  sfx.click();
  close();
});

function buildRoster(): void {
  const ul = $('roster');
  ul.innerHTML = '';
  for (const k of LEVELS[0].kittens) {
    const li = document.createElement('li');
    const c = document.createElement('canvas');
    c.width = 112;
    c.height = 88;
    const g = c.getContext('2d')!;
    g.scale(2.6, 2.6);
    drawKittenFigure(g, { x: 21, y: 29, faceX: 1, coat: k.coat, pose: 'sit', phase: 0, speed: 0, alarm: 0, happy: store.data.pets.includes(k.id) || false, clock: 1 });
    const t = PERSONALITIES[k.personality];
    const info = document.createElement('div');
    info.innerHTML = `<b>${k.name}</b><span class="trait">${t.label}</span><p>${t.blurb}</p>`;
    li.append(c, info);
    ul.append(li);
  }
}

// --- Animal names ----------------------------------------------------------------------------
/** Put the family's names on the cats (here and in Kitten Cowgirl) and the chihuahuas. */
function applyNames(): void {
  const n = store.data.names;
  for (const lv of LEVELS) for (const k of lv.kittens) k.name = nameFor(n, k.id);
  for (const c of hub.cats) c.name = nameFor(n, c.nameId);
  for (const d of hub.pups) d.name = nameFor(n, d.def.id);
}

function animalCanvas(draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 112;
  c.height = 88;
  const g = c.getContext('2d')!;
  draw(g);
  return c;
}

function buildNames(): void {
  const ul = $('names-list');
  ul.innerHTML = '';
  for (const a of NAMEABLE) {
    const li = document.createElement('li');
    let pic: HTMLCanvasElement;
    let what: string;
    if (a.kind === 'cat') {
      const k = LEVELS[0].kittens.find((x) => x.id === a.id)!;
      pic = animalCanvas((g) => {
        g.scale(2.6, 2.6);
        drawKittenFigure(g, { x: 21, y: 29, faceX: 1, coat: k.coat, pose: 'sit', phase: 0, speed: 0, alarm: 0, happy: false, clock: 1 });
      });
      what = `Barn cat · ${PERSONALITIES[k.personality].label}`;
    } else {
      const d = CHIHUAHUAS.find((x) => x.id === a.id)!;
      pic = animalCanvas((g) => {
        g.scale(1.7, 1.7);
        drawDog(g, { ...d, size: 1 }, { x: 30, y: 49, faceX: 1, pose: 'sit', phase: 0, clock: 0, wag: 0.5 });
      });
      what = "Grandpa's chihuahua";
    }
    const info = document.createElement('label');
    info.className = 'name-info';
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = NAME_MAX;
    input.placeholder = a.name;
    input.value = store.data.names[a.id] ?? '';
    input.autocomplete = 'off';
    input.setAttribute('autocapitalize', 'words');
    input.setAttribute('enterkeyhint', 'done');
    input.spellcheck = false;
    const small = document.createElement('small');
    small.textContent = what;
    info.append(input, small);
    const commit = () => {
      const n = cleanName(input.value);
      if (!n || n === a.name) delete store.data.names[a.id];
      else store.data.names[a.id] = n;
      input.value = store.data.names[a.id] ?? '';
      store.save();
      applyNames();
    };
    input.addEventListener('change', commit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') input.blur();
    });
    li.append(pic, info);
    ul.append(li);
  }
  const locked = $('names-locked');
  locked.innerHTML = '';
  for (const a of NAMED_BY_FAMILY) {
    const li = document.createElement('li');
    const dog = DOGS.find((d) => d.id === a.id);
    const donkey = DONKEYS.find((d) => d.id === a.id);
    const pic = animalCanvas((g) => {
      if (dog) {
        g.scale(1.8, 1.8);
        drawDog(g, { ...dog, size: 1 }, { x: 28, y: 47, faceX: 1, pose: 'sit', phase: 0, clock: 0, wag: 0.5 });
      } else if (donkey) {
        g.scale(1.05, 1.05);
        drawDonkey(g, donkey, { x: 50, y: 80, faceX: 1, walking: false, phase: 0, clock: 0, graze: false, bray: false });
      }
    });
    const info = document.createElement('div');
    info.className = 'name-info';
    const b = document.createElement('b');
    b.textContent = a.name;
    const small = document.createElement('small');
    small.textContent = `${a.what} · named by the family`;
    info.append(b, small);
    li.append(pic, info);
    locked.append(li);
  }
}

// --- Minigames -------------------------------------------------------------------------------
function makeScene(id: string): GameScene | null {
  const c = challengeDef(id);
  if (c.game === 'kitten') return new KittenScene(ctx, LEVELS.find((l) => l.id === id)!, shared);
  if (c.game === 'mower') return new MowerScene(ctx, MOW_LEVELS.find((l) => l.id === id)!, shared);
  if (c.game === 'woodpile') return new WoodScene(ctx, WOOD_ROUNDS.find((r) => r.id === id)!);
  if (c.game === 'putt') return new PuttScene(ctx, PUTT_ROUNDS.find((r) => r.id === id)!);
  if (c.game === 'puzzle') return new PuzzleScene(ctx, PUZZLE_ROUNDS.find((r) => r.id === id)!);
  // The ball games are played by whoever is exploring.
  const who = store.data.explorer;
  if (c.game === 'hoops') return new HoopsScene(ctx, HOOPS_ROUNDS.find((r) => r.id === id)!, who, explorerHat());
  if (c.game === 'volley') return new VolleyScene(ctx, VOLLEY_ROUNDS.find((r) => r.id === id)!, who, explorerHat());
  if (c.game === 'batting') return new BattingScene(ctx, BATTING_ROUNDS.find((r) => r.id === id)!, who, explorerHat());
  if (c.game === 'passing') return new PassingScene(ctx, PASSING_ROUNDS.find((r) => r.id === id)!, who, explorerHat());
  if (c.game === 'fishing') return new FishingScene(ctx, FISHING_ROUNDS.find((r) => r.id === id)!, who, explorerHat());
  return null;
}

let currentChallenge = '';

// --- Family round: pass-the-phone Putt-Putt --------------------------------------------------
// Free play for everyone in the room. It never touches the solo stars; outright wins are tallied.
const PARTY_COURSES = [
  ...PUTT_ROUNDS.map((r) => ({ id: r.id, name: r.name, blurb: challengeDef(r.id).blurb, round: r })),
  { id: 'putt-all', name: 'The Full Six', blurb: 'Both courses, back to back.', round: joinRounds('putt-all', 'The Full Six', PUTT_ROUNDS) },
];
/** Who is playing, in the order they tee off on the first hole. */
let partyPlayers: FamilyId[] = [];
let partyCourse = PARTY_COURSES[0].id;

function familyTally(): string {
  const w = store.data.familyWins;
  return FAMILY_ORDER.filter((id) => w[id])
    .sort((a, b) => w[b] - w[a])
    .map((id) => `${FAMILY[id].name} ${w[id]}`)
    .join(' · ');
}

function buildParty(): void {
  if (!partyPlayers.length) partyPlayers = [store.data.explorer];
  const ul = $('party-who');
  ul.innerHTML = '';
  for (const id of FAMILY_ORDER) {
    const m = FAMILY[id];
    const at = partyPlayers.indexOf(id);
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.className = 'party-chip' + (at >= 0 ? ' on' : '');
    b.setAttribute('aria-pressed', String(at >= 0));
    b.setAttribute('aria-label', at >= 0 ? `${m.name}, teeing off number ${at + 1}` : `${m.name}, not playing`);
    const c = document.createElement('canvas');
    const name = document.createElement('span');
    name.textContent = m.name;
    b.append(c, name);
    if (at >= 0) {
      const n = document.createElement('i');
      n.textContent = String(at + 1);
      b.append(n);
    }
    b.addEventListener('click', () => {
      sfx.click();
      partyPlayers = at >= 0 ? partyPlayers.filter((x) => x !== id) : [...partyPlayers, id];
      buildParty();
    });
    li.append(b);
    ul.append(li);
    paintPortrait(c, m.look);
  }
  const enough = partyPlayers.length >= 2;
  $('party-order').textContent = enough ? `Teeing off: ${partyPlayers.map((id) => FAMILY[id].name).join(', then ')}.` : 'Tap at least two people. The numbers are the order you tee off.';
  const box = $('party-course');
  box.innerHTML = '';
  for (const c of PARTY_COURSES) {
    const b = document.createElement('button');
    b.className = `chal-btn ${c.id === partyCourse ? 'on' : ''}`;
    b.setAttribute('aria-pressed', String(c.id === partyCourse));
    b.innerHTML = `<b>${c.name}</b><span>${c.round.holes.length} holes</span><small>${c.blurb}</small>`;
    b.addEventListener('click', () => {
      sfx.click();
      partyCourse = c.id;
      buildParty();
    });
    box.append(b);
  }
  $<HTMLButtonElement>('party-start').disabled = !enough;
}

$('party-start').addEventListener('click', () => {
  sfx.unlock();
  sfx.click();
  if (partyPlayers.length < 2) return;
  const course = PARTY_COURSES.find((c) => c.id === partyCourse) ?? PARTY_COURSES[0];
  currentChallenge = 'putt-1';
  if (mode === 'hub') returnSpot = { x: hub.player.x, y: hub.player.y };
  stack.length = 0;
  resultsUp = false;
  paused = false;
  cheerFor = null;
  toast.clear();
  reveal();
  runScene(new PuttPartyScene(ctx, [...partyPlayers], course.round));
});

/** Show whatever the round is waiting on: the hand-over card, or the scorecard. */
function partyScreens(scene: PuttPartyScene): void {
  if (paused || stack.length) return;
  const q = scene.party.prompt;
  if (!q) return;
  if (q.kind === 'turn') {
    open('turn');
    buildTurn(scene);
  } else {
    open('card');
    buildCard(scene);
  }
}

function buildTurn(scene: PuttPartyScene): void {
  const p = scene.party;
  const q = p.prompt;
  if (q?.kind !== 'turn') return;
  const who = FAMILY[p.players[q.player]];
  const hole = p.holes[q.hole];
  $('turn-title').textContent = `${who.name}, you're up`;
  $('turn-sub').textContent = `Hole ${q.hole + 1} of ${p.holes.length}: ${hole.name}. Par ${hole.par}.`;
  $('turn-note').textContent = `${q.honors ? 'Best on the last hole, so first on this tee. ' : ''}Pass the phone to ${who.name}.`;
  paintPortrait($<HTMLCanvasElement>('turn-face'), who.look, { wave: true });
}

function buildCard(scene: PuttPartyScene): void {
  const p = scene.party;
  const q = p.prompt;
  if (q?.kind !== 'card') return;
  const totals = p.players.map((_, i) => p.total(i));
  const lead = p.leaders();
  const name = (i: number) => FAMILY[p.players[i]].name;
  const names = lead.map(name);
  const listed = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];

  if (q.last) {
    const winner = lead.length === 1 ? p.players[lead[0]] : null;
    if (!scene.recorded) {
      scene.recorded = true;
      sfx.victory();
      if (winner) {
        store.data.familyWins[winner] = (store.data.familyWins[winner] ?? 0) + 1;
        store.save();
      }
    }
    $('card-title').textContent = winner ? `${FAMILY[winner].name} wins!` : `${listed} tie`;
    $('card-sub').textContent = winner ? FAMILY_ROUND_WINS[winner] : FAMILY_ROUND_TIE;
  } else {
    const next = p.holes[q.hole + 1];
    const margin = Math.min(...totals.filter((_, i) => !lead.includes(i))) - totals[lead[0]];
    const standing = lead.length === p.players.length ? 'All level.' : lead.length === 1 ? `${names[0]} leads by ${margin}.` : `${listed} share the lead.`;
    $('card-title').textContent = `After hole ${q.hole + 1}`;
    $('card-sub').textContent = `${standing} Next: ${next.name}.`;
  }

  // The card: holes across, players down. Under par is circled, the way a real scorecard does it.
  const rows = p.players.map((_, i) => i);
  if (q.last) rows.sort((a, b) => totals[a] - totals[b]);
  const head = `<tr><th scope="col">Hole</th>${p.holes.map((_, i) => `<th scope="col">${i + 1}</th>`).join('')}<th scope="col">Total</th></tr>`;
  const par = `<tr class="par"><th scope="row">Par</th>${p.holes.map((h) => `<td>${h.par}</td>`).join('')}<td>${p.holes.reduce((n, h) => n + h.par, 0)}</td></tr>`;
  const body = rows
    .map((i) => {
      const cells = p.holes
        .map((h, k) => {
          const st = p.card[i][k];
          if (st === undefined) return '<td></td>';
          return `<td>${st < h.par ? `<i class="${st === 1 ? 'ace' : 'under'}">${st}</i>` : st}</td>`;
        })
        .join('');
      return `<tr class="${lead.includes(i) ? 'lead' : ''}"><th scope="row"><canvas data-who="${p.players[i]}" aria-hidden="true"></canvas><span>${name(i)}</span></th>${cells}<td class="tot">${totals[i]}</td></tr>`;
    })
    .join('');
  const table = $('card-table');
  table.innerHTML = `<thead>${head}${par}</thead><tbody>${body}</tbody>`;
  table.classList.toggle('compact', p.holes.length > 4);
  table.querySelectorAll<HTMLCanvasElement>('canvas').forEach((c) => paintPortrait(c, FAMILY[c.dataset.who as FamilyId].look));

  const tally = familyTally();
  show($('card-wins'), q.last && !!tally);
  $('card-wins').textContent = `Family rounds won on this phone: ${tally}`;
  $('card-next').textContent = q.last ? 'Play again' : `On to hole ${q.hole + 2}`;
  show($('card-players'), q.last);
  $('card-home').textContent = q.last ? 'Back outside' : 'End the round here';
}

$('turn-go').addEventListener('click', () => {
  sfx.click();
  if (game instanceof PuttPartyScene) game.party.acknowledge();
  close();
});
$('card-next').addEventListener('click', () => {
  sfx.click();
  if (game instanceof PuttPartyScene) {
    const q = game.party.prompt;
    if (q?.kind === 'card' && q.last) game.restart();
    else game.party.acknowledge();
  }
  close();
});
$('card-players').addEventListener('click', () => {
  sfx.click();
  leaveGame();
  open('party');
});
$('card-home').addEventListener('click', () => {
  sfx.click();
  leaveGame();
});

// --- Blue Star workshop ----------------------------------------------------------------------
// Grandpa's garage under the blue star. Unhurried and unrewarded: what you finish stays out front.
const WORKSHOP_HOWTO = [
  '<b>Drag</b> over the piece to sand off the old finish, back to bare wood.',
  'Tap a <b>paint can</b> to pick a color, then drag to paint. Switch colors whenever you like.',
  '<b>Tap</b> where the blue star should go.',
  'No clock, and nothing to get wrong. When it is done it goes out front of the shop.',
];

function startWorkshop(): void {
  const done = store.data.restored;
  const left = PIECES.filter((p) => !done[p.id]);
  // Once every piece is done, any of them can be painted again.
  const piece = left[0] ?? PIECES[Math.floor(Math.random() * PIECES.length)];
  const lastOne = left.length === 1 && left[0] === piece;
  currentChallenge = '';
  returnSpot = { x: hub.player.x, y: hub.player.y };
  stack.length = 0;
  resultsUp = false;
  paused = false;
  cheerFor = null;
  toast.clear();
  reveal();
  game?.exit();
  game = new WorkshopScene(ctx, piece, lastOne);
  mode = 'game';
  syncScreens();
  game.enter({ cosmetics: store.data.cosmetics, decor: decor(), insetTop: insetTop() });
  resize();
  acc = 0;
  last = performance.now();
  sfx.startMusic();
}

function finishWorkshop(scene: WorkshopScene): void {
  store.data.restored[scene.piece.id] = scene.restored();
  store.save();
  cheerFor = 'grandpa';
  leaveGame();
  toast.show(`<b>${scene.piece.name}</b>It's out front of the Blue Star shop now, for good.`, 4.5);
}

/** Up the ladder into the treehouse: nothing scored, straight back out to the ladder after. */
function startTreehouse(): void {
  currentChallenge = '';
  returnSpot = { x: hub.player.x, y: hub.player.y };
  stack.length = 0;
  resultsUp = false;
  paused = false;
  cheerFor = null;
  toast.clear();
  reveal();
  game?.exit();
  const d = store.data;
  game = new TreehouseScene(ctx, { explorer: hub.explorer, look: d.treehouse, treasures: d.treasures, wildlife: d.wildlife, keepsakes: d.keepsakes }, hub, hubView, () => sky.light);
  mode = 'game';
  syncScreens();
  game.enter({ cosmetics: d.cosmetics, decor: decor(), insetTop: insetTop() });
  resize();
  acc = 0;
  last = performance.now();
  sfx.tock();
}

function finishTreehouse(): void {
  store.save();
  leaveGame();
}

function startChallenge(id: string): void {
  const c = challengeDef(id);
  if (!isUnlocked(store.data, id)) return;
  currentChallenge = id;
  // Remember where they were standing (only when setting off from the homestead itself).
  const onFoot = c.game === 'rounds' || c.game === 'hunt' || c.game === 'race' || c.game === 'barrels' || c.game === 'seek';
  if (mode === 'hub') returnSpot = onFoot ? null : { x: hub.player.x, y: hub.player.y };
  stack.length = 0;
  resultsUp = false;
  paused = false;
  cheerFor = null;
  toast.clear();
  reveal();
  if (onFoot) {
    game?.exit();
    game = null;
    mode = 'hub';
    if (c.game === 'rounds') {
      hub.startRounds();
      applyLook();
      hubView.snap();
      toast.show('<b>Go!</b>Six chores, any order. The clock is running.', 3);
    } else if (c.game === 'race') {
      hub.startRace(rideForRace(id).id);
      applyLook();
      hubView.snap();
      toast.show('<b>On your marks...</b>Two laps. Ride through every glowing gate.', 2.6);
    } else if (c.game === 'barrels') {
      hub.startBarrels();
      applyLook();
      hubView.snap();
      toast.show('<b>Ready...</b>Round each barrel in order, then back out the gate.', 2.6);
    } else if (c.game === 'seek') {
      hub.startSeek();
      applyLook();
      hubView.snap();
      toast.show(`<b>Eyes shut, count to three...</b>${FAMILY[hub.explorer === 'jay' ? 'natalie' : 'jay'].name} is hiding.`, 2.8);
    } else {
      if (store.data.hunt.done && !store.data.hunt.found.length) hub.huntFound.clear();
      hub.startHunt();
      toast.show('<b>Grandpa\'s first clue is up top.</b>Lost things glint when you get close.', 4);
    }
    lastMission = '';
    sfx.startMusic();
    updateMissionHud();
    syncScreens();
    // Frame the explorer below the chore card now that it's on screen.
    hubView.snap();
    return;
  }
  runScene(makeScene(id)!);
}

/** Hand the screen over to a minigame. */
function runScene(scene: GameScene): void {
  game?.exit();
  game = scene;
  mode = 'game';
  syncScreens();
  scene.enter({ cosmetics: store.data.cosmetics, decor: decor(), insetTop: insetTop() });
  resize();
  acc = 0;
  last = performance.now();
  sfx.startMusic();
}

function pauseGame(): void {
  if (mode !== 'game' || !game || paused || resultsUp) return;
  paused = true;
  $('pause-sub').textContent = game.pauseText();
  sfx.stopMusic();
  sfx.setEngine(-1);
  open('pause');
}

function resumeGame(): void {
  if (!paused) return;
  paused = false;
  stack.length = 0;
  last = performance.now();
  acc = 0;
  sfx.resume();
  sfx.startMusic();
  syncScreens();
}

function leaveGame(): void {
  const c = currentChallenge ? challengeDef(currentChallenge) : null;
  game?.exit();
  game = null;
  paused = false;
  resultsUp = false;
  hub.endMission();
  const wasMinigame = mode === 'game';
  mode = 'hub';
  stack.length = 0;
  // Back where they set off from. Chores and the hunt already happen out on the homestead.
  if (wasMinigame && (c || returnSpot)) {
    const a = c ? activity(c.game) : null;
    const spot = returnSpot ?? { x: a!.station.x, y: a!.station.y + 70 };
    hub.teleport(spot.x, spot.y);
  }
  returnSpot = null;
  if (cheerFor) hub.celebrate(cheerFor);
  cheerFor = null;
  applyLook();
  hubView.snap();
  if (wasMinigame) reveal();
  sfx.setEngine(-1);
  sfx.startMusic();
  lastStation = null;
  syncScreens();
}

$('pause-btn').addEventListener('click', () => {
  sfx.click();
  pauseGame();
});
$('resume-btn').addEventListener('click', () => {
  sfx.click();
  resumeGame();
});
$('restart-btn').addEventListener('click', () => {
  sfx.click();
  paused = false;
  stack.length = 0;
  game?.restart();
  syncScreens();
  sfx.startMusic();
});
$('quit-btn').addEventListener('click', () => {
  sfx.click();
  leaveGame();
});
$('howto-btn').addEventListener('click', () => {
  sfx.click();
  if (!currentChallenge) {
    notice('Blue Star workshop', `<ul class="howto">${WORKSHOP_HOWTO.map((l) => `<li>${l}</li>`).join('')}</ul>`, 'Got it');
    return;
  }
  const c = challengeDef(currentChallenge);
  notice(activity(c.game).title, `<ul class="howto">${HOWTO[c.game].map((l) => `<li>${l}</li>`).join('')}</ul>${goalList(c.id)}`, 'Got it');
});

controls.onInteract = () => sfx.unlock();
controls.onPause = () => {
  if (mode === 'game') {
    if (paused) resumeGame();
    else pauseGame();
  } else if (mode === 'hub') {
    if (stack.length) close();
    else open('menu');
  }
};

// --- Results ---------------------------------------------------------------------------------
function showResults(id: string, r: SceneResult, before = unlockedRewards(store.data)): void {
  const prevStars = store.data.stars[id] ?? 0;
  const prevBest = store.data.best[id] ?? 0;
  const { newBest } = store.record(id, r.stars, r.score);
  const fresh = announceUnlocks(before);
  const c = challengeDef(id);
  const a = activity(c.game);
  const idx = a.challenges.findIndex((x) => x.id === id);
  const next = a.challenges[idx + 1];
  const nextNew = !!next && prevStars === 0 && r.stars > 0;
  if (r.stars > 0) cheerFor = a.who;

  $('results-title').textContent = r.title;
  $('results-sub').textContent = r.sub;
  $('stars').innerHTML = [1, 2, 3].map((i) => starSvg(i <= r.stars, 52)).join('');
  $('results-next').innerHTML = r.stars < 3 ? `${r.stars === 0 ? 'First star' : 'Next star'}: <b>${starGoals(id)[r.stars]}</b>` : '';
  $('lines').innerHTML = r.lines.map((l) => `<li><span>${l.label}</span><b>${l.value}</b></li>`).join('');
  $('total').textContent = String(r.score);
  $('results-best').textContent = newBest && prevBest > 0 ? 'New best score!' : prevBest ? `Best: ${Math.max(prevBest, r.score)}` : '';
  const notes: string[] = [];
  if (nextNew) notes.push(`New challenge: <b>${next.name}</b>`);
  for (const f of fresh) notes.push(`Unlocked: <b>${f}</b>`);
  if (!r.finished) notes.push('Get at least one star to unlock the next challenge.');
  // Hat Day: beating someone at their own game for the first time.
  const owner = (Object.keys(PRIMARY_GAME) as FamilyId[]).find((w) => PRIMARY_GAME[w] === c.game);
  if (owner && r.stars > 0 && prevStars === 0 && beaten(store.data, owner)) {
    const n = beatenCount(store.data);
    const name = FAMILY[owner].name;
    if (n >= FAMILY_ORDER.length && !store.data.hatDay) notes.push(`<b>Hat Day!</b> That's everyone beaten. The whole family is meeting under the big tree on the front lawn.`);
    else if (!store.data.hatDay) notes.push(`You beat ${name} at ${owner === 'megan' || owner === 'natalie' ? 'her' : 'his'} own game: <b>${n} of ${FAMILY_ORDER.length}</b> for Hat Day.`);
  }
  $('unlocks').innerHTML = notes.map((n) => `<p>${n}</p>`).join('');
  show($('next-btn'), !!next && isUnlocked(store.data, next.id));
  $('next-btn').textContent = next ? `Next: ${next.name}` : 'Next';
  $('again-btn').textContent = r.finished ? 'Play again' : 'Try again';
  resultsUp = true;
  if (mode === 'hub') {
    hub.endMission();
    applyLook();
  }
  sfx.stopMusic();
  sfx.setEngine(-1);
  stack.length = 0;
  open('results');
  if (fresh.length) setTimeout(() => sfx.collect(), 900);
}

$('again-btn').addEventListener('click', () => {
  sfx.click();
  if (game) {
    stack.length = 0;
    resultsUp = false;
    game.restart();
    sfx.startMusic();
    syncScreens();
  } else startChallenge(currentChallenge);
});
$('next-btn').addEventListener('click', () => {
  sfx.click();
  const c = challengeDef(currentChallenge);
  const a = activity(c.game);
  const next = a.challenges[a.challenges.findIndex((x) => x.id === currentChallenge) + 1];
  if (next) startChallenge(next.id);
});
$('home-btn').addEventListener('click', () => {
  sfx.click();
  leaveGame();
});

// Interruptions: calls, app switching, locking the phone.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseGame();
    sfx.setEngine(-1);
    sfx.suspend();
  } else {
    last = performance.now();
    sfx.resume();
  }
});
window.addEventListener('pagehide', () => pauseGame());

// --- The sky ---------------------------------------------------------------------------------
let thunderN = -1;
/** The day moves on and the weather comes and goes, out on the homestead and behind the title. */
function syncSky(dt: number): void {
  sky.update(dt);
  const w = sky.weather;
  hub.weather = w;
  hub.phase = sky.phase;
  hubView.decor.light = sky.light;
  hubView.decor.weather = w;
  // The time of year, and frost on a clear winter morning that burns off by afternoon.
  const season = seasonOf(clockNow());
  if (hubView.season !== season) hubView.setSeason(season);
  hub.season = season;
  const frosty = season === 'winter' && sky.phase === 'morning' && w.rain < 0.1 ? 1 : 0;
  hubView.frost += (frosty - hubView.frost) * Math.min(1, dt * 0.5);
  // Rain on the roof up in the treehouse, too.
  sfx.setRain(!stack.length && (mode === 'hub' || game instanceof TreehouseScene) ? w.rain : 0);
  // Thunder a moment after each flash, further off the dimmer it was.
  if (w.flashN >= 0 && w.flashN !== thunderN) {
    thunderN = w.flashN;
    if (mode === 'hub' || game instanceof TreehouseScene) sfx.thunder(0.6 + w.flash * 0.6);
  }
}

// --- Main loop -------------------------------------------------------------------------------
let warmed = false;
let seasonT = 30;
const hero = new Hero($<HTMLCanvasElement>('hero'), $('title-controls'));
// The barn's name board is painted, so it is painted again once its lettering has loaded.
void document.fonts?.load('800 20px "Rokkitt"').then(() => {
  hero.reset();
  hubView.repaintSigns();
}, () => undefined);
/** Colors whatever the phone keeps for itself (the status bar strip) to match the scene. */
const edgeTint = new EdgeTint();
/** `?fps`: the frame-rate overlay (ui/fpsMeter.ts). */
const fpsMeter = new URLSearchParams(location.search).has('fps') ? new FpsMeter($('app')) : null;
function frame(now: number): void {
  if (!fpsMeter) return tick(now);
  fpsMeter.begin(now);
  tick(now);
  fpsMeter.end();
}
function tick(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  toast.update(dt);
  syncSky(dt);
  announcePages();
  announcePresent();
  // Sundown can arrive mid-visit: look at the clock again now and then.
  seasonT -= dt;
  if (seasonT <= 0) {
    seasonT = 30;
    if (mode === 'hub') {
      hubView.decor = decor();
      syncPresents();
    }
  }

  if (mode === 'game' && game) {
    const running = !paused && !resultsUp && !stack.length;
    if (running) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 6) {
        game.step(STEP);
        acc -= STEP;
        steps++;
      }
      if (steps === 6) acc = 0;
      if (game instanceof TreehouseScene && game.isComplete()) {
        finishTreehouse();
        requestAnimationFrame(frame);
        return;
      }
      if (game instanceof WorkshopScene && game.isComplete()) {
        // Straight back out to the homestead: no results card, nothing scored.
        finishWorkshop(game);
        requestAnimationFrame(frame);
        return;
      }
      if (game.isComplete()) showResults(game.challenge, game.result());
    }
    game.frame(dt, running ? acc / STEP : 1, !running && !resultsUp);
    if (game instanceof PuttPartyScene) partyScreens(game);
  } else if (mode === 'hub') {
    hubFrame(dt);
  } else {
    hub.clock += dt;
    hubView.update(dt, 'title');
    hubView.render(1);
    if (!stack.length) hero.draw(hub.clock, reducedMotion, { light: sky.light, weather: sky.weather, season: hubView.season, holiday: seasonAt(clockNow()).christmas });
    if (!warmed) warmed = hubView.warm(hubView.cam.x, hubView.cam.y, 2) === 0;
  }
  edgeTint.update(dt, mode === 'title' && !stack.length ? $<HTMLCanvasElement>('hero') : canvas, mode === 'hub');
  requestAnimationFrame(frame);
}

// --- Keeping it: offline play and saved progress ----------------------------------------------
const launchedAt = performance.now();

/** The title screen's "New version ready" button. Never shown mid-game: it waits on the title. */
function offerUpdate(reg: ServiceWorkerRegistration): void {
  const b = $<HTMLButtonElement>('update-btn');
  if (!b.hidden) return;
  show(b, true);
  b.addEventListener('click', () => {
    sfx.click();
    b.disabled = true;
    b.textContent = 'Updating';
    // No worker waiting: it has already taken over, and only the page is behind.
    if (!reg.waiting) return location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    reg.waiting.postMessage('barn89:update');
  });
}

/**
 * Production builds keep themselves for offline play (src/sw.js). A new version downloads in the
 * background and waits; it is switched in here, at launch, while nothing has been played yet. One
 * that arrives later is offered on the title screen, or left for the next launch.
 */
async function keepOffline(): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  try {
    const updating = !!sw.controller;
    const reg = await sw.register('./sw.js');
    reg.addEventListener('updatefound', () => {
      const next = reg.installing;
      next?.addEventListener('statechange', () => {
        if (next.state === 'installed' && sw.controller) offerUpdate(reg);
      });
    });
    const look = () => void reg.update().catch(() => undefined);
    if (reg.waiting && updating) {
      sw.addEventListener(
        'controllerchange',
        () => {
          if (performance.now() - launchedAt < 8000 && mode === 'title' && (!stack.length || top() === 'gift')) location.reload();
          else offerUpdate(reg);
        },
        { once: true },
      );
      reg.waiting.postMessage('barn89:update');
    } else look();
    // Phones often bring the game back from the background rather than launching it again.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') look();
    });
  } catch {
    // No worker (private browsing, an old browser): the game still runs, it just needs a signal.
  }
}

/** Ask once, on the first launch, for the saved game to be kept rather than tidied away. */
function keepProgress(): void {
  if (!store.persistent || !store.addTo('seen', 'persist')) return;
  void navigator.storage?.persist?.().catch(() => false);
}

void keepOffline();
keepProgress();

applyNames();
applyLook();
refreshTitle();
syncSound();
syncScreens();
if (hubView.overview) {
  mode = 'hub';
  syncScreens();
  show($('hub-hud'), false);
} else if (!store.data.seen.includes('gift')) openGift(true);
requestAnimationFrame(frame);

// Test/debug hook for automated browser checks. Harmless for players.
(window as unknown as { __b89: unknown }).__b89 = {
  hub,
  hubView,
  store,
  applyLook,
  get mode() {
    return mode;
  },
  get game() {
    return game;
  },
  get stack() {
    return [...stack];
  },
  startChallenge,
  startWorkshop,
  startTreehouse,
  sky,
  toast,
  enterHub,
  pauseGame,
  resumeGame,
  allChallenges: ALL_CHALLENGES.map((c) => c.id),
  fpsMeter,
};

function capital(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}
