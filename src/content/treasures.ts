/**
 * Creek treasures: small things turned up along the creek, dug out of the banks or left behind by
 * the wildlife. Each one is found once and goes on the shelf in the treehouse.
 */
export type TreasureId = 'arrowhead' | 'bottleCap' | 'toyTruck' | 'marble' | 'spur' | 'blueBottle' | 'geode' | 'toenail' | 'feather';

export interface Treasure {
  id: TreasureId;
  name: string;
  text: string;
}

export const TREASURES: Treasure[] = [
  { id: 'arrowhead', name: 'Flint Arrowhead', text: 'Chipped sharp along both edges. Very, very old. People were walking this creek long before anybody built a barn.' },
  { id: 'bottleCap', name: 'Old Bottle Cap', text: 'From a soda pop nobody makes anymore. Somebody sat on this bank on a hot day.' },
  { id: 'toyTruck', name: 'Little Toy Truck', text: 'Red paint mostly gone, one wheel still turns. Somebody lost this a long, long time ago.' },
  { id: 'marble', name: "Cat's-Eye Marble", text: 'In a rusty tin under the leaves in the clearing. Somebody else had a secret spot here once.' },
  { id: 'spur', name: 'Spur Rowel', text: 'The little spiked wheel off a cowboy spur. The rain washed it out of the bank.' },
  { id: 'blueBottle', name: 'Blue Glass Bottle', text: 'Worn smooth and frosty by the creek. Hold it up to the light.' },
  { id: 'geode', name: 'Creek Geode', text: 'Plain and lumpy on the outside. Grandpa says there are crystals inside. Nobody has the heart to crack it.' },
  { id: 'toenail', name: "Devil's Toenail", text: "A curled-up fossil oyster from when all of this was the bottom of a sea. Everybody in Texas calls it a devil's toenail." },
  { id: 'feather', name: 'Heron Feather', text: 'Long, soft and blue-grey. The heron left it behind at the fishing hole.' },
];

export const TREASURE_COUNT = TREASURES.length;

export function treasure(id: string): Treasure | undefined {
  return TREASURES.find((t) => t.id === id);
}
