import type { SaveData } from '../core/save';
import { FAMILY, type FamilyId, type HatKind } from './cast';
import { BIKES, RIDE_IDS, RIDES, rideForRace, rideOf, type RideId, type WheelsId } from './rides';
import { SPECIES_COUNT } from './wildlife';

export type GameId = 'kitten' | 'mower' | 'woodpile' | 'rounds' | 'hunt' | 'race' | 'putt' | 'puzzle' | 'barrels' | 'seek' | 'hoops' | 'volley' | 'batting' | 'passing' | 'fishing';

export interface Challenge {
  id: string;
  game: GameId;
  name: string;
  blurb: string;
  /** Who takes the other part in this round, when it isn't the activity's `who`. */
  lead?: FamilyId;
}

export interface Activity {
  id: GameId;
  title: string;
  who: FamilyId;
  /** Someone who runs it with them. */
  also?: FamilyId;
  /** Who sits in when the one person who runs it is the one playing. */
  standIn?: FamilyId;
  /** What the character says when you walk up. */
  line: string;
  /** Where they stand on the homestead. */
  station: { x: number; y: number };
  /** Starts at a fixed spot rather than wherever the person has wandered to. */
  fixed?: boolean;
  challenges: Challenge[];
}

export const ACTIVITIES: Activity[] = [
  {
    id: 'kitten',
    title: 'Kitten Cowgirl',
    who: 'natalie',
    line: 'The barn cats got out again. Help me round them up?',
    station: { x: 1240, y: 2335 },
    challenges: [
      { id: 'kitten-1', game: 'kitten', name: 'Ranch Roundup', blurb: 'Get six barn cats into the corral.' },
      { id: 'kitten-2', game: 'kitten', name: 'Every Last Cat', blurb: 'All eight cats, fewer treats, no excuses.' },
    ],
  },
  {
    id: 'mower',
    title: 'Yard Boss',
    who: 'jay',
    line: 'Bet you cannot mow the front lawn faster than me.',
    station: { x: 1250, y: 668 },
    challenges: [
      { id: 'mower-1', game: 'mower', name: 'The Front Lawn', blurb: 'Mow the big lawn inside the loop. Watch the flower beds.' },
      { id: 'mower-2', game: 'mower', name: 'The Side Yard', blurb: 'Trees, toys, flower beds, and the dogs are out.' },
      { id: 'mower-3', game: 'mower', name: 'Barn 89 Lawn', blurb: 'The old wedding lawn. Mow it fast and mow it straight.' },
    ],
  },
  {
    id: 'woodpile',
    title: 'Woodpile',
    who: 'jason',
    line: 'Cold front coming. Help me split and stack?',
    station: { x: 548, y: 1372 },
    challenges: [
      { id: 'woodpile-1', game: 'woodpile', name: 'Morning Pile', blurb: 'Straight-grained logs. Learn the swing.' },
      { id: 'woodpile-2', game: 'woodpile', name: 'Knotty Oak', blurb: 'Knots, big rounds, and a few rotten ones to toss.' },
      { id: 'woodpile-3', game: 'woodpile', name: 'Before the Freeze', blurb: 'Fast, tough and tall. Stack it tight.' },
    ],
  },
  {
    id: 'rounds',
    title: "Mom's Morning Rounds",
    who: 'megan',
    line: 'Morning rounds! Eggs, donkeys, dogs, cats, flowers. Want to help?',
    // Beside the chicken run, south-east of the treehouse.
    station: { x: 1420, y: 1195 },
    challenges: [{ id: 'rounds-1', game: 'rounds', name: 'Morning Rounds', blurb: 'Six chores, any order. Plan your way round.' }],
  },
  {
    id: 'hunt',
    title: "Grandpa's Treasure Hunt",
    who: 'grandpa',
    line: 'Lost my things again! Good excuse for a walk. Help me look?',
    station: { x: 1625, y: 728 },
    challenges: [{ id: 'hunt-1', game: 'hunt', name: 'Lost and Found', blurb: 'Follow his clues, then crack the lockbox.' }],
  },
  {
    id: 'putt',
    title: 'Putt-Putt',
    who: 'grandpa',
    line: "Care for a round of putt-putt? I've been practising every day!",
    // By his putting green in the back yard.
    station: { x: 1965, y: 765 },
    fixed: true,
    challenges: [
      { id: 'putt-1', game: 'putt', name: "Grandpa's Green", blurb: 'Three easy holes: a straight shot, a dogleg, and the doggie door.' },
      { id: 'putt-2', game: 'putt', name: 'Around the Ranch', blurb: 'Hay bales, a donkey crossing, and a barnyard zigzag.' },
    ],
  },
  {
    id: 'puzzle',
    title: 'Barn Puzzles',
    who: 'jason',
    line: 'Got a couple of head-scratchers down at the barns. The hay wagon is stuck again.',
    // Out by the hay bales on the east side of Barn 89.
    station: { x: 1895, y: 2520 },
    fixed: true,
    challenges: [
      { id: 'puzzle-1', game: 'puzzle', name: 'Hay Loft', blurb: 'Slide the bales out of the way and roll the hay wagon out the loft door.' },
      { id: 'puzzle-2', game: 'puzzle', name: 'Water Line', blurb: 'Turn the pipes until the water runs from the pump to the trough.' },
      { id: 'puzzle-3', game: 'puzzle', name: 'Big Hay Day', blurb: 'A packed loft. Every bale is in the way of another.' },
      { id: 'puzzle-4', game: 'puzzle', name: 'Dry Spell', blurb: 'Long runs, spare pipes, and up to three troughs at once.' },
    ],
  },
  {
    id: 'race',
    title: 'Races on the Loop',
    who: 'natalie',
    line: 'Two laps of the Loop. Pick a ride. First one back wins!',
    // The start line by the treehouse (see RACE_START in hub/missions.ts).
    station: { x: 1000, y: 1110 },
    fixed: true,
    challenges: [
      { id: 'race-1', game: 'race', name: 'Scooter Race', blurb: "Natalie's e-scooter. Quick off the line, easy round the corners." },
      { id: 'race-2', game: 'race', name: 'Monster Truck Race', blurb: "Jay's mini monster truck. Slow to get going, flies off the ramps." },
      { id: 'race-3', game: 'race', name: 'Lawn Mower Race', blurb: "Mom's riding mower against Grandpa. Top speed: dignified." },
      { id: 'race-4', game: 'race', name: 'Dirt Bike Race', blurb: "Dad's dirt bike. The fastest thing on the place." },
      { id: 'race-5', game: 'race', name: 'Golf Cart Race', blurb: "Grandpa's golf cart. Steady, comfortable, and he knows every corner." },
    ],
  },  {
    id: 'barrels',
    title: 'Barrel Pattern',
    who: 'megan',
    line: 'Three barrels, one clock, and I want to see tight turns. Go round each one, then run it home.',
    // At the arena's west gate, where the footpath comes in.
    station: { x: 1388, y: 1712 },
    fixed: true,
    challenges: [{ id: 'barrels-1', game: 'barrels', name: 'Cloverleaf', blurb: 'Round all three barrels in order and back out the gate. Do not knock them.' }],
  },
  {
    id: 'seek',
    title: 'Hide and Seek',
    who: 'jay',
    line: "Hide and seek, whole place is fair game. I'll count, you... no wait, you count.",
    // Home base is the treehouse (see HOME_BASE in hub/missions.ts).
    station: { x: 1262, y: 984 },
    fixed: true,
    challenges: [{ id: 'seek-1', game: 'seek', name: 'Ready or Not', blurb: 'Three rounds. They could be anywhere, from the paddocks to the creek.' }],
  },
  // The ball games: two at Barn 89, two in the arena.
  {
    id: 'hoops',
    title: 'Barn Hoops',
    who: 'natalie',
    standIn: 'jay',
    line: "There's a hoop up in the old barn. You shoot, I'll get the rebounds.",
    // At the big door of Barn 89: the hoop is inside.
    station: { x: 1642, y: 2782 },
    fixed: true,
    challenges: [
      { id: 'hoops-1', game: 'hoops', name: 'Around the Barn', blurb: 'Five spots, two shots from each. The far two count for three.' },
      { id: 'hoops-2', game: 'hoops', name: 'Beat the Buzzer', blurb: 'Sixty seconds. Every basket moves you back a spot.' },
    ],
  },
  {
    id: 'passing',
    title: 'Go Long',
    who: 'jay',
    also: 'jason',
    line: "I'll go long. Just put it where I'm going to be.",
    // On the grass behind Barn 89, east of the string lights.
    station: { x: 1952, y: 2806 },
    fixed: true,
    challenges: [
      { id: 'passing-1', game: 'passing', name: 'Go Long', blurb: 'Eight plays, two runners, and Annie patrolling the middle.' },
      { id: 'passing-2', game: 'passing', name: 'Two Dogs Deep', blurb: 'Ten plays, faster routes, and Axle has joined in.' },
    ],
  },
  {
    id: 'volley',
    title: 'Arena Volleyball',
    who: 'natalie',
    also: 'megan',
    line: 'The arena sand is perfect for volleyball. First to five?',
    // By the net in the south-west corner of the arena.
    station: { x: 1492, y: 1998 },
    fixed: true,
    challenges: [
      { id: 'volley-1', game: 'volley', name: 'First to Five', blurb: 'A friendly game. Get under the ball and send it back.' },
      { id: 'volley-2', game: 'volley', name: 'First to Seven', blurb: 'A longer game against quicker feet and flatter returns.', lead: 'megan' },
    ],
  },
  {
    id: 'batting',
    title: 'Batting Practice',
    who: 'jason',
    also: 'jay',
    line: "Grab a bat. I'll pitch, you swing.",
    // Home plate, in the north-east corner of the arena.
    station: { x: 1930, y: 1576 },
    fixed: true,
    challenges: [
      { id: 'batting-1', game: 'batting', name: 'Ten Pitches', blurb: 'Fastballs, changeups and the odd slow lob. Count the bases.' },
      { id: 'batting-2', game: 'batting', name: 'Over the Fence', blurb: 'Twelve pitches, and only home runs count.', lead: 'jay' },
    ],
  },
  {
    id: 'fishing',
    title: 'Creek Fishing',
    who: 'jason',
    standIn: 'jay',
    line: "I've got a can of worms and nowhere to be. Grab a pole?",
    // On the bank of the fishing hole, down the trail past the creek shed (see FISHING_HOLE in world/ranch.ts).
    station: { x: 462, y: 2534 },
    fixed: true,
    challenges: [
      { id: 'fishing-1', game: 'fishing', name: 'Eight Worms', blurb: 'Eight worms in the can. Weigh the stringer when they are gone.' },
      { id: 'fishing-2', game: 'fishing', name: 'Keepers Only', blurb: 'Six worms, and nothing under a pound counts.' },
    ],
  },
];

