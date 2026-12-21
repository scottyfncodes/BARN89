import { describe, expect, it } from 'vitest';
import { ALL_CHALLENGES, isUnlocked, MAX_STARS, nextWheels, REWARDS, rewardUnlocked, rideUnlocked, setWheels, totalStars, unlockedRewards, wheelsFor, wheelsOn } from '../src/content/activities';
import { cleanName, NAMEABLE, NAMED_BY_FAMILY, nameFor } from '../src/content/names';
import { freshSave, normalize, SaveStore, type Storage } from '../src/core/save';

class MemStorage implements Storage {
  data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
}

describe('saving progress', () => {
  it('round-trips through storage', () => {
    const mem = new MemStorage();
    const a = new SaveStore(mem);
    a.record('mower-1', 2, 1234);
    a.addTo('ornaments', 'orn-barn');
    a.data.explorer = 'grandpa';
    a.save();
    const b = new SaveStore(mem);
    expect(b.data.stars['mower-1']).toBe(2);
    expect(b.data.best['mower-1']).toBe(1234);
    expect(b.data.ornaments).toEqual(['orn-barn']);
    expect(b.data.explorer).toBe('grandpa');
  });

  it('keeps the best stars and score, not the latest', () => {
    const s = new SaveStore(new MemStorage());
    s.record('kitten-1', 3, 900);
    const r = s.record('kitten-1', 1, 500);
    expect(r.newStars).toBe(false);
    expect(s.data.stars['kitten-1']).toBe(3);
    expect(s.data.best['kitten-1']).toBe(900);
  });

  it('survives corrupt or missing storage', () => {
    const mem = new MemStorage();
    mem.setItem('barn89.save.v1', '{not json');
    expect(new SaveStore(mem).data).toEqual(freshSave());
    const none = new SaveStore(null);
    expect(none.persistent).toBe(false);
    none.record('woodpile-1', 2, 10);
    expect(none.data.stars['woodpile-1']).toBe(2);
  });

  it('normalizes odd values from older saves', () => {
    const s = normalize({ explorer: 'mystery', stars: { 'kitten-1': 'lots', 'mower-1': 2 }, ornaments: [1, 'orn-barn'], cosmetics: { hat: 'santa' } });
    expect(s.explorer).toBe('natalie');
    expect(s.stars).toEqual({ 'mower-1': 2 });
    expect(s.ornaments).toEqual(['orn-barn']);
    expect(s.cosmetics.hat).toBe('santa');
    expect(s.cosmetics.mower).toBe('red');
  });
});

describe('Christmas presents and the music switch', () => {
  it('old saves get music on, no presents opened, and bandanas ready to wear', () => {
    const s = normalize({ sound: false });
    expect(s.music).toBe(true);
    expect(s.presents).toEqual([]);
    expect(s.cosmetics.bandanas).toBe(true);
    expect(normalize({ music: false, cosmetics: { bandanas: false } }).music).toBe(false);
    expect(normalize({ cosmetics: { bandanas: false } }).cosmetics.bandanas).toBe(false);
  });

  it('only the family can have opened a present, and only once each', () => {
    expect(normalize({ presents: ['jay', 'jay', 'axle', 7, 'grandpa'] }).presents).toEqual(['jay', 'grandpa']);
    const mem = new MemStorage();
    const a = new SaveStore(mem);
    a.addTo('presents', 'natalie');
    a.addTo('presents', 'natalie');
    a.data.music = false;
    a.save();
    const b = new SaveStore(mem);
    expect(b.data.presents).toEqual(['natalie']);
    expect(b.data.music).toBe(false);
  });

  it('the bandanas show up in Rewards once the first present is open', () => {
    const r = REWARDS.find((x) => x.id === 'bandanas')!;
    const s = freshSave();
    expect(rewardUnlocked(s, r)).toBe(false);
    s.presents.push('megan');
    expect(rewardUnlocked(s, r)).toBe(true);
  });
});

describe('animal names', () => {
  it('keeps clean names for animals that can be renamed, and nothing else', () => {
    const s = normalize({ names: { biscuit: '  Sir   Biscuit  ', pip: 'Tiny<script>', annie: 'Bob', yoda: 'Baby', nobody: 'X', pepper: 42, mochi: 'Mochi' } });
    expect(s.names).toEqual({ biscuit: 'Sir Biscuit', pip: 'Tinyscript' });
  });

  it('caps names at fourteen characters and falls back to the default', () => {
    expect(cleanName('Supercalifragilistic')).toBe('Supercalifragi');
    expect(cleanName('<>')).toBe('');
    expect(nameFor({}, 'peanut')).toBe('Bandit');
    expect(nameFor({}, 'pip')).toBe('Piper');
    expect(nameFor({ peanut: 'Bean' }, 'peanut')).toBe('Bean');
  });

  it('lists the barn cats and the chihuahuas, but never the dogs or donkeys', () => {
    const ids = NAMEABLE.map((a) => a.id);
    expect(ids).toHaveLength(10);
    for (const locked of ['annie', 'axle', 'yoda', 'chewy']) expect(ids).not.toContain(locked);
    expect(NAMED_BY_FAMILY.map((a) => a.name).sort()).toEqual(['Annie', 'Axle', 'Chewy', 'Yoda']);
  });

  it('round-trips through storage', () => {
    const mem = new MemStorage();
    const a = new SaveStore(mem);
    a.data.names.tater = 'Tot';
    a.save();
    expect(new SaveStore(mem).data.names).toEqual({ tater: 'Tot' });
  });
});

