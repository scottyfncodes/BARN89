import type { FamilyId } from './cast';
import type { SeasonName } from './seasons';
import type { Phase, Weather } from './sky';
import { CLEARING, HOLLOW_OAK } from '../world/ranch';

/**
 * Natalie and Jay's own little adventures: things they decide to do together (or one of them
 * alone, when the other is the one exploring), out on the parts of the place they like. Nothing
 * here is a quest. They just go and do it, and sometimes something they made is left behind.
 * The words are all here, written to be edited.
 */

export type AdventureId =
  | 'rockTower'
  | 'fairyHouse'
  | 'fort'
  | 'dirtArt'
  | 'flowers'
  | 'collect'
  | 'puddles'
  | 'fireflies'
  | 'drawing'
  | 'leafPile'
  | 'snow';

type Kid = 'natalie' | 'jay';
interface Pt {
  x: number;
  y: number;
}

/** What the day is like, for deciding what they feel like doing. */
export interface AdvEnv {
  phase: Phase;
  weather: Weather;
  season: SeasonName;
}

export interface AdventureDef {
  id: AdventureId;
  /** Where whatever they're making goes (and the middle of the fun). */
  at: Pt;
  /** Where Natalie and Jay stand to work on it. */
  stand: Record<Kid, Pt>;
  /** Out and about: points they move between while playing (each kid takes their own turn round). */
  wander?: Pt[];
  /** Carried somewhere at the end (flowers for Grandpa). */
  deliver?: Pt;
  /** How their hands move while they're at it. */
  gesture: 'toss' | 'point' | 'look' | 'wave' | 'throw';
  len: [number, number];
  /** Something stays behind once it's done. */
  keep: boolean;
  /** Whether today suits it. */
  when: (e: AdvEnv) => boolean;
  /** How it starts: one of them has the idea. */
  ask: string;
  /** What one of them says when someone walks up, by who walked up (grown-ups share one). */
  hello: Record<Kid | 'grown', string>;
  /** Back and forth while they're at it, when they're both there. */
  chatter: [Kid, string][];
  /** Talking to themselves, when only one of them is out. */
  solo: Record<Kid, string[]>;
  /** The note when you join in. */
  join: string;
  /** Grandpa, coming over to have a look. */
  grandpa: string;
}

const day = (e: AdvEnv) => e.phase !== 'night';
const dry = (e: AdvEnv) => e.weather.rain < 0.2 && e.weather.storm < 0.1;
const fair = (e: AdvEnv) => day(e) && dry(e);

/** Where they stack rocks: the bank by the stepping stones. */
export const ROCK_TOWER = { x: 268, y: 2268 };
/** The little house at the roots of the hollow oak. */
export const FAIRY_HOUSE = { x: HOLLOW_OAK.x + 52, y: HOLLOW_OAK.y + 26 };
/** The stick fort, at the edge of the hidden clearing. */
export const STICK_FORT = { x: CLEARING.x + 14, y: CLEARING.y - 30 };
/** Pictures drawn with sticks in the packed dirt in front of Barn 89. */
export const DIRT_ART = { x: 1572, y: 2282 };
/** The jar of wildflowers on Grandpa's porch steps. */
export const FLOWER_JAR = { x: 1714, y: 684 };
/** Where a snowman goes up when it snows: the open yard by the chicken run. */
export const SNOWMAN = { x: 1130, y: 1200 };
/** The leaf pile under the big tree on the north lawn (autumn). */
export const LEAF_PILE = { x: 1262, y: 352 };