/** How-to lines shown on each activity's intro card (HTML, <b> for verbs). */
export const HOWTO: Record<GameId, string[]> = {
  kitten: [
    '<b>Drag anywhere</b> to move. A joystick appears under your thumb.',
    'Cats walk away from you, so get <b>behind</b> one and push it into the glowing corral.',
    '<b>Whistle</b> scoots nearby cats the way you are heading and wakes nappers.',
    '<b>Treats</b> lure hungry cats, who then tag along.',
  ],
  mower: [
    '<b>Drag</b> the way you want to drive. The mower turns on the spot.',
    'Mow the lawn until the bar passes the line. Long straight passes make <b>stripes</b> and bonus points.',
    'Bumping trees, mowing <b>flower beds</b>, toys or dogs costs seconds.',
    'Lost a patch? An arrow at the edge points to the nearest tall grass.',
  ],
  woodpile: [
    'Two steps, over and over. <b>1, split</b>: tap when the marker is in the <b>gold</b> (it lights up). Green is fine; miss and the axe sticks.',
    '<b>2, stack</b>: each piece slides along the rack. Tap when the line under it turns <b>green</b> over the glowing spot.',
    '<b>Neat</b> work earns the stars: gold splits and snug stacks. Gappy rows wobble and fall over.',
    'Mossy, mushroomy logs are rotten: tap <b>Toss rotten</b> instead of splitting them.',
  ],
  rounds: [
    'Six chores around the homestead. Do them <b>in any order</b>, as fast as you can. On foot.',
    'Walk into a glowing ring and tap the button to do the chore.',
    'The eggs go to the kitchen, so collect them first. <b>Plan the shortest way round</b>: the order matters more than hurrying.',
    'Numbered arrows at the screen edge point to chores you can do next.',
  ],
  putt: [
    '<b>Pull back</b> anywhere on the screen, then <b>let go</b> to putt the other way. Pull further for more power.',
    'Walls bounce, hay bales soak up speed, and sand and mud slow the ball right down.',
    'Animals wander across some holes. Wait for them, or use them.',
    'Too fast over the cup and it rolls right past. Finish under par for three stars.',
  ],
  race: [
    'The Loop runs down the footpath, along the arena to the barns, and back up the access road. <b>Drag</b> to steer.',
    'Ride through the <b>glowing gates</b> in order. Arrows on the ground and at the screen edge show the way.',
    'Hit the <b>dirt ramps</b> with some speed for a jump. Two laps, and your rival is racing too.',
    'Win and finish fast for three stars.',
  ],
  puzzle: [
    'Three puzzles a round. Fewer moves is better: finish at <b>par</b> for three stars.',
    '<b>Hay Loft</b>: drag a bale along its length. Clear a way and slide the <b>red wagon</b> out the door on the right.',
    '<b>Water Line</b>: tap a pipe to turn it. Join the <b>pump</b> to every <b>trough</b> and the water runs.',
    'Stuck? <b>Start this one over</b> puts the pieces back and the count back to nothing, so work it out and then do it clean.',
  ],
  barrels: [
    'Start at the gate. Run to the <b>glowing barrel</b> and go all the way <b>round</b> it, then the next.',
    'The ring round each barrel fills up as you circle it. Keep it tight, but <b>don\'t touch</b>: a knocked barrel costs five seconds.',
    'After the third barrel, sprint back out the <b>gate</b> to stop the clock.',
    'This one is on foot. Mom says rides are cheating.',
  ],
  seek: [
    'Someone is hiding <b>somewhere on the homestead</b>. Walk around and find them. No rides.',
    'The card at the top says if you are getting <b>warmer</b> or <b>colder</b>.',
    'Stuck? <b>Ask Axle</b> to sniff them out. It adds twenty seconds.',
    'Three rounds. They only show up once you are close, so check behind things.',
  ],
  hoops: [
    '<b>Pull back and down</b> anywhere on the screen, then <b>let go</b> to shoot. Pull further for a harder shot.',
    'The dots show the start of the arc, and the <b>faint dots</b> are your last shot from that spot. Send it <b>up and over</b> so it drops in from above.',
    'Off the backboard counts. A <b>swish</b> that touches nothing on the way is worth one more.',
    'The two far spots are worth three.',
  ],
  volley: [
    '<b>Drag left and right</b> to move. Stand on the gold mark and the bump happens by itself.',
    'Step to aim. The <b>chalk cross</b> on their side shows where your return will land: ball <b>in front of you</b> goes long, <b>behind you</b> drops short.',
    'Put the cross <b>away from them</b>. Straight at them, and they jump and smash it back.',
    'A ball on your sand, or one you send past the rope, is their point. Give away as few as you can.',
  ],
  batting: [
    '<b>Tap</b> to swing. That is all there is to it.',
    'Meet the ball at the <b>chalk ring</b> over the plate. The closer the timing, the further it goes.',
    'Three pitches: a fastball, a changeup, and a slow lob that hangs in the air.',
    'The bat takes a moment to come round, so start a touch early.',
  ],
  passing: [
    'Every play starts with the routes chalked on the grass. Then everyone runs.',
    '<b>Tap the spot</b> where the ball should come down. A long throw hangs in the air, so aim for where the runner is <b>going</b>. A miss tells you if it was behind or too far ahead.',
    'A ball that lands nearer a dog than a runner belongs to the dog.',
    'Stars are for catches. Deep ones and touchdowns score more points.',
  ],
  fishing: [
    '<b>Tap the water</b> to drop your worm there. A fish that swims close to a still worm comes for a look.',
    'A twitch is only a nibble. When the bobber goes <b>under</b>, tap to set the hook.',
    '<b>Hold</b> to reel. When the fish runs, <b>let go</b> until it tires, or the line snaps. Never leave the line slack for long.',
    'Sunfish stay near the top, bass in the middle, catfish on the bottom. A bobber landing on a bass sends it off.',
  ],
  hunt: [
    'Grandpa gives you a clue. Find the spot, and the lost thing will glint when you are close.',
    'Five things to find, one clue at a time.',
    'Stuck? <b>Hint</b> lights the way, but costs a star.',
    'Bring everything back to Grandpa and open his lockbox.',
  ],
};

