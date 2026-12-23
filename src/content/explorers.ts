import type { FamilyId } from './cast';
import type { DayPart } from './seasons';

/**
 * Who you explore as changes the place a little: each family member has something only they
 * get to do, and everybody says hello a bit differently depending on who walks up.
 *
 * The greetings are written for the game. Edit freely so they sound like the family.
 */

/** Shown under each name on the explorer picker. */
export const PERKS: Record<FamilyId, string> = {
  megan: 'Gathers eggs from the hens, and the donkeys never turn down her carrots.',
  jason: 'Loads Annie and Axle in the back of his truck.',
  jay: 'Throws a long spiral for the dogs, and flips on the trampoline.',
  natalie: 'The barn cats follow her around in a little parade.',
  grandpa: "Can't sit still, and hums the whole time. His chihuahuas think he hung the moon.",
};

/** What someone says first when you walk up, by who they are and who you are. */
export const GREETINGS: Record<FamilyId, Partial<Record<FamilyId, string>>> = {
  megan: {
    jason: 'There you are.',
    jay: 'Hey, bud. Did you eat breakfast?',
    natalie: 'Hey, sweetie. Boots on the right feet today?',
    grandpa: "Morning! Coffee's on.",
  },
  jason: {
    megan: 'Hey, you.',
    jay: 'Hey, bud.',
    natalie: 'Hey, cowgirl.',
    grandpa: 'Morning. Need a hand with anything?',
  },
  jay: {
    megan: 'Hey, Mom.',
    jason: 'Hey, Dad.',
    natalie: 'What do you want, Nat?',
    grandpa: 'Hey, Grandpa!',
  },
  natalie: {
    megan: 'Mom! Come see the cats!',
    jason: 'Daddy! Can we ride the motorcycle?',
    jay: "Jay! You're it.",
    grandpa: 'Grandpa! Hum the song!',
  },
  grandpa: {
    megan: 'Well, good morning.',
    jason: 'Morning. Truck running all right?',
    jay: "There's the Yard Boss.",
    natalie: "There's my cowgirl.",
  },
};

/** What Grandpa calls out now and then, happy as anything. Edit to sound like him. */
export const GRANDPA_CHEER = ['Beautiful day!', 'Living the dream!', "Can't complain!", 'Another good one!', 'Blessed!', 'Keeps me young!', 'Good day for it!'];
/** When rain comes after a dry stretch, now and then. */
export const GRANDPA_RAIN = 'Thank the Lord. We sure needed that.';
/** Once in a long while, when the sun is out. */
export const GRANDPA_THANKS = ['Thank you, Lord, for a day like this.', "We've got it pretty good out here."];
/** And when there's nothing in his hands for a minute. */
export const GRANDPA_BUSY = ['Gotta stay busy!', "Something needs fixing somewhere!", 'Idle hands!'];

/**
 * The hellos above that only make sense before noon, as they're said later in the day. The
 * homestead keeps real time, so nobody says "Morning" after supper.
 */
export const LATER_GREETINGS: Record<Exclude<DayPart, 'morning'>, Partial<Record<FamilyId, Partial<Record<FamilyId, string>>>>> = {
  afternoon: {
    megan: { jay: 'Hey, bud. Did you eat lunch?', grandpa: "Afternoon! There's tea in the fridge." },
    jason: { grandpa: 'Afternoon. Need a hand with anything?' },
    grandpa: { megan: 'Well, good afternoon.', jason: 'Afternoon. Truck running all right?' },
  },
  evening: {
    megan: { jay: 'Hey, bud. Did you eat supper?', grandpa: "Evening! There's pie left." },
    jason: { grandpa: 'Evening. Need a hand with anything?' },
    grandpa: { megan: 'Well, good evening.', jason: 'Evening. Truck running all right?' },
  },
};

export function greeting(who: FamilyId, explorer: FamilyId, part: DayPart = 'morning'): string {
  const later = part === 'morning' ? undefined : LATER_GREETINGS[part][who]?.[explorer];
  return later ?? GREETINGS[who][explorer] ?? '';
}

/**
 * Grandpa's tune, hummed: [MIDI note, beats], 0 for a breath. Nobody's sure what he hums, but
 * it's somewhere between Sunday worship and Brooks & Dunn, so this is an original tune in that
 * spirit: a swung two-step verse on the country pentatonic, then a chorus that lifts like a
 * worship song. He can't sit still, and neither can the tune: brisk, bouncy, barely a breath
 * between times through. Not any real song; swap in a better guess any time.
 */
export const HUM_TUNE: [number, number][] = [
  // Verse: a driving two-step, long-short pairs swinging it along.
  [62, 0.5], [64, 0.5], [67, 1], [67, 0.67], [69, 0.33], [71, 1], [71, 0.67], [69, 0.33], [67, 0.67], [64, 0.33], [67, 1], [69, 1],
  [71, 0.67], [74, 0.33], [74, 1], [71, 0.67], [69, 0.33], [67, 1], [64, 0.67], [62, 0.33], [64, 0.67], [67, 0.33], [69, 2],
  // Chorus: it lifts like a worship chorus, but he can't hang on a note for long.
  [71, 1], [74, 1.5], [72, 0.5], [71, 1], [69, 0.5], [67, 0.5], [69, 1],
  [67, 0.67], [69, 0.33], [71, 1], [74, 1], [76, 2], [74, 0.67], [71, 0.33], [69, 1], [67, 2],
  // A quick breath and he's off again.
  [0, 1.5],
];
/** Seconds per beat: brisk. He hums the way he moves. */
export const HUM_BEAT = 0.3;
