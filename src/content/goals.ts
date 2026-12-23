import { FISHING_ROUNDS, weight } from '../games/fishing/fishing';
import { LEVELS } from '../games/kitten/levels';
import { MOW_LEVELS } from '../games/mower/levels';
import { buildPipes, pipePar, PUZZLE_ROUNDS, twoStarMoves } from '../games/puzzle/puzzle';
import { PUTT_ROUNDS } from '../games/putt/putt';
import { BATTING_ROUNDS } from '../games/sports/batting';
import { HOOPS_ROUNDS } from '../games/sports/hoops';
import { PASSING_ROUNDS } from '../games/sports/passing';
import { VOLLEY_ROUNDS } from '../games/sports/volley';
import { WOOD_ROUNDS } from '../games/woodpile/woodpile';
import { BARREL_STAR_TIMES, ROUNDS_STAR_TIMES, SEEK_ROUNDS, SEEK_STAR_TIMES } from '../hub/missions';
import { challenge } from './activities';
import { rideForRace } from './rides';

/** What one, two and three stars take. */
export type Goals = [string, string, string];

const seconds = (s: number) => (s < 60 ? `${s} seconds` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
const within = (s: number) => `In ${seconds(s)} or less`;
const giveAway = (n: number) => (n === 0 ? 'Win without giving away a point' : `Win, giving away ${n} at most`);

/** The star goals of a challenge, read from the same numbers the games score by. */
export function starGoals(id: string): Goals {
  const find = <T extends { id: string }>(rounds: readonly T[]): T => rounds.find((r) => r.id === id)!;
  const { game } = challenge(id);
  switch (game) {
    case 'kitten': {
      const l = find(LEVELS);
      return [`${l.required} cats in the corral`, within(l.starTimes[1]), within(l.starTimes[0])];
    }
    case 'mower': {
      const l = find(MOW_LEVELS);
      return ['Mow past the line', within(l.starTimes[1]), within(l.starTimes[0])];
    }
    case 'woodpile': {
      const [two, three] = find(WOOD_ROUNDS).quality;
      return ['Stack the whole pile', `${Math.round(two * 100)}% neat`, `${Math.round(three * 100)}% neat`];
    }
    case 'rounds':
      return ['All six chores', within(ROUNDS_STAR_TIMES[1]), within(ROUNDS_STAR_TIMES[0])];
    case 'hunt':
      return ['Open the lockbox', 'With two hints or fewer', 'With no hints'];
    case 'putt': {
      const par = find(PUTT_ROUNDS).holes.reduce((n, h) => n + h.par, 0);
      return ['Finish all three holes', `${par + 1} strokes or fewer`, `${par - 1} strokes or fewer`];
    }
    case 'puzzle': {
      const par = find(PUZZLE_ROUNDS).boards.reduce((n, b) => n + (b.kind === 'hay' ? b.par : pipePar(buildPipes(b))), 0);
      return ['Solve all three', `${twoStarMoves(par)} moves or fewer`, `${par} moves or fewer`];
    }
    case 'race': {
      const [three, two] = rideForRace(id).starTimes;
      return ['Finish two laps', within(two), `Win, in ${seconds(three)} or less`];
    }
    case 'barrels':
      return ['Finish the pattern', within(BARREL_STAR_TIMES[1]), within(BARREL_STAR_TIMES[0])];
    case 'seek':
      return [`Find them ${SEEK_ROUNDS} times`, within(SEEK_STAR_TIMES[1]), within(SEEK_STAR_TIMES[0])];
    case 'hoops': {
      const r = find(HOOPS_ROUNDS);
      return r.stars.map((n) => `${n} ${r.mode === 'clock' ? 'points' : 'baskets'}`) as Goals;
    }
    case 'passing':
      return find(PASSING_ROUNDS).stars.map((n) => `${n} catches`) as Goals;
    case 'volley': {
      const { allow } = find(VOLLEY_ROUNDS);
      return ['Win the game', giveAway(allow[1]), giveAway(allow[0])];
    }
    case 'batting': {
      const r = find(BATTING_ROUNDS);
      return r.stars.map((n) => `${n} ${r.derby ? 'home runs' : 'bases'}`) as Goals;
    }
    case 'fishing':
      return find(FISHING_ROUNDS).stars.map((oz) => `${weight(oz)} of fish`) as Goals;
  }
}