/** The line under "{name} wins!" when someone takes a family round of Putt-Putt outright. */
export const FAMILY_ROUND_WINS: Record<FamilyId, string> = {
  megan: 'She would like it noted that she also made breakfast.',
  jason: 'He is being very calm about it. Suspiciously calm.',
  jay: 'He has already asked for a rematch, to make it official.',
  natalie: 'The cats never doubted her.',
  grandpa: 'He has been practising, and he will mention it.',
};
export const FAMILY_ROUND_TIE = 'Settle it with one more round, or over pie.';

export const ALL_CHALLENGES: Challenge[] = ACTIVITIES.flatMap((a) => a.challenges);

export function activity(id: GameId): Activity {
  return ACTIVITIES.find((a) => a.id === id)!;
}

/** Everyone who runs an activity. */
export function hosts(a: Activity): FamilyId[] {
  return a.also ? [a.who, a.also] : [a.who];
}

/** Their names, for the board and the intro card. */
export function hostNames(a: Activity): string {
  return hosts(a).map((h) => FAMILY[h].name).join(' and ');
}

/** Who asks you to play: one of the two who isn't you, if there are two. */
export function hostFor(a: Activity, explorer: FamilyId): FamilyId {
  return hosts(a).find((h) => h !== explorer) ?? a.who;
}