export const ADVENTURES: AdventureDef[] = [
  {
    id: 'rockTower',
    ask: "Let's build a rock tower!",
    at: ROCK_TOWER,
    stand: { natalie: { x: 262, y: 2300 }, jay: { x: 304, y: 2284 } },
    gesture: 'toss',
    len: [22, 30],
    keep: true,
    when: fair,
    hello: {
      natalie: 'Nat! Find a flat one. Flat ones go on the bottom.',
      jay: "Jay, it has to be taller than me. That's the rule.",
      grown: "We're building the tallest rock tower in Texas.",
    },
    chatter: [
      ['natalie', 'This one has a sparkle in it.'],
      ['jay', "Careful. Careful. Okay, it's holding."],
      ['natalie', 'It leans a little. That makes it fancy.'],
      ['jay', 'One more and it beats last time.'],
    ],
    solo: { natalie: ['One for me, one for Jay, one for the cats.'], jay: ["Don't fall. Don't fall."] },
    join: 'You find a good flat rock. It goes right on top, and the whole tower holds.',
    grandpa: "Now that's engineering!",
  },
  {
    id: 'fairyHouse',
    ask: "Let's make the fairies a house!",
    at: FAIRY_HOUSE,
    stand: { natalie: { x: FAIRY_HOUSE.x - 8, y: FAIRY_HOUSE.y + 30 }, jay: { x: FAIRY_HOUSE.x + 36, y: FAIRY_HOUSE.y + 16 } },
    gesture: 'toss',
    len: [24, 32],
    keep: true,
    when: fair,
    hello: {
      natalie: 'Nat, does a fairy need a garage? I made one anyway.',
      jay: 'Jay! It needs a door. Find me a bark door.',
      grown: 'Shh. It is a fairy house. They are very small and very shy.',
    },
    chatter: [
      ['natalie', 'Moss carpet. Only the best.'],
      ['jay', 'I made a fence out of twigs so the frogs stay out.'],
      ['natalie', 'The frogs are invited, Jay.'],
      ['jay', 'Fine. Frogs can come.'],
    ],
    solo: { natalie: ['An acorn cap is a bowl. For fairy soup.'], jay: ['A bridge. Every house needs a bridge.'] },
    join: 'You add a pebble path up to the little bark door.',
    grandpa: 'Well, look at that. Fancier than my house!',
  },
  {
    id: 'fort',
    ask: 'Fort time. Bring sticks!',
    at: STICK_FORT,
    stand: { natalie: { x: STICK_FORT.x - 40, y: STICK_FORT.y + 34 }, jay: { x: STICK_FORT.x + 42, y: STICK_FORT.y + 30 } },
    gesture: 'toss',
    len: [26, 34],
    keep: true,
    when: fair,
    hello: {
      natalie: 'Nat, you can be in the fort. You know the password.',
      jay: 'Jay, we need way more sticks. Big ones.',
      grown: 'It is a fort. Grown-ups can be the guards.',
    },
    chatter: [
      ['jay', 'Long sticks on the sides. Short ones for the roof.'],
      ['natalie', 'Can the cats live in it?'],
      ['jay', "If they pay rent. In mice. Kidding."],
      ['natalie', 'The password is Biscuit.'],
    ],
    solo: { natalie: ['This stick is a door. Knock knock.'], jay: ['Fort. Fort. Bigger fort.'] },
    join: 'You drag over the biggest stick yet. It becomes the roof beam.',
    grandpa: "That's a fine fort. Can I get a tour?",
  },
  {
    id: 'dirtArt',
    ask: "Let's draw everybody in the dirt!",
    at: DIRT_ART,
    stand: { natalie: { x: DIRT_ART.x - 46, y: DIRT_ART.y + 4 }, jay: { x: DIRT_ART.x + 46, y: DIRT_ART.y + 2 } },
    gesture: 'point',
    len: [20, 28],
    keep: true,
    when: (e) => fair(e) && e.weather.wet < 0.2,
    hello: {
      natalie: 'Nat, draw the donkeys. You do the best ears.',
      jay: 'Jay! Draw a truck next to my horse.',
      grown: "We're drawing the whole family. You're the tall one.",
    },
    chatter: [
      ['natalie', "That's Chewy. That's Yoda. That's a cloud."],
      ['jay', 'I drew hopscotch. Bet you cannot do it backwards.'],
      ['natalie', 'I can do it backwards with my eyes closed.'],
      ['jay', 'Prove it.'],
    ],
    solo: { natalie: ['A big sun. And a cat. And a cat in the sun.'], jay: ['Hopscotch to ten. Then a really long ten.'] },
    join: 'You draw yourself in, holding hands with everybody.',
    grandpa: 'Somebody call the museum!',
  },
  {
    id: 'flowers',
    ask: "Let's pick Grandpa some flowers!",
    at: { x: 1300, y: 2650 },
    stand: { natalie: { x: 1286, y: 2684 }, jay: { x: 1336, y: 2680 } },
    wander: [
      { x: 1240, y: 2650 },
      { x: 1360, y: 2600 },
      { x: 1420, y: 2720 },
      { x: 1290, y: 2770 },
      { x: 1200, y: 2700 },
    ],
    deliver: FLOWER_JAR,
    gesture: 'look',
    len: [18, 24],
    keep: true,
    when: (e) => fair(e) && (e.season === 'spring' || e.season === 'summer'),
    hello: {
      natalie: "Nat! Yellow ones and purple ones. They're for Grandpa.",
      jay: 'Jay, help. We need enough for a whole jar.',
      grown: "We're picking flowers for Grandpa. Don't tell.",
    },
    chatter: [
      ['natalie', 'These purple ones smell like honey.'],
      ['jay', 'There is a bee on that one. Pick a different one.'],
      ['natalie', 'Thank you, bee. I will take this one instead.'],
      ['jay', 'Grandpa is going to act so surprised.'],
    ],
    solo: { natalie: ['One purple, one yellow, one purple.'], jay: ['Grandpa likes the yellow ones. I think.'] },
    join: 'You find a perfect red one for the middle of the bunch.',
    grandpa: 'For me? Well, I never!',
  },
  {
    id: 'collect',
    ask: 'Nature hunt! Bring a pocket.',
    at: { x: 1130, y: 1360 },
    stand: { natalie: { x: 1110, y: 1380 }, jay: { x: 1160, y: 1350 } },
    wander: [
      { x: 1040, y: 1300 },
      { x: 1180, y: 1420 },
      { x: 1260, y: 1330 },
      { x: 1100, y: 1480 },
      { x: 980, y: 1400 },
    ],
    gesture: 'look',
    len: [20, 28],
    keep: true,
    when: day,
    hello: {
      natalie: "Nat, look what I found! It's going on the nature shelf.",
      jay: "Jay! I found a good one. Don't touch, it's fragile.",
      grown: "We're collecting nature. For the treehouse.",
    },
    chatter: [
      ['jay', 'Look at this one.'],
      ['natalie', 'Ooh. Keeper.'],
      ['natalie', 'Is this a rock or a potato?'],
      ['jay', "Rock. Probably. Don't eat it."],
    ],
    solo: { natalie: ['Treasure. Treasure. Not treasure.'], jay: ['This is going straight to HQ.'] },
    join: 'You spot one they walked right past. It goes in the pocket for the treehouse.',
    grandpa: "What've you got there? Let's see!",
  },
  {
    id: 'puddles',
    ask: 'Puddles! Last one in is a rotten egg!',
    at: { x: 930, y: 1950 },
    stand: { natalie: { x: 904, y: 1962 }, jay: { x: 956, y: 1940 } },
    gesture: 'wave',
    len: [14, 20],
    keep: false,
    when: (e) => day(e) && e.weather.wet > 0.35 && e.weather.rain < 0.5 && e.weather.storm < 0.1 && e.season !== 'winter',
    hello: {
      natalie: 'Nat! Biggest splash wins!',
      jay: 'Jay, watch this one. Cannonball!',
      grown: 'We are testing the puddles. For science.',
    },
    chatter: [
      ['jay', 'Three, two, one, SPLASH!'],
      ['natalie', 'My boots are full of puddle.'],
      ['jay', 'Best day ever.'],
    ],
    solo: { natalie: ['Splash for Biscuit. Splash for Ziggy.'], jay: ['That was a ten. That was a ten out of ten.'] },
    join: 'You land the biggest splash of the day. Everybody is soaked.',
    grandpa: "Ha! You'll be needing a hose-down!",
  },
  {
    id: 'fireflies',
    ask: 'Fireflies are out! Get the jar!',
    at: { x: 1120, y: 1180 },
    stand: { natalie: { x: 1094, y: 1196 }, jay: { x: 1150, y: 1170 } },
    wander: [
      { x: 1040, y: 1150 },
      { x: 1190, y: 1230 },
      { x: 1230, y: 1130 },
      { x: 1080, y: 1260 },
    ],
    gesture: 'throw',
    len: [20, 26],
    keep: false,
    when: (e) => (e.phase === 'golden' || e.phase === 'night') && dry(e) && (e.season === 'spring' || e.season === 'summer'),
    hello: {
      natalie: "Nat, I got one! Look, it's blinking.",
      jay: 'Jay, hold the jar. Hold it still.',
      grown: "We're catching fireflies. We let them go after.",
    },
    chatter: [
      ['natalie', 'There! No, there!'],
      ['jay', 'Seven. Eight. That one counts as nine.'],
      ['natalie', 'Okay. Everybody go home now. Bye, bugs.'],
    ],
    solo: { natalie: ['Blink. Blink. Got you.'], jay: ['A jar full of stars. Kind of.'] },
    join: 'You cup one in your hands, and it lights up between your fingers.',
    grandpa: 'Lightning bugs! I used to do that.',
  },
  {
    id: 'drawing',
    ask: "Let's draw pictures at the big table.",
    at: { x: 1670, y: 2890 },
    stand: { natalie: { x: 1640, y: 2826 }, jay: { x: 1702, y: 2826 } },
    gesture: 'point',
    len: [22, 30],
    keep: true,
    when: (e) => e.phase !== 'night' && e.weather.storm < 0.2,
    hello: {
      natalie: "Nat, I'm drawing Grandpa. Is his beard this big?",
      jay: "Jay, how do you draw a donkey's nose?",
      grown: "It's a surprise. No peeking.",
    },
    chatter: [
      ['natalie', 'I need the pink crayon.'],
      ['jay', 'It is all pink crayon. You used all the pink.'],
      ['natalie', "That's because everything is better pink."],
      ['jay', 'Mine is going on the treehouse wall.'],
    ],
    solo: { natalie: ['Grandpa, with a very big smile.'], jay: ['Me, on the mower. Going really fast.'] },
    join: 'You draw the bluebird in the corner. They both say it is the best part.',
    grandpa: "That one's going on the fridge!",
  },
  {
    id: 'leafPile',
    ask: "Let's make the biggest leaf pile ever!",
    at: LEAF_PILE,
    stand: { natalie: { x: LEAF_PILE.x - 38, y: LEAF_PILE.y + 16 }, jay: { x: LEAF_PILE.x + 40, y: LEAF_PILE.y + 12 } },
    gesture: 'throw',
    len: [18, 26],
    keep: true,
    when: (e) => fair(e) && e.season === 'autumn',
    hello: {
      natalie: 'Nat! Run and jump! It is soft, I promise.',
      jay: 'Jay, make it bigger. Then I jump.',
      grown: 'Want a turn? Run really fast.',
    },
    chatter: [
      ['jay', 'Ready? Leaf cannonball!'],
      ['natalie', 'There is a leaf in my boot.'],
      ['jay', 'There are leaves in your everything.'],
    ],
    solo: { natalie: ['One more armful. Then jump.'], jay: ['Bigger. Bigger. Okay, jump.'] },
    join: 'You take a running start and land right in the middle. Leaves everywhere.',
    grandpa: "I just raked that! Ha, I'm kidding. Jump!",
  },
  {
    id: 'snow',
    ask: "It's snowing! Snowman, come on!",
    at: SNOWMAN,
    stand: { natalie: { x: 1100, y: 1214 }, jay: { x: 1160, y: 1190 } },
    gesture: 'toss',
    len: [16, 22],
    keep: true,
    when: (e) => e.weather.snow > 0.3,
    hello: {
      natalie: "Nat, catch one on your tongue! It's snowing in Texas!",
      jay: 'Jay! Real snow! Quick, before it melts.',
      grown: 'It is snowing! Is school canceled?',
    },
    chatter: [
      ['natalie', 'I got one! It tasted like cold.'],
      ['jay', 'Snowball. Okay, snow pebble.'],
      ['natalie', "Let's make a snowman! A small one."],
      ['jay', 'He needs a nose. Grandpa has carrots.'],
    ],
    solo: { natalie: ['Snow on my hat. Snow on my boots.'], jay: ['Texas snow. Gotta enjoy it fast.'] },
    join: 'You catch a snowflake on your tongue. Then three more.',
    grandpa: "Don't see that every year!",
  },
];

