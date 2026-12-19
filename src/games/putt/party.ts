import { PuttGame, type PuttHole, type PuttRound } from './putt';

/**
 * A family round of Putt-Putt on one phone. Everyone plays each hole in turn, the phone goes
 * round the room, and the fewest strokes wins. Each go at a hole is an ordinary one-hole
 * PuttGame, so the putting itself is exactly the solo game (and the animals cross at the same
 * moments for everybody).
 */

/** What the players need to see before play carries on. */
export type PartyPrompt =
  /** Hand the phone over: it's this player's go at this hole. */
  | { kind: 'turn'; player: number; hole: number; honors: boolean }
  /** Everyone has finished a hole (or the round, when `last`): show the scorecard. */
  | { kind: 'card'; hole: number; last: boolean };

/** How long the ball sits in the cup before the next player is called up. */
const SETTLE = 1.2;

export class PuttParty<P extends string = string> {
  /** Strokes by player (in sign-up order), then by hole. Holes not played yet are missing. */
  card: number[][] = [];
  hole = 0;
  /** Player indexes in the order they tee off on this hole. */
  order: number[] = [];
  /** Whose go it is: an index into `order`. */
  turn = 0;
  game!: PuttGame;
  prompt: PartyPrompt | null = null;
  finished = false;
  private settleT = 0;

  constructor(
    readonly players: readonly P[],
    readonly round: PuttRound,
  ) {
    if (players.length < 2) throw new Error('A family round needs at least two players');
    this.reset();
  }

  get holes(): PuttHole[] {
    return this.round.holes;
  }

  /** The player whose go it is (an index into `players`). */
  get current(): number {
    return this.order[this.turn];
  }

  reset(): void {
    this.card = this.players.map(() => []);
    this.hole = 0;
    this.order = this.players.map((_, i) => i);
    this.finished = false;
    this.startTurn(0);
  }

  private startTurn(turn: number): void {
    this.turn = turn;
    this.settleT = 0;
    this.game = new PuttGame({ id: this.round.id, name: this.round.name, holes: [this.holes[this.hole]] });
    this.prompt = { kind: 'turn', player: this.current, hole: this.hole, honors: turn === 0 && this.hole > 0 };
  }

  step(dt: number): void {
    if (this.prompt || this.finished) return;
    const g = this.game;
    g.step(dt);
    if (!g.card.length) return;
    // Holed out (or picked up at the stroke limit). Let it sit a moment, then call the next player.
    this.settleT += dt;
    if (this.settleT < SETTLE) return;
    this.card[this.current][this.hole] = g.card[0];
    if (this.turn + 1 < this.order.length) this.startTurn(this.turn + 1);
    else this.prompt = { kind: 'card', hole: this.hole, last: this.hole + 1 >= this.holes.length };
  }

  /** The players have seen the prompt (taken the phone, read the card). */
  acknowledge(): void {
    const p = this.prompt;
    if (!p) return;
    if (p.kind === 'turn') {
      this.prompt = null;
      return;
    }
    if (p.last) {
      this.prompt = null;
      this.finished = true;
      return;
    }
    this.order = this.nextOrder();
    this.hole++;
    this.startTurn(0);
  }

  /** Honors: the best score on the hole just played tees off first next; ties keep their order. */
  nextOrder(): number[] {
    const h = this.hole;
    return [...this.order].sort((a, b) => this.card[a][h] - this.card[b][h]);
  }

  /** Strokes so far for a player, over the holes they have finished. */
  total(player: number): number {
    return this.card[player].reduce((n, s) => n + (s ?? 0), 0);
  }

  /** Whoever has the fewest strokes so far: one player, or several when it's level. */
  leaders(): number[] {
    const totals = this.players.map((_, i) => this.total(i));
    const best = Math.min(...totals);
    return totals.flatMap((t, i) => (t === best ? [i] : []));
  }
}

/** One round made of several courses played back to back. */
export function joinRounds(id: string, name: string, rounds: PuttRound[]): PuttRound {
  return { id, name, holes: rounds.flatMap((r) => r.holes) };
}
