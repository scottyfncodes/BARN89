/** Data for the two homestead missions and the hidden ornaments. Positions are world units. */

export interface RoundsTask {
  id: string;
  label: string;
  /** Compact label for the mission card. */
  short: string;
  /** Verb for the action button. */
  verb: string;
  x: number;
  y: number;
  /** Task that must be done first. */
  needs?: string;
  done: string;
}

export const ROUNDS_TASKS: RoundsTask[] = [
  { id: 'eggs', label: 'Collect the eggs', short: 'Eggs', verb: 'Collect eggs', x: 1342, y: 1186, done: 'Seven eggs. One suspiciously warm.' },
  { id: 'flowers', label: "Water Grandpa's flowers", short: "Grandpa's flowers", verb: 'Water flowers', x: 1420, y: 648, done: "Grandpa's zinnias say thank you." },
  { id: 'dogs', label: 'Fill the dog bowls', short: 'Dog bowls', verb: 'Fill bowls', x: 615, y: 1040, done: 'Axle and Annie approve. Annie would like seconds.' },
  { id: 'donkeys', label: 'Feed the donkeys', short: 'Donkeys', verb: 'Feed donkeys', x: 1305, y: 1722, done: 'Chewy and Yoda hee-haw their thanks.' },
  { id: 'cats', label: 'Feed the barn cats', short: 'Barn cats', verb: 'Feed cats', x: 1670, y: 2790, done: 'Eight bowls. Eight cats. Somehow nine opinions.' },
  { id: 'kitchen', label: 'Eggs to the kitchen', short: 'Eggs to kitchen', verb: 'Drop off eggs', x: 897, y: 932, needs: 'eggs', done: 'Breakfast is saved.' },
];

/** Stars for a time against [three, two], to the tenth of a second shown on the clock. */
export function timeStars(seconds: number, [three, two]: [number, number]): 1 | 2 | 3 {
  const t = Math.floor(seconds * 10 + 1e-6) / 10;
  return t <= three ? 3 : t <= two ? 2 : 1;
}

/** Seconds for 3 and 2 stars, on foot. Three takes one of the shorter ways round, not only quick feet. */
export const ROUNDS_STAR_TIMES: [number, number] = [30, 46];

export interface HuntItem {
  id: string;
  name: string;
  clue: string;
  found: string;
  x: number;
  y: number;
}

export const HUNT_ITEMS: HuntItem[] = [
  {
    id: 'keys',
    name: 'Truck keys',
    clue: 'Last I had my truck keys, I was getting the mail out by the road.',
    found: 'His truck keys, dropped in the grass by the mailbox.',
    x: 1932,
    y: 248,
  },
  {
    id: 'watch',
    name: 'Pocket watch',
    clue: 'I sat a spell watching the donkeys. Must have slipped out of my pocket.',
    found: 'The pocket watch, still ticking, right by the round pen.',
    x: 1050,
    y: 1700,
  },
  {
    id: 'harmonica',
    name: 'Harmonica',
    clue: 'Played the chickens a tune this morning. They did not request an encore.',
    found: 'His harmonica, near the chicken run. The chickens look relieved.',
    x: 1206,
    y: 1166,
  },
  {
    id: 'lure',
    name: 'Lucky fishing lure',
    clue: 'Took my lucky lure down where the red dirt runs, by the little shed.',
    found: 'The lucky lure, hooked on a weed by the creek shed.',
    x: 572,
    y: 2128,
  },
  {
    id: 'key',
    name: 'Lockbox key',
    clue: 'Your dad borrowed my good gloves for the woodpile. The key was in the left one.',
    found: 'The left glove at the woodpile, and the little brass key inside it.',
    x: 392,
    y: 1398,
  },
];

export const LOCKBOX_CODE = [8, 9];

export interface OrnamentDef {
  id: string;
  x: number;
  y: number;
  color: string;
}

export const ORNAMENTS: OrnamentDef[] = [
  { id: 'orn-mailbox', x: 1930, y: 320, color: '#d9434f' },
  { id: 'orn-barn', x: 1872, y: 2560, color: '#3d7fd6' },
  { id: 'orn-arena', x: 1975, y: 2000, color: '#f2c53d' },
  { id: 'orn-paddock', x: 130, y: 130, color: '#3fae5a' },
  { id: 'orn-lights', x: 1610, y: 2985, color: '#f28aa0' },
  { id: 'orn-woods', x: 330, y: 1700, color: '#7b54c9' },
  { id: 'orn-trampoline', x: 742, y: 1062, color: '#f08a24' },
  { id: 'orn-creek', x: 760, y: 2300, color: '#e8e8e8' },
];

/* --- Races on the Loop ------------------------------------------------------------------------ */

/** The start and finish line, out front of the main house by the treehouse. */
export const RACE_START = { x: 1000, y: 1110 };
/**
 * The Loop: one lap round the middle of the place on the paths that are already there. Down the
 * footpath past the round pen, along the arena fence to the barns, back up the access road
 * through the trees, past the woodpile and the trampoline, and over the line. Every corner is a
 * checkpoint gate.
 */