/** Who takes the other part in a round: its lead, or whoever else runs it (or sits in) when that's you. */
export function companion(challengeId: string, playing: FamilyId): FamilyId {
  const c = challenge(challengeId);
  const a = activity(c.game);
  return [c.lead, ...hosts(a), a.standIn].find((h) => h && h !== playing) ?? a.who;
}

/** The other one who runs it, along for the round when neither of the two is you. */
export function onlooker(challengeId: string, playing: FamilyId): FamilyId | null {
  const all = hosts(activity(challenge(challengeId).game));
  if (all.length < 2 || all.includes(playing)) return null;
  return all.find((h) => h !== companion(challengeId, playing)) ?? null;
}

export function challenge(id: string): Challenge {
  return ALL_CHALLENGES.find((c) => c.id === id)!;
}

export function totalStars(s: SaveData): number {
  let n = 0;
  for (const c of ALL_CHALLENGES) n += s.stars[c.id] ?? 0;
  return n;
}

export const MAX_STARS = ALL_CHALLENGES.length * 3;

/** A challenge opens once the one before it in the same game has at least one star. */
export function isUnlocked(s: SaveData, id: string): boolean {
  // Each race comes with its ride.
  if (id.startsWith('race-')) return rideUnlocked(s, rideForRace(id).id);
  for (const a of ACTIVITIES) {
    const i = a.challenges.findIndex((c) => c.id === id);
    if (i < 0) continue;
    if (i === 0) return true;
    return (s.stars[a.challenges[i - 1].id] ?? 0) >= 1;
  }
  return false;
}

