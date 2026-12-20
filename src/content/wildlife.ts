/**
 * The Big Country Field Guide: wild animals you can spot around the homestead, all of them
 * natives of Taylor County, out between Wylie and Abilene. Walk close enough to get a proper
 * look and they go in the guide. Facts are kept short and true.
 */
export type SpeciesId =
  | 'roadrunner'
  | 'armadillo'
  | 'jackrabbit'
  | 'hornedLizard'
  | 'deer'
  | 'turkey'
  | 'scissortail'
  | 'mockingbird'
  | 'vulture'
  | 'monarch'
  | 'heron'
  | 'boxTurtle'
  | 'barnOwl'
  | 'bobcat'
  | 'paintedBunting'
  | 'raccoon';

export interface Species {
  id: SpeciesId;
  name: string;
  /** One true thing about it. */
  fact: string;
  /** Where to look, shown in the guide before you've spotted it. */
  where: string;
}

export const SPECIES: Species[] = [
  {
    id: 'roadrunner',
    name: 'Greater Roadrunner',
    fact: 'Would rather run than fly, at up to about fifteen miles an hour. Eats lizards, bugs and even small snakes, which makes it Grandpa\'s favourite bird.',
    where: 'Dashing along the access road on the west side.',
  },
  {
    id: 'armadillo',
    name: 'Nine-banded Armadillo',
    fact: 'Snuffles for grubs with its nose to the ground. Startle one and it jumps straight up in the air.',
    where: 'Nosing about in the creek woods to the south-west.',
  },
  {
    id: 'jackrabbit',
    name: 'Black-tailed Jackrabbit',
    fact: 'Not a rabbit at all: a hare. Those huge ears let off heat on hot afternoons.',
    where: 'Out in the north-west paddocks.',
  },
  {
    id: 'hornedLizard',
    name: 'Texas Horned Lizard',
    fact: 'The Texas state reptile, and mostly eats red harvester ants. It freezes instead of running, so look, but don\'t pick it up.',
    where: 'Sitting very still on the red dirt. Get close.',
  },
  {
    id: 'deer',
    name: 'White-tailed Deer',
    fact: 'When a white-tail runs, it throws its tail straight up like a white flag.',
    where: 'At the edge of the woods south of the corral. They spook easily.',
  },
  {
    id: 'turkey',
    name: 'Rio Grande Wild Turkey',
    fact: 'The wild turkey of West Texas. They roost high in the trees at night and would rather run than fly.',
    where: 'Pecking through the meadow behind the barns.',
  },
  {
    id: 'scissortail',
    name: 'Scissor-tailed Flycatcher',
    fact: 'Its forked tail is longer than the rest of the bird. It sits on fence posts and darts out to snap up bugs.',
    where: 'On a fence post along Buffalo Gap Rd.',
  },
  {
    id: 'mockingbird',
    name: 'Northern Mockingbird',
    fact: 'The Texas state bird. It copies other birds\' songs, and the odd cat or dog.',
    where: 'Singing from the top of the farm stand by the drive.',
  },
  {
    id: 'vulture',
    name: 'Turkey Vulture',
    fact: 'Circles for hours on wings held in a shallow V, hardly ever flapping, and finds its food by smell.',
    where: 'Look up over the riding arena.',
  },
  {
    id: 'monarch',
    name: 'Monarch Butterfly',
    fact: 'Every fall, monarchs funnel through the Big Country on their way to the mountains of Mexico.',
    where: 'Resting on the flowers by the scarecrow on their way south.',
  },
  {
    id: 'heron',
    name: 'Great Blue Heron',
    fact: 'Stands dead still in the shallows, then spears a fish faster than you can blink. It flies with its neck folded back in an S.',
    where: 'Wading in the shallows at the east end of the fishing hole. Go slow.',
  },
  {
    id: 'boxTurtle',
    name: 'Ornate Box Turtle',
    fact: 'Can shut its shell up tight like a box. It stays tucked away in dry weather and comes out to wander after a rain.',
    where: 'Down the trail to the hidden clearing, but only after it rains.',
  },
  {
    id: 'barnOwl',
    name: 'Barn Owl',
    fact: 'Its heart-shaped face works like a satellite dish, steering sound to its ears. It can catch a mouse in total darkness by hearing alone.',
    where: 'On the round pen fence after dark. Look for a pale face.',
  },
  {
    id: 'bobcat',
    name: 'Bobcat',
    fact: 'About twice the size of a barn cat, with a short bobbed tail. Shy, and out mostly around dawn and dusk.',
    where: 'Slipping along the edge of the creek woods at sunset. Not every day.',
  },
  {
    id: 'paintedBunting',
    name: 'Painted Bunting',
    fact: 'The male is blue, red and green all at once. Old Texans call it the nonpareil: without equal. It spends the winter down in Mexico.',
    where: 'Hopping in the brush by the creek on sunny spring and summer days.',
  },
  {
    id: 'raccoon',
    name: 'Raccoon',
    fact: 'Dabbles its food in water before eating. Wet fingers feel things better, and a raccoon\'s fingers are its best sense.',
    where: 'At the creek pools after dark, washing its supper.',
  },
];

export const SPECIES_COUNT = SPECIES.length;

export function species(id: string): Species | undefined {
  return SPECIES.find((s) => s.id === id);
}

/** Footprints in the mud, there to find for a while after it rains: who came by while you were in. */
export interface Tracks {
  kind: 'raccoon' | 'deer' | 'turkey' | 'armadillo';
  x: number;
  y: number;
  /** Which way they were heading. */
  a: number;
  name: string;
  text: string;
}

export const TRACKS: Tracks[] = [
  { kind: 'raccoon', x: 650, y: 2790, a: -0.4, name: 'Raccoon tracks', text: 'Like tiny hands, right down to the water. Somebody washed their supper here.' },
  { kind: 'deer', x: 960, y: 2600, a: 0.3, name: 'Deer tracks', text: 'Two neat halves of a heart, pointing the way she went. A little one walked beside her.' },
  { kind: 'turkey', x: 1236, y: 2736, a: -1.2, name: 'Turkey tracks', text: 'Three long toes, a whole parade of them. The turkeys came through single file.' },
  { kind: 'armadillo', x: 560, y: 2320, a: 0.9, name: 'Armadillo tracks', text: 'Little pointy prints and a groove where the tail dragged. Then a hole. Then nothing.' },
];

/** How wet the ground has to be to hold a footprint. */
export const TRACKS_WET = 0.35;