/** Up close to something they made: what you can do, and what you find. */
export const KEEPSAKES: Partial<Record<AdventureId, { name: string; label: string; lines: string[] }>> = {
  rockTower: { name: "The rock tower", label: 'Add a rock', lines: ['You find a flat one and set it on top. It holds.', 'One more rock. It wobbles, thinks about it, and holds.'] },
  fairyHouse: {
    name: "The fairy house",
    label: 'Peek inside',
    lines: ['A moss bed, an acorn-cap bowl, and a note on bark: FAIRYS WELCUM.', 'A tiny table made of a bottle cap. Someone set it for two.'],
  },
  fort: {
    name: "The stick fort",
    label: 'Crawl in',
    lines: ['Cool and shady in there. A sign scratched on a board says N + J ONLY (AND CATS).', 'Somebody left a flashlight and a very important rock.'],
  },
  dirtArt: {
    name: "Drawn in the dirt",
    label: 'Look closer',
    lines: ["The whole family is in it, holding hands. Grandpa's beard takes up half the picture.", 'Hopscotch to ten, a sun with sunglasses, and three cats. Maybe four.'],
  },
  flowers: { name: "Grandpa's flowers", label: 'Smell the flowers', lines: ['Wildflowers in a mason jar. They smell like a sunny afternoon.'] },
  snow: { name: 'The snowman', label: 'Say hi', lines: ['He is about knee high, with a carrot nose. He is doing his best.', 'You fix his arm. He looks happier already.'] },
  leafPile: { name: "The leaf pile", label: 'Jump in the leaves', lines: ['CRUNCH. Leaves go everywhere. Worth it.', 'You land flat on your back and stay there a minute, looking up.'] },
};