describe('progression', () => {
  it('unlocks the next challenge after one star', () => {
    const s = freshSave();
    expect(isUnlocked(s, 'mower-1')).toBe(true);
    expect(isUnlocked(s, 'mower-2')).toBe(false);
    s.stars['mower-1'] = 1;
    expect(isUnlocked(s, 'mower-2')).toBe(true);
    expect(isUnlocked(s, 'mower-3')).toBe(false);
  });

  it('keeps family round wins for the family only', () => {
    expect(freshSave().familyWins).toEqual({});
    const s = normalize({ familyWins: { grandpa: 3, jay: 1, stranger: 9, megan: 0, natalie: -2, jason: 'lots' } });
    expect(s.familyWins).toEqual({ grandpa: 3, jay: 1 });
    // Saves from before family rounds existed just start an empty tally.
    expect(normalize({ explorer: 'jay' }).familyWins).toEqual({});
  });

  it('counts stars across every challenge', () => {
    const s = freshSave();
    for (const c of ALL_CHALLENGES) s.stars[c.id] = 3;
    expect(totalStars(s)).toBe(MAX_STARS);
    // Every star reward, plus every ride (earned in their owners' games, or theirs from the start) and the kids' bicycles.
    expect(unlockedRewards(s).size).toBe(REWARDS.filter((r) => r.stars !== undefined || r.how === 'ride' || r.how === 'bike').length);
  });

  it('gives secret rewards for petting every cat and finishing the hunt', () => {
    const s = freshSave();
    const beanie = REWARDS.find((r) => r.id === 'hat-beanie')!;
    const bulbs = REWARDS.find((r) => r.id === 'bulbs')!;
    expect(rewardUnlocked(s, beanie)).toBe(false);
    s.pets = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    expect(rewardUnlocked(s, beanie)).toBe(true);
    s.hunt.done = true;
    expect(rewardUnlocked(s, bulbs)).toBe(true);
  });

  it("unlocks Natalie's e-scooter with stars in Kitten Cowgirl", () => {
    const s = freshSave();
    const scooter = REWARDS.find((r) => r.id === 'scooter')!;
    s.stars['mower-1'] = 3;
    s.stars['woodpile-1'] = 3;
    expect(rewardUnlocked(s, scooter)).toBe(false);
    s.stars['kitten-1'] = 2;
    expect(rewardUnlocked(s, scooter)).toBe(false);
    s.stars['kitten-2'] = 1;
    expect(rewardUnlocked(s, scooter)).toBe(true);
  });

  it('every star-gated reward is reachable', () => {
    for (const r of REWARDS) if (r.stars !== undefined) expect(r.stars, r.id).toBeLessThanOrEqual(MAX_STARS);
  });
});

