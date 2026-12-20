import type { FamilyId } from './cast';

/** Things the family can ride around the homestead and race on the Loop. */
export type RideId = 'scooter' | 'truck' | 'rider' | 'dirtbike' | 'golfcart';

export interface RideDef {
  id: RideId;
  /** Whose it is: they ride it whenever they're the one exploring. */
  owner: FamilyId;
  /** The reward's name. */
  name: string;
  /** The race it opens, and that race's title. */
  race: string;
  raceTitle: string;
  /** Top speed (walking is 260) and how quickly it gets there (higher is snappier). */
  speed: number;
  accel: number;
  /** Who you race when the owner is the one exploring. */
  stand: FamilyId;
  rivalSpeed: number;
  /** Seconds for 3 and 2 stars (two laps). */
  starTimes: [number, number];
  /** Stars in the owner's own game that unlock it. Left out, it is theirs from the start. */
  unlock?: { game: 'kitten' | 'mower' | 'rounds' | 'woodpile' | 'putt'; stars: number; label: string };
}

export const RIDES: Record<RideId, RideDef> = {
  scooter: {
    id: 'scooter',
    owner: 'natalie',
    name: "Natalie's e-scooter",
    race: 'race-1',
    raceTitle: 'Scooter Race',
    speed: 390,
    accel: 9,
    stand: 'jay',
    rivalSpeed: 318,
    starTimes: [19.8, 22.5],
    unlock: { game: 'kitten', stars: 3, label: 'Kitten Cowgirl' },
  },
  truck: {
    id: 'truck',
    owner: 'jay',
    name: "Jay's mini monster truck",
    race: 'race-2',
    raceTitle: 'Monster Truck Race',
    speed: 410,
    accel: 4.5,
    stand: 'jason',
    rivalSpeed: 323,
    starTimes: [19.9, 22.6],
    unlock: { game: 'mower', stars: 3, label: 'Yard Boss' },
  },
  rider: {
    id: 'rider',
    owner: 'megan',
    name: "Mom's riding mower",
    race: 'race-3',
    raceTitle: 'Lawn Mower Race',
    speed: 300,
    accel: 5,
    stand: 'grandpa',
    rivalSpeed: 242,
    starTimes: [26.2, 29.8],
    unlock: { game: 'rounds', stars: 2, label: "Mom's Morning Rounds" },
  },
  dirtbike: {
    id: 'dirtbike',
    owner: 'jason',
    name: "Dad's dirt bike",
    race: 'race-4',
    raceTitle: 'Dirt Bike Race',
    speed: 480,
    accel: 7,
    stand: 'jay',
    rivalSpeed: 387,
    starTimes: [16.6, 18.9],
    unlock: { game: 'woodpile', stars: 3, label: 'Woodpile' },
  },
  golfcart: {
    id: 'golfcart',
    owner: 'grandpa',
    name: "Grandpa's golf cart",
    race: 'race-5',
    raceTitle: 'Golf Cart Race',
    speed: 340,
    accel: 6,
    stand: 'natalie',
    rivalSpeed: 273,
    starTimes: [23.1, 26.3],
    // His from the start: Grandpa drives it whenever he likes.
  },
};

export const RIDE_IDS = Object.keys(RIDES) as RideId[];

/** Anything a person can be riding round the homestead: one of the raced rides, or a bicycle. */
export type WheelsId = RideId | 'bike';

export interface BikeDef {
  name: string;
  frame: string;
  /** Natalie's has a basket on the bars. */
  basket?: boolean;
}

/**
 * The kids' bicycles: theirs from the start, no stars needed, and never raced. Each is painted to
 * match its owner's other ride (her teal scooter, his blue truck).
 */
export const BIKES: Partial<Record<FamilyId, BikeDef>> = {
  natalie: { name: "Natalie's bicycle", frame: '#3fb6c9', basket: true },
  jay: { name: "Jay's bicycle", frame: '#2f7fd6' },
};

/** Quicker than walking (260), not as quick as the scooter. */
export const BIKE_SPEED = 335;
export const BIKE_ACCEL = 8;

/** What to call each one in a sentence. */
export const WHEELS_NOUN: Record<WheelsId, string> = { bike: 'bicycle', scooter: 'e-scooter', truck: 'monster truck', rider: 'riding mower', dirtbike: 'dirt bike', golfcart: 'golf cart' };

/** Top speed and pick-up of whatever is being ridden. */
export function wheelsSpec(w: WheelsId): { speed: number; accel: number } {
  return w === 'bike' ? { speed: BIKE_SPEED, accel: BIKE_ACCEL } : RIDES[w];
}

/** The ride a race challenge uses. */
export function rideForRace(challenge: string): RideDef {
  return RIDE_IDS.map((id) => RIDES[id]).find((r) => r.race === challenge) ?? RIDES.scooter;
}

/** The ride that belongs to someone, if they have one. */
export function rideOf(who: FamilyId): RideDef | null {
  return RIDE_IDS.map((id) => RIDES[id]).find((r) => r.owner === who) ?? null;
}

/** Who you race: the ride's owner, or their stand-in when the owner is you. */
export function raceRivalFor(ride: RideDef, explorer: FamilyId): FamilyId {
  return explorer === ride.owner ? ride.stand : ride.owner;
}