export const RACE_TRACK: { x: number; y: number }[] = [
  { x: 1060, y: 1330 },
  { x: 1200, y: 1500 },
  { x: 1330, y: 1650 },
  { x: 1360, y: 1900 },
  { x: 1380, y: 2150 },
  { x: 1200, y: 2180 },
  { x: 1020, y: 2030 },
  { x: 840, y: 1870 },
  { x: 640, y: 1690 },
  { x: 460, y: 1530 },
  { x: 330, y: 1380 },
  { x: 290, y: 1200 },
  { x: 330, y: 1050 },
  { x: 470, y: 1060 },
  { x: 640, y: 1065 },
  { x: 820, y: 1075 },
  RACE_START,
];
/** Kept as the name the rest of the game knows the checkpoints by. */
export const RACE_GATES = RACE_TRACK;
export const RACE_LAPS = 2;
/** Every gate of the race in order (all laps). */
export const RACE_COURSE = Array.from({ length: RACE_LAPS }, () => RACE_TRACK).flat();
/** How close counts as through a gate. */
export const RACE_GATE_R = 60;
/** Dirt kickers on the Loop: ride over one with some speed and you're airborne for a moment. */
export const RAMPS: { x: number; y: number; dir: number }[] = [
  { x: 1346, y: 1780, dir: Math.atan2(250, 30) },
  { x: 740, y: 1780, dir: Math.atan2(-180, -200) },
  { x: 312, y: 1290, dir: Math.atan2(-180, -40) },
];

/** Rain puddles on the Loop and the access road: ride (or walk) through for a splash. */
export const PUDDLES: { x: number; y: number; rx: number; ry: number }[] = [
  { x: 300, y: 1112, rx: 30, ry: 12 },
  { x: 930, y: 1950, rx: 34, ry: 13 },
  { x: 1372, y: 2040, rx: 26, ry: 11 },
  { x: 1120, y: 1420, rx: 22, ry: 9 },
];

/* --- Mom's Barrel Pattern (the riding arena) --------------------------------------------- */

/** Just inside the arena's west gate: start and finish. */
export const BARREL_START = { x: 1462, y: 1688 };
/**
 * The arena's three barrels (the same barrels as on the map), in the order you run them: the
 * near one, the far corner, then up the fence line to the north one, so every leg (and the run
 * home) has a clear line past the others.
 */
export const BARRELS: { x: number; y: number }[] = [
  { x: 1730, y: 1800 },
  { x: 1900, y: 1940 },
  { x: 1760, y: 1540 },
];
/** You've gone round a barrel once you've swept this far round it, staying within BARREL_LOOP_R. */
export const BARREL_SWEEP = Math.PI * 1.75;
export const BARREL_LOOP_R = 150;
/** Brush a barrel and it rocks: five seconds on the clock (barrel 15 + explorer 24, and a hair). */
export const BARREL_KNOCK_R = 42;
export const BARREL_PENALTY = 5;
/** Seconds (penalties included) for 3 and 2 stars. */
export const BARREL_STAR_TIMES: [number, number] = [11, 15];

/* --- Hide and Seek (all over the homestead) ------------------------------------------------ */

/** Home base: beside the treehouse, on the chicken-run side. */
export const HOME_BASE = { x: 1262, y: 984 };
export const SEEK_ROUNDS = 3;
/** How close you have to get to find them. */
export const SEEK_FIND_R = 58;
/** Seconds added to the total for each time you ask Axle to sniff them out. */
export const SNIFF_COST = 20;
/** Total seconds (sniffs included) for 3 and 2 stars. */
export const SEEK_STAR_TIMES: [number, number] = [45, 90];

export interface HideSpot {
  id: string;
  /** "Found Jay {where}!" */
  where: string;
  x: number;
  y: number;
}

/** Hiding places spread right across the property, from the paddocks to the creek woods. */
export const HIDE_SPOTS: HideSpot[] = [
  { id: 'creekShed', where: 'behind the creek shed', x: 486, y: 2168 },
  { id: 'hay', where: 'between the round bales', x: 1896, y: 2408 },
  { id: 'arenaBarrel', where: 'crouched behind a barrel in the arena', x: 1932, y: 1968 },
  { id: 'truck', where: "behind Grandpa's truck", x: 1878, y: 366 },
  { id: 'farmStand', where: 'under the farm stand', x: 598, y: 172 },
  { id: 'whiteShed', where: 'round the back of the white shed', x: 376, y: 1208 },
  { id: 'paddock', where: 'out in the north-west paddock', x: 150, y: 300 },
  { id: 'bigTree', where: 'behind the big tree on the front lawn', x: 1150, y: 236 },
  { id: 'eastShed', where: 'behind the red shed by the arena', x: 1606, y: 1392 },
  { id: 'corral', where: 'in the kitten corral', x: 1320, y: 2566 },
  { id: 'lights', where: 'under the string lights', x: 1700, y: 2978 },
  { id: 'creekWoods', where: 'deep in the creek woods', x: 312, y: 2440 },
  { id: 'scarecrow', where: 'pretending to be the scarecrow', x: 904, y: 1224 },
  { id: 'doghouse', where: 'squeezed in behind the doghouse', x: 536, y: 1046 },
];

/* --- Hat Day and the little things -------------------------------------------------------- */

/** On the front lawn under the big tree, where the family gathers for Hat Day. */
export const HAT_LAWN = { x: 1210, y: 452 };

/** Where Grandpa keeps his little porch tree; found ornaments get hung on it. */
export const PORCH_TREE = { x: 1562, y: 716 };
/** How close you have to be to open your present under it. */
export const PRESENT_R = 84;

/** A fire ant mound by the footpath. Stand on it and find out. */
export const FIRE_ANTS = { x: 1150, y: 1384, r: 20 };
