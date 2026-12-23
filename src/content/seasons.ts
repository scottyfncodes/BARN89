/**
 * The real calendar and clock, as they show up on the homestead. Nothing here is a reward:
 * it's just what the place looks like today. Times are the phone's local time.
 */

/** A small seasonal decoration set out around the place. */
export type SeasonTouch = 'pumpkins' | 'flag' | null;

/** Morning, afternoon, or evening (golden hour and night), for how people say hello. */
export type DayPart = 'morning' | 'afternoon' | 'evening';

export interface Season {
  /** December through Epiphany: lights on every roof, a little snow. */
  christmas: boolean;
  /** Christmas morning through Epiphany: the presents are out under Grandpa's porch tree. */
  presents: boolean;
  touch: SeasonTouch;
  /** Shown once per season, the first time the homestead is opened in it. */
  note: { key: string; title: string; text: string } | null;
}

/**
 * Rough local sunset by month for Buffalo Gap, Texas, in hours (daylight saving included),
 * January first. The game's day (see sky.ts) uses it to pick up where the real day is.
 */
const SUNSET = [18.1, 18.5, 19.8, 20.2, 20.5, 20.85, 20.85, 20.4, 19.85, 19.25, 17.75, 17.65];

/** The four seasons, the way they go in West Texas (a long summer, a short winter). */
export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

const SEASON_BY_MONTH: SeasonName[] = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'winter'];

export function seasonOf(d: Date): SeasonName {
  return SEASON_BY_MONTH[d.getMonth()];
}

export function sunsetHour(month: number): number {
  return SUNSET[((month % 12) + 12) % 12];
}

export function seasonAt(d: Date): Season {
  const m = d.getMonth();
  const day = d.getDate();
  const christmas = m === 11 || (m === 0 && day <= 6);
  const presents = (m === 11 && day >= 25) || (m === 0 && day <= 6);
  const touch: SeasonTouch = m === 9 ? 'pumpkins' : m === 6 ? 'flag' : null;
  let note: Season['note'] = null;
  if (christmas) {
    const y = m === 11 ? d.getFullYear() : d.getFullYear() - 1;
    note = { key: `season-christmas-${y}`, title: 'Christmas at Barn 89', text: "Lights on every roof and snow in the air. Grandpa's porch tree is waiting for its ornaments." };
  } else if (touch === 'pumpkins') {
    note = { key: `season-october-${d.getFullYear()}`, title: 'October at Barn 89', text: "Pumpkins on the farm stand, and a couple on Grandpa's porch steps." };
  } else if (touch === 'flag') {
    note = { key: `season-july-${d.getFullYear()}`, title: 'July at Barn 89', text: "Grandpa's flag is out on the porch for the Fourth." };
  }
  return { christmas, presents, touch, note };
}

let asked: { search: string; date: string | null } = { search: '', date: null };

/**
 * Now, or the moment given as `?date=2026-12-24T19:30` (for trying the seasons out without
 * waiting for them).
 */
export function clockNow(search = typeof location === 'undefined' ? '' : location.search): Date {
  // Asked every frame, and the address hardly ever changes.
  if (search !== asked.search) asked = { search, date: new URLSearchParams(search).get('date') };
  const q = asked.date;
  if (q) {
    const t = new Date(q);
    if (!isNaN(t.getTime())) return t;
  }
  return new Date();
}