export function activityStars(s: SaveData, id: GameId): { got: number; max: number } {
  const a = activity(id);
  let got = 0;
  for (const c of a.challenges) got += s.stars[c.id] ?? 0;
  return { got, max: a.challenges.length * 3 };
}

/* ---------------------------------------------------------------------------------------- */
/* Rewards                                                                                    */
/* ---------------------------------------------------------------------------------------- */

export interface Reward {
  id: string;
  name: string;
  desc: string;
  /** Stars needed, or a secret condition described in `how`. */
  stars?: number;
  how?: string;
  kind: 'hat' | 'ride' | 'mower' | 'decor' | 'vehicle';
  hat?: HatKind;
}

export const REWARDS: Reward[] = [
  { id: 'hat-straw', name: 'Straw hat', desc: 'For whoever is exploring. Very summer.', stars: 2, kind: 'hat', hat: 'straw' },
  { id: 'mower-green', name: 'Green mower paint', desc: 'Classic green and yellow for Yard Boss.', stars: 4, kind: 'mower' },
  { id: 'evening', name: 'Evening at Barn 89', desc: 'Golden evening any time of day, string lights and all. Out here they also come on by themselves at sundown.', stars: 6, kind: 'decor' },
  { id: 'ride-deputy', name: 'Deputy the tiger', desc: 'Natalie rides a very large, very friendly tiger in Kitten Cowgirl.', stars: 9, kind: 'ride' },
  { id: 'hat-santa', name: 'Santa hat', desc: 'Festive. Slightly floppy.', stars: 12, kind: 'hat', hat: 'santa' },
  { id: 'holiday', name: 'Christmas lights', desc: 'Lights on every roof, and a little snow, any time of year. They go up by themselves every December.', stars: 15, kind: 'decor' },
  { id: 'mower-gold', name: 'Golden mower', desc: 'For the true Yard Boss.', stars: 20, kind: 'mower' },
  { id: 'scooter', name: RIDES.scooter.name, desc: 'Natalie zips around the homestead on her e-scooter whenever she is the one exploring. Scooter races open up too.', how: 'ride', kind: 'vehicle' },
  { id: 'truck', name: RIDES.truck.name, desc: 'Jay drives it all over the homestead whenever he is the one exploring. Monster truck races open up too.', how: 'ride', kind: 'vehicle' },
  { id: 'rider', name: RIDES.rider.name, desc: 'Mom putters around the homestead on it whenever she is the one exploring. Lawn mower races open up too.', how: 'ride', kind: 'vehicle' },
  { id: 'dirtbike', name: RIDES.dirtbike.name, desc: 'Dad rides it round the homestead whenever he is the one exploring. Dirt bike races open up too.', how: 'ride', kind: 'vehicle' },
  { id: 'golfcart', name: RIDES.golfcart.name, desc: 'His from the start. Grandpa drives it round the homestead whenever he likes, and the Golf Cart Race is open to everyone.', how: 'ride', kind: 'vehicle' },
  { id: 'bike-natalie', name: BIKES.natalie!.name, desc: 'Hers from the start. Natalie pedals round the homestead whenever she feels like it.', how: 'bike', kind: 'vehicle' },
  { id: 'bike-jay', name: BIKES.jay!.name, desc: 'His from the start. Jay pedals round the homestead whenever he feels like it.', how: 'bike', kind: 'vehicle' },
  { id: 'hat-beanie', name: 'Barn cat beanie', desc: 'Pet every barn cat on the homestead.', how: 'pets', kind: 'hat', hat: 'beanie' },
  { id: 'bulbs', name: 'Fixed string lights', desc: "Finish Grandpa's Treasure Hunt. Every old bulb at Barn 89 shines again.", how: 'hunt', kind: 'decor' },
  { id: 'hat-boonie', name: 'Field hat', desc: 'Fill the Big Country Field Guide. A proper bush hat with a feather in it.', how: 'wildlife', kind: 'hat', hat: 'boonie' },
  { id: 'silly', name: 'Silly hats', desc: 'From Hat Day. Everybody wears their silly hat around the homestead.', how: 'hatday', kind: 'decor' },
  { id: 'bandanas', name: 'Christmas bandanas', desc: "A present for each of you under Grandpa's porch tree, from Christmas morning. Open yours and wear what is inside.", how: 'presents', kind: 'decor' },
];