describe('rides and races', () => {
  it('each race opens up along with its ride', () => {
    const s = freshSave();
    for (const id of ['race-1', 'race-2', 'race-3', 'race-4']) expect(isUnlocked(s, id)).toBe(false);
    // Grandpa's golf cart is his from the start, so its race is open from the start too.
    expect(isUnlocked(s, 'race-5')).toBe(true);
    s.stars['kitten-1'] = 3;
    expect(isUnlocked(s, 'race-1')).toBe(true);
    expect(isUnlocked(s, 'race-2')).toBe(false);
    // Jay's monster truck: three stars in Yard Boss.
    s.stars['mower-1'] = 2;
    s.stars['mower-2'] = 1;
    expect(isUnlocked(s, 'race-2')).toBe(true);
    // Megan's riding mower: two stars in Morning Rounds.
    s.stars['rounds-1'] = 1;
    expect(isUnlocked(s, 'race-3')).toBe(false);
    s.stars['rounds-1'] = 2;
    expect(isUnlocked(s, 'race-3')).toBe(true);
    // Jason's dirt bike: three stars in Woodpile.
    s.stars['woodpile-1'] = 3;
    expect(isUnlocked(s, 'race-4')).toBe(true);
    for (const id of ['truck', 'rider', 'dirtbike', 'golfcart']) expect(rewardUnlocked(s, REWARDS.find((r) => r.id === id)!), id).toBe(true);
  });

  it("carries an old hunt's reading glasses over to Grandpa's truck keys", () => {
    expect(normalize({ hunt: { found: ['glasses', 'watch'], done: false } }).hunt.found).toEqual(['keys', 'watch']);
  });

  it("Grandpa's golf cart and the kids' bicycles are theirs from the start", () => {
    const s = freshSave();
    for (const id of ['golfcart', 'bike-natalie', 'bike-jay']) expect(rewardUnlocked(s, REWARDS.find((r) => r.id === id)!), id).toBe(true);
    expect(rideUnlocked(s, 'golfcart')).toBe(true);
    expect(rideUnlocked(s, 'scooter')).toBe(false);
    expect(wheelsFor(s, 'grandpa')).toEqual(['golfcart']);
    expect(wheelsFor(s, 'natalie')).toEqual(['bike']);
    expect(wheelsFor(s, 'jay')).toEqual(['bike']);
    // The grown-ups have nothing to ride until they earn it.
    expect(wheelsFor(s, 'megan')).toEqual([]);
    expect(wheelsFor(s, 'jason')).toEqual([]);
    s.stars['kitten-1'] = 3;
    expect(wheelsFor(s, 'natalie')).toEqual(['bike', 'scooter']);
  });

  it('one set of wheels at a time, and the button goes round them and back to walking', () => {
    const s = freshSave();
    s.stars['kitten-1'] = 3;
    expect(wheelsOn(s, 'natalie')).toBeNull();
    const seen: (string | null)[] = [];
    for (let i = 0; i < 4; i++) {
      setWheels(s, 'natalie', nextWheels(s, 'natalie'));
      seen.push(wheelsOn(s, 'natalie'));
      expect(Number(s.cosmetics.scooter) + Number(s.cosmetics.bikes.includes('natalie'))).toBeLessThanOrEqual(1);
    }
    expect(seen).toEqual(['bike', 'scooter', null, 'bike']);
    // Her brother's bicycle is his own business.
    setWheels(s, 'jay', 'bike');
    expect(wheelsOn(s, 'jay')).toBe('bike');
    expect(wheelsOn(s, 'natalie')).toBe('bike');
    setWheels(s, 'natalie', 'scooter');
    expect(s.cosmetics.bikes).toEqual(['jay']);
    setWheels(s, 'natalie', 'bike');
    expect(s.cosmetics.scooter).toBe(false);
    expect(s.cosmetics.bikes.sort()).toEqual(['jay', 'natalie']);
    setWheels(s, 'jay', null);
    expect(s.cosmetics.bikes).toEqual(['natalie']);
    // Nobody rides what they have not got.
    setWheels(s, 'megan', 'bike');
    expect(wheelsOn(s, 'megan')).toBeNull();
    expect(nextWheels(s, 'megan')).toBeNull();
  });

  it('a ride left on in a save that has not earned it stays in the shed', () => {
    const s = normalize({ cosmetics: { truck: true, bikes: ['jay'] } });
    expect(wheelsOn(s, 'jay')).toBe('bike');
    const t = normalize({ cosmetics: { truck: true } });
    expect(wheelsOn(t, 'jay')).toBeNull();
  });

  it('keeps only real family in the saved bicycles', () => {
    expect(freshSave().cosmetics.bikes).toEqual([]);
    expect(normalize({ cosmetics: { bikes: ['jay', 'jay', 'stranger', 7, 'natalie'] } }).cosmetics.bikes).toEqual(['jay', 'natalie']);
    expect(normalize({ cosmetics: { bikes: 'jay' } }).cosmetics.bikes).toEqual([]);
    // Saves from before bicycles just have none out.
    expect(normalize({ cosmetics: { scooter: true } }).cosmetics.bikes).toEqual([]);
  });

  it('old saves pick up the new ride switches, off', () => {
    const s = normalize({ cosmetics: { scooter: true } });
    expect(s.cosmetics.scooter).toBe(true);
    expect(s.cosmetics.truck).toBe(false);
    expect(s.cosmetics.dirtbike).toBe(false);
    expect(s.cosmetics.golfcart).toBe(false);
  });
});

describe('treehouse and creek treasures in the save', () => {
  it('old saves get an empty shelf and the treehouse as the kids first left it', () => {
    const s = normalize({ explorer: 'jay', stars: { 'mower-1': 2 } });
    expect(s.treasures).toEqual([]);
    expect(s.treehouse).toEqual({ pennant: 0, rug: 0, sign: 0, lantern: true, secrets: [] });
    expect(s.stars['mower-1']).toBe(2);
  });

  it('keeps a picked look, and cleans up anything odd', () => {
    const s = normalize({ treasures: ['marble', 'marble', 4, 'geode'], treehouse: { pennant: 2, rug: -1, sign: 1.5, lantern: false, secrets: ['tin', 'tin', 7] } });
    expect(s.treasures).toEqual(['marble', 'geode']);
    expect(s.treehouse).toEqual({ pennant: 2, rug: 0, sign: 0, lantern: false, secrets: ['tin'] });
  });

  it('round-trips the shelf and the look', () => {
    const mem = new MemStorage();
    const a = new SaveStore(mem);
    expect(a.addTo('treasures', 'arrowhead')).toBe(true);
    expect(a.addTo('treasures', 'arrowhead')).toBe(false);
    a.data.treehouse.sign = 3;
    a.save();
    const b = new SaveStore(mem);
    expect(b.data.treasures).toEqual(['arrowhead']);
    expect(b.data.treehouse.sign).toBe(3);
  });
});
