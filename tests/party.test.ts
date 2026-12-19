import { describe, expect, it } from 'vitest';
import { joinRounds, PuttParty } from '../src/games/putt/party';
import { MAX_STROKES, PUTT_ROUNDS } from '../src/games/putt/putt';

const DT = 1 / 60;
const GREEN = PUTT_ROUNDS[0];

/**
 * Takes the phone and plays the current player's go in exactly `strokes` putts: little nudges
 * off the tee, then a tap-in from beside the cup. Past the limit, they never hole out.
 */
function takeTurn(p: PuttParty, strokes: number): void {
  expect(p.prompt?.kind).toBe('turn');
  p.acknowledge();
  for (let i = 0; i < 60 * 120 && p.prompt === null; i++) {
    const g = p.game;
    if (g.phase === 'aim') {
      if (g.strokes < strokes - 1) g.putt(1, 0, 0.05);
      else {
        g.ball.x = g.hole.cup.x;
        g.ball.y = g.hole.cup.y + 30;
        g.putt(0, -1, 0.14);
      }
    }
    p.step(DT);
  }
  expect(p.prompt).not.toBeNull();
}

/** Plays one hole for everybody, in tee order, with the strokes given per player. */
function playHole(p: PuttParty, strokesByPlayer: number[]): number[] {
  const teed: number[] = [];
  for (let n = 0; n < strokesByPlayer.length; n++) {
    teed.push(p.current);
    takeTurn(p, strokesByPlayer[p.current]);
  }
  return teed;
}

describe('a family round of Putt-Putt', () => {
  it('needs at least two players', () => {
    expect(() => new PuttParty(['jay'], GREEN)).toThrow();
    expect(() => new PuttParty(['jay', 'natalie'], GREEN)).not.toThrow();
  });

  it('calls each player up in turn and writes their strokes on the card', () => {
    const p = new PuttParty(['grandpa', 'jay', 'natalie'], GREEN);
    expect(p.prompt).toEqual({ kind: 'turn', player: 0, hole: 0, honors: false });
    takeTurn(p, 2);
    expect(p.prompt).toEqual({ kind: 'turn', player: 1, hole: 0, honors: false });
    takeTurn(p, 3);
    expect(p.prompt).toEqual({ kind: 'turn', player: 2, hole: 0, honors: false });
    takeTurn(p, 1);
    expect(p.prompt).toEqual({ kind: 'card', hole: 0, last: false });
    expect(p.card).toEqual([[2], [3], [1]]);
  });

  it('does not play on while the phone is being handed over', () => {
    const p = new PuttParty(['grandpa', 'jay'], GREEN);
    const before = p.game.clock;
    for (let i = 0; i < 120; i++) p.step(DT);
    expect(p.game.clock).toBe(before);
    expect(p.prompt?.kind).toBe('turn');
  });

  it('gives the honors to the best score on the last hole, and keeps ties in order', () => {
    const p = new PuttParty(['grandpa', 'jay', 'natalie'], GREEN);
    expect(playHole(p, [3, 1, 2])).toEqual([0, 1, 2]);
    expect(p.nextOrder()).toEqual([1, 2, 0]);
    p.acknowledge();
    expect(p.prompt).toEqual({ kind: 'turn', player: 1, hole: 1, honors: true });
    // Jay and Natalie tie this one: Jay stays ahead of her on the next tee.
    expect(playHole(p, [2, 3, 3])).toEqual([1, 2, 0]);
    expect(p.nextOrder()).toEqual([0, 1, 2]);
  });

  it('keeps the totals and knows who is leading, alone or level', () => {
    const p = new PuttParty(['grandpa', 'jay', 'natalie'], GREEN);
    playHole(p, [2, 3, 2]);
    expect([0, 1, 2].map((i) => p.total(i))).toEqual([2, 3, 2]);
    expect(p.leaders()).toEqual([0, 2]);
    p.acknowledge();
    playHole(p, [4, 2, 3]);
    expect([0, 1, 2].map((i) => p.total(i))).toEqual([6, 5, 5]);
    expect(p.leaders()).toEqual([1, 2]);
  });

  it('picks up at the stroke limit and moves on', () => {
    const p = new PuttParty(['grandpa', 'jay'], GREEN);
    takeTurn(p, MAX_STROKES + 5);
    expect(p.card[0]).toEqual([MAX_STROKES]);
    expect(p.prompt).toEqual({ kind: 'turn', player: 1, hole: 0, honors: false });
  });

  it('finishes after the last card and starts clean on a rematch', () => {
    const p = new PuttParty(['grandpa', 'jay'], GREEN);
    for (let h = 0; h < GREEN.holes.length; h++) {
      playHole(p, [2, 3]);
      expect(p.prompt).toEqual({ kind: 'card', hole: h, last: h === GREEN.holes.length - 1 });
      if (h < GREEN.holes.length - 1) p.acknowledge();
    }
    expect(p.finished).toBe(false);
    expect(p.leaders()).toEqual([0]);
    p.acknowledge();
    expect(p.finished).toBe(true);
    expect(p.prompt).toBeNull();
    // Nothing moves once the round is over.
    const clock = p.game.clock;
    p.step(DT);
    expect(p.game.clock).toBe(clock);

    p.reset();
    expect(p.finished).toBe(false);
    expect(p.card).toEqual([[], []]);
    expect(p.order).toEqual([0, 1]);
    expect(p.prompt).toEqual({ kind: 'turn', player: 0, hole: 0, honors: false });
  });

  it('joins both courses into one six-hole round', () => {
    const six = joinRounds('putt-all', 'The Full Six', PUTT_ROUNDS);
    expect(six.holes.map((h) => h.name)).toEqual(PUTT_ROUNDS.flatMap((r) => r.holes.map((h) => h.name)));
    expect(six.holes).toHaveLength(6);
    const p = new PuttParty(['megan', 'jason'], six);
    expect(p.holes).toHaveLength(6);
  });
});