/** Each ride unlocks with stars in its owner's own game (Grandpa's golf cart needs none). */
export function rideUnlocked(s: SaveData, id: RideId): boolean {
  const u = RIDES[id].unlock;
  return !u || activityStars(s, u.game).got >= u.stars;
}

/** What `who` could be riding right now: a kid's bicycle, then their own ride once it is unlocked. */
export function wheelsFor(s: SaveData, who: FamilyId): WheelsId[] {
  const own = rideOf(who);
  return [...(BIKES[who] ? (['bike'] as const) : []), ...(own && rideUnlocked(s, own.id) ? [own.id] : [])];
}

/** What `who` has out (their own ride wins over a bicycle), or null on foot. */
export function wheelsOn(s: SaveData, who: FamilyId): WheelsId | null {
  const own = rideOf(who);
  if (own && s.cosmetics[own.id] && rideUnlocked(s, own.id)) return own.id;
  return BIKES[who] && s.cosmetics.bikes.includes(who) ? 'bike' : null;
}

/** Put `who` on `w` (or back on foot): one thing at a time. */
export function setWheels(s: SaveData, who: FamilyId, w: WheelsId | null): void {
  const own = rideOf(who);
  if (own) s.cosmetics[own.id] = w === own.id;
  s.cosmetics.bikes = s.cosmetics.bikes.filter((id) => id !== who);
  if (w === 'bike' && BIKES[who]) s.cosmetics.bikes.push(who);
}

/** The ride button's next step: on foot, then each thing they can ride in turn, then on foot again. */
export function nextWheels(s: SaveData, who: FamilyId): WheelsId | null {
  const all = wheelsFor(s, who);
  const on = wheelsOn(s, who);
  return on === null ? (all[0] ?? null) : (all[all.indexOf(on) + 1] ?? null);
}

export { RIDE_IDS };

export const ORNAMENT_COUNT = 8;
export const CAT_COUNT = 8;

export function rewardUnlocked(s: SaveData, r: Reward): boolean {
  if (r.stars !== undefined) return totalStars(s) >= r.stars;
  if (r.how === 'pets') return s.pets.length >= CAT_COUNT;
  if (r.how === 'hunt') return s.hunt.done;
  if (r.how === 'wildlife') return s.wildlife.length >= SPECIES_COUNT;
  if (r.how === 'hatday') return s.hatDay;
  if (r.how === 'presents') return s.presents.length > 0;
  if (r.how === 'ride') return rideUnlocked(s, r.id as RideId);
  if (r.how === 'bike') return true;
  return false;
}

export function unlockedRewards(s: SaveData): Set<string> {
  return new Set(REWARDS.filter((r) => rewardUnlocked(s, r)).map((r) => r.id));
}
