import { PIECES, type Restored } from '../content/blueStar';
import type { FamilyId, HatKind } from '../content/cast';
import { cleanNames } from '../content/names';
import type { BarnPlan } from '../content/sunday';

/**
 * Local-only progress. Nothing leaves the device and nothing syncs between family members'
 * phones; each browser keeps its own save. If storage is unavailable (private browsing,
 * blocked site data) the game still runs and simply forgets on reload.
 */
export interface Cosmetics {
  /** Explorer's hat; 'default' keeps the character's own. */
  hat: HatKind | 'default';
  mower: 'red' | 'green' | 'gold';
  ride: boolean;
  evening: boolean;
  holiday: boolean;
  /** Natalie on her e-scooter (when she's exploring). */
  scooter: boolean;
  /** Jay in his mini monster truck, Megan on her riding mower, Jason on his dirt bike (when they're exploring). */
  truck: boolean;
  rider: boolean;
  dirtbike: boolean;
  /** Grandpa in his golf cart (when he's exploring). */
  golfcart: boolean;
  /** Which of the kids have their bicycle out (when they're exploring). */
  bikes: string[];
  /** Everyone wears their Hat Day hat around the homestead. */
  silly: boolean;
  /** Whoever has opened their Christmas present wears the bandana that was in it. */
  bandanas: boolean;
}

export interface SaveData {
  v: 1;
  explorer: FamilyId;
  sound: boolean;
  /** The background tune, on its own switch so the rest can stay on without it. */
  music: boolean;
  /** Best stars per challenge id. */
  stars: Record<string, number>;
  /** Best score per challenge id. */
  best: Record<string, number>;
  ornaments: string[];
  discoveries: string[];
  pets: string[];
  fetches: number;
  carrots: number;
  hunt: { found: string[]; done: boolean };
  /** What the family decided Barn 89 becomes next (Sunday at the Barn). Null until chosen. */
  barnPlan: BarnPlan | null;
  /** Times the family sat down for Sunday breakfast. Just remembered, never rewarded. */
  sundays: number;
  cosmetics: Cosmetics;
  /** One-time hints already shown. */
  seen: string[];
  /** Names the family picked for the barn cats and Grandpa's chihuahuas, by animal id. */
  names: Record<string, string>;
  /** Species in the Big Country Field Guide (see content/wildlife.ts). */
  wildlife: string[];
  /** The family has had its Hat Day. */
  hatDay: boolean;
  /** Eggs Mom has gathered from the hens. Just counted. */
  eggs: number;
  /** Furniture restored in the Blue Star workshop, by piece id. Never rewarded, just kept. */
  restored: Record<string, Restored>;
  /** Family scrapbook: the day each page was pasted in ("2026-11-09"), by page id. */
  scrapbook: Record<string, string>;
  /** Pass-the-phone Putt-Putt rounds won outright on this device, by family member. */
  familyWins: Record<string, number>;
  /** Who has opened their Christmas present from under Grandpa's porch tree. */
  presents: string[];
  /** Creek treasures found (see content/treasures.ts): they sit on the treehouse shelf. */
  treasures: string[];
  /** How the kids have done up the treehouse (indexes into content/treehouse.ts), and its secrets found. */
  treehouse: TreehouseLook;
  /** What Natalie and Jay have made and found on their own adventures. */
  keepsakes: Keepsakes;
}

export interface Keepsakes {
  /** How many times they've done each adventure (by id in content/adventures.ts). */
  made: Record<string, number>;
  /** Their stick drawings in the dirt by Barn 89 are still there (rain washes them away). */
  art: boolean;
  /** Nature finds on the treehouse shelf (ids in FINDS). */
  finds: string[];
}

export interface TreehouseLook {
  pennant: number;
  rug: number;
  sign: number;
  lantern: boolean;
  secrets: string[];
}

const KEY = 'barn89.save.v1';
const FAMILY_IDS = ['megan', 'jason', 'jay', 'natalie', 'grandpa'];

export function freshSave(): SaveData {
  return {
    v: 1,
    explorer: 'natalie',
    sound: true,
    music: true,
    stars: {},
    best: {},
    ornaments: [],
    discoveries: [],
    pets: [],
    fetches: 0,
    carrots: 0,
    hunt: { found: [], done: false },
    barnPlan: null,
    sundays: 0,
    cosmetics: { hat: 'default', mower: 'red', ride: false, evening: false, holiday: false, scooter: false, truck: false, rider: false, dirtbike: false, golfcart: false, bikes: [], silly: false, bandanas: true },
    seen: [],
    names: {},
    wildlife: [],
    hatDay: false,
    eggs: 0,
    restored: {},
    scrapbook: {},
    familyWins: {},
    presents: [],
    treasures: [],
    treehouse: { pennant: 0, rug: 0, sign: 0, lantern: true, secrets: [] },
    keepsakes: { made: {}, art: false, finds: [] },
  };
}

export interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): Storage | null {
  try {
    const s = window.localStorage;
    const probe = '__barn89_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/** Merge a parsed save over defaults so older or partial saves keep working. */
export function normalize(raw: unknown): SaveData {
  const base = freshSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;
  const arr = (a: unknown) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []);
  const rec = (o: unknown) => {
    const out: Record<string, number> = {};
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && isFinite(v)) out[k] = v;
    return out;
  };
  return {
    v: 1,
    explorer: typeof r.explorer === 'string' && FAMILY_IDS.includes(r.explorer) ? r.explorer : base.explorer,
    sound: typeof r.sound === 'boolean' ? r.sound : true,
    music: typeof r.music === 'boolean' ? r.music : true,
    stars: rec(r.stars),
    best: rec(r.best),
    ornaments: arr(r.ornaments),
    discoveries: arr(r.discoveries),
    pets: arr(r.pets),
    fetches: typeof r.fetches === 'number' ? r.fetches : 0,
    carrots: typeof r.carrots === 'number' ? r.carrots : 0,
    // Grandpa's hunt used to send you after reading glasses; it's his truck keys now.
    hunt: { found: arr(r.hunt?.found).map((id) => (id === 'glasses' ? 'keys' : id)), done: !!r.hunt?.done },
    barnPlan: r.barnPlan === 'supper' || r.barnPlan === 'neighbors' || r.barnPlan === 'dance' ? r.barnPlan : null,
    sundays: typeof r.sundays === 'number' ? r.sundays : 0,
    cosmetics: { ...base.cosmetics, ...(r.cosmetics && typeof r.cosmetics === 'object' ? r.cosmetics : {}), bikes: [...new Set(arr(r.cosmetics?.bikes))].filter((id) => FAMILY_IDS.includes(id)) },
    seen: arr(r.seen),
    names: cleanNames(r.names),
    wildlife: arr(r.wildlife),
    hatDay: r.hatDay === true,
    eggs: typeof r.eggs === 'number' && isFinite(r.eggs) ? Math.max(0, Math.floor(r.eggs)) : 0,
    restored: cleanRestored(r.restored),
    scrapbook: cleanDays(r.scrapbook),
    familyWins: Object.fromEntries(Object.entries(rec(r.familyWins)).filter(([id, n]) => FAMILY_IDS.includes(id) && n > 0)),
    presents: [...new Set(arr(r.presents))].filter((id) => FAMILY_IDS.includes(id)),
    treasures: [...new Set(arr(r.treasures))],
    treehouse: cleanTreehouse(r.treehouse),
    keepsakes: cleanKeepsakes(r.keepsakes),
  };
}

function cleanKeepsakes(o: unknown): Keepsakes {
  const k = (o && typeof o === 'object' ? o : {}) as Partial<Keepsakes>;
  const made: Record<string, number> = {};
  if (k.made && typeof k.made === 'object')
    for (const [id, n] of Object.entries(k.made)) if (typeof n === 'number' && Number.isInteger(n) && n > 0) made[id] = Math.min(n, 999);
  return { made, art: k.art === true, finds: [...new Set(Array.isArray(k.finds) ? k.finds.filter((x) => typeof x === 'string') : [])] };
}

/** Indexes are kept small and whole (the lists in content/treehouse.ts wrap them). */
function cleanTreehouse(o: unknown): TreehouseLook {
  const t = (o && typeof o === 'object' ? o : {}) as Partial<TreehouseLook>;
  const idx = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 64 ? n : 0);
  return {
    pennant: idx(t.pennant),
    rug: idx(t.rug),
    sign: idx(t.sign),
    lantern: t.lantern !== false,
    secrets: [...new Set(Array.isArray(t.secrets) ? t.secrets.filter((x) => typeof x === 'string') : [])],
  };
}

/** Keep only well-formed dates ("2026-11-09") keyed by page id. */
function cleanDays(o: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!o || typeof o !== 'object') return out;
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) out[k] = v;
  return out;
}

/** Keep only restored pieces that still exist, with a colour for every part. */
function cleanRestored(o: unknown): Record<string, Restored> {
  const out: Record<string, Restored> = {};
  if (!o || typeof o !== 'object') return out;
  const hex = (c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  for (const [id, v] of Object.entries(o as Record<string, unknown>)) {
    const def = PIECES.find((p) => p.id === id);
    const r = v as Partial<Restored> | null;
    if (!def || !r || !Array.isArray(r.parts) || r.parts.length !== def.parts.length || !r.parts.every(hex)) continue;
    const st = r.star;
    const star: [number, number] | null =
      Array.isArray(st) && st.length === 2 && st.every((n) => typeof n === 'number' && n >= 0 && n <= 1) ? [st[0], st[1]] : null;
    out[id] = { parts: [...r.parts], star };
  }
  return out;
}

export class SaveStore {
  data: SaveData;
  readonly persistent: boolean;
  private storage: Storage | null;

  constructor(storage: Storage | null = defaultStorage()) {
    this.storage = storage;
    this.persistent = !!storage;
    let parsed: unknown = null;
    try {
      const txt = storage?.getItem(KEY);
      parsed = txt ? JSON.parse(txt) : null;
    } catch {
      parsed = null;
    }
    this.data = normalize(parsed);
  }

  save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* quota or blocked: keep playing */
    }
  }

  reset(): void {
    this.data = freshSave();
    this.save();
  }

  /** Records a result; returns true if it beat the previous best stars or score. */
  record(challenge: string, stars: number, score: number): { newStars: boolean; newBest: boolean } {
    const prevS = this.data.stars[challenge] ?? 0;
    const prevB = this.data.best[challenge] ?? 0;
    const newStars = stars > prevS;
    const newBest = score > prevB;
    if (newStars) this.data.stars[challenge] = stars;
    if (newBest) this.data.best[challenge] = score;
    this.save();
    return { newStars, newBest };
  }

  addTo(list: 'ornaments' | 'discoveries' | 'pets' | 'seen' | 'wildlife' | 'presents' | 'treasures', id: string): boolean {
    const l = this.data[list];
    if (l.includes(id)) return false;
    l.push(id);
    this.save();
    return true;
  }
}
