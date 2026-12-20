import type { FamilyId } from './cast';

/**
 * Up the ladder: Natalie and Jay's headquarters in the treehouse beside the main house. What's
 * in it, what can be changed, and what everyone says up there. The look the kids choose is kept
 * in the save (see core/save.ts).
 */

/** Pennant strings across the ceiling: each a run of flag colours. */
export const PENNANTS: { name: string; colors: string[] }[] = [
  { name: 'Rodeo', colors: ['#c8432f', '#f2c64a', '#2f63c0', '#fffaf0'] },
  { name: 'Wildflower', colors: ['#f59ab5', '#ffd34d', '#b9a0f0', '#9cc95a'] },
  { name: 'Creek', colors: ['#3f93bd', '#a6e0ef', '#6a9a3e', '#d99a6a'] },
  { name: 'Sunset', colors: ['#e8963f', '#c8432f', '#ffd7a4', '#7b4a8c'] },
];

export const RUGS: { name: string; base: string; stripe: string }[] = [
  { name: 'braided', base: '#b8562e', stripe: '#e8c56a' },
  { name: 'blue', base: '#2f63c0', stripe: '#fffaf0' },
  { name: 'green', base: '#4f7f3a', stripe: '#f2c64a' },
];

/** What the sign on the wall says. */
export const SIGNS = ['N + J HQ', 'KEEP OUT', 'NO GROWN-UPS', 'CLUB MEETING', 'CATS WELCOME'];

/** What you might turn up rummaging in the toy crate. */
export const CRATE_LINES = [
  'A yo-yo with no string.',
  'A rubber snake. Saved for Grandpa.',
  'Three flashlight batteries. Two of them work.',
  'A deck of cards with a dog chewing mark on the ace.',
  'A slingshot with no rubber, and a very good rock.',
  'Half a box of chalk and a whistle shaped like a duck.',
];

/** The note in the tin under the loose floorboard. */
export const SECRET_NOTE = 'HQ RULES. 1: No grown-ups. 2: Cats are allowed. 3: See rule 2. 4: Whoever finds this is now in the club.';

/** On the walkie-talkie: who answers, and what they say when they get up here. */
export const WALKIE: Record<'natalie' | 'jay', { answer: string; arrive: string; lines: string[] }> = {
  natalie: {
    answer: 'Natalie here. On my way up. Over.',
    arrive: 'Natalie climbs through the hatch, out of breath.',
    lines: ['Natalie checks the lookout window for loose cats.', 'Natalie says this is official business.', 'Natalie rearranges the drawings. Twice.'],
  },
  jay: {
    answer: 'Jay here. Coming up. Over and out.',
    arrive: 'Jay comes up the ladder two rungs at a time.',
    lines: ['Jay calls the beanbag.', 'Jay spins the foam ball on one finger.', 'Jay says the third stepping stone wobbles on purpose.'],
  },
};

/** When both kids are up here, tapping one of them. */
export const HANDSHAKE = 'Natalie and Jay do the secret handshake. It has eleven parts. You are not allowed to learn it.';

/** What a grown-up hears on the walkie-talkie. */
export const GROWNUP_WALKIE = 'Natalie: "What\'s the password?" Jay: "Let them in, they have snacks." Both of them are on the way up.';

export function isKid(who: FamilyId): who is 'natalie' | 'jay' {
  return who === 'natalie' || who === 'jay';
}