export function adventure(id: string): AdventureDef | undefined {
  return ADVENTURES.find((a) => a.id === id);
}

/** What turns up when they go collecting, by season. Each goes on the treehouse nature shelf. */
export const FINDS: Record<SeasonName, { id: string; name: string }[]> = {
  spring: [
    { id: 'robinShell', name: 'a blue robin eggshell, empty and perfect' },
    { id: 'snailShell', name: 'a little snail shell' },
    { id: 'clover', name: 'a four-leaf clover (probably four)' },
  ],
  summer: [
    { id: 'cicadaShell', name: 'a cicada shell, still holding on to a twig' },
    { id: 'snailShell', name: 'a little snail shell' },
    { id: 'quartz', name: 'a lump of white quartz' },
  ],
  autumn: [
    { id: 'redLeaf', name: 'the reddest leaf on the whole place' },
    { id: 'pecan', name: 'a pecan, still in its husk' },
    { id: 'acorn', name: 'an acorn with its cap on' },
  ],
  winter: [
    { id: 'pinecone', name: 'a pinecone, perfectly round' },
    { id: 'quartz', name: 'a lump of white quartz' },
    { id: 'birdNest', name: 'an old empty bird nest, fallen out of a tree' },
  ],
};

/** Every find there is (the shelf holds one of each). */
export const ALL_FINDS = [...new Map(Object.values(FINDS).flat().map((f) => [f.id, f])).values()];

/** How tall the rock tower gets: a few stones to start, one more each time, up to seven. */
export function towerStones(times: number): number {
  return times <= 0 ? 0 : Math.min(7, 2 + times);
}

/** Who is out to play: the kids who aren't the one exploring. */
export function playmates(explorer: FamilyId): Kid[] {
  return (['natalie', 'jay'] as Kid[]).filter((k) => k !== explorer);
}

/** What you see if you're close by when they finish ({n}: rock tower height). */
export const DONE_LINES: Partial<Record<AdventureId, string>> = {
  rockTower: 'The rock tower is {n} stones tall now.',
  fairyHouse: 'The fairy house has a new room.',
  fort: 'The fort is finished. For now.',
  dirtArt: 'The whole family, drawn in the dirt. Cats included.',
  flowers: "A jar of wildflowers, left on Grandpa's porch steps.",
  fireflies: 'They open the jar, and the fireflies drift off one by one.',
  drawing: 'Another drawing for the treehouse wall.',
  leafPile: 'The leaf pile is officially huge.',
  snow: 'A snowman, knee high. He will not last, and that is fine.',
};

/** Grandpa, finding the flowers on his steps. */
export const GRANDPA_FLOWERS = 'Well, would you look at that!';
