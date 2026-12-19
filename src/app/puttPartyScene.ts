import { FAMILY, type FamilyId } from '../content/cast';
import { PuttParty } from '../games/putt/party';
import type { PuttEvent, PuttGame, PuttRound } from '../games/putt/putt';
import { PuttView } from '../games/putt/puttView';
import { ICONS } from './dom';
import type { GameScene, SceneContext, SceneResult } from './scene';

/**
 * A family round of Putt-Putt: one phone passed around, everyone plays each hole. The app shows
 * the hand-over card and the scorecard (see `party.prompt`); this scene does the putting.
 */
export class PuttPartyScene implements GameScene {
  /** Family rounds are free play: they never touch the solo stars. This is only where you come back to. */
  readonly challenge = 'putt-1';
  readonly party: PuttParty<FamilyId>;
  readonly view: PuttView;
  /** The winner's tally has been written for this round (so it is counted once). */
  recorded = false;
  private aim: { dx: number; dy: number; power: number } | null = null;
  private shown: PuttGame | null = null;

  constructor(
    private readonly ctx: SceneContext,
    players: FamilyId[],
    readonly round: PuttRound,
  ) {
    this.party = new PuttParty(players, round);
    this.view = new PuttView(ctx.canvas, this.party.game);
  }

  /** Whose go it is. */
  get player(): FamilyId {
    return this.party.players[this.party.current];
  }

  enter(look: Parameters<GameScene['enter']>[0]): void {
    const c = this.ctx;
    c.controls.enabled = true;
    c.controls.tapMode = false;
    c.controls.keyMap = {};
    this.view.insetTop = look.insetTop;
    this.restart();
  }

  exit(): void {
    this.ctx.hint.set(null);
  }

  restart(): void {
    this.party.reset();
    this.recorded = false;
    this.aim = null;
    this.ctx.controls.moved = false;
    this.sync();
  }

  resize(w: number, h: number, dpr: number, insetTop: number): void {
    this.view.insetTop = insetTop;
    this.view.resize(w, h, dpr);
  }

  /** Point the view and the HUD at whoever is putting now. */
  private sync(): void {
    const p = this.party;
    if (this.shown === p.game) return;
    this.shown = p.game;
    this.view.game = p.game;
    this.view.putter = this.player;
    this.view.holeNumber = p.hole + 1;
    this.ctx.hud.configure({ icon: ICONS.flag, required: `/${p.holes.length}`, label: `par\u00a0${p.holes[p.hole].par}` });
  }

  step(dt: number): void {
    const p = this.party;
    if (p.prompt || p.finished) {
      this.aim = null;
      this.view.aim = null;
      return;
    }
    const g = p.game;
    const s = this.ctx.controls.stick();
    const mag = Math.hypot(s.x, s.y);
    const ready = g.phase === 'aim' || g.phase === 'intro';
    if (ready && mag > 0.08) {
      // Pull back like a slingshot: the ball goes the other way.
      this.aim = { dx: -s.x, dy: -s.y, power: Math.min(1, mag) };
    } else if (this.aim && mag === 0) {
      if (ready && this.aim.power > 0.12) g.putt(this.aim.dx, this.aim.dy, this.aim.power);
      this.aim = null;
    }
    this.view.aim = this.aim;
    const who = FAMILY[this.player].name;
    p.step(dt);
    for (const e of g.drainEvents()) this.handle(e, who);
    this.sync();
  }

  private handle(e: PuttEvent, who: string): void {
    const { sfx, toast, hud } = this.ctx;
    this.view.handleEvent(e);
    switch (e.type) {
      case 'putt':
        sfx.tick();
        break;
      case 'bump':
        if (e.speed > 60) sfx.clunk();
        if (e.what === 'donkey' && e.speed > 60) toast.show('<b>Chewy has the right of way.</b>Wait for him to amble past.', 2.4);
        break;
      case 'lip':
        sfx.denied();
        break;
      case 'sink':
        if (e.strokes === 1) {
          sfx.victory();
          toast.show(`<b>Hole in one, ${who}!</b>Nobody in this room will hear the end of it.`, 2.6);
        } else sfx.collect();
        hud.bump();
        break;
      case 'pickup':
        sfx.oops();
        toast.show(`<b>Pick it up, ${who}.</b>Seven is the limit. House rules.`, 2.6);
        break;
      case 'done':
        break;
    }
  }

  frame(dt: number, _alpha: number, paused: boolean): void {
    const p = this.party;
    const g = p.game;
    const { hud, hint } = this.ctx;
    if (!paused) {
      hud.setCount(String(p.hole + 1));
      hud.setTime(FAMILY[this.player].name);
      hud.setScore(g.strokes === 1 ? '1 stroke' : `${g.strokes} strokes`);
      // Everyone gets the reminder on their first go.
      const firstGo = p.hole === 0 && !g.card.length && g.strokes === 0;
      hint.set(firstGo && !p.prompt ? '<em>Pull back</em> anywhere, then <em>let go</em> to putt. Pull further for more power.' : null);
    }
    this.view.update(paused ? 0 : dt);
    this.view.render();
  }

  /** The app runs the scorecard itself, so the usual results screen never opens. */
  isComplete(): boolean {
    return false;
  }

  result(): SceneResult {
    return { stars: 0, score: 0, title: '', sub: '', lines: [], finished: true };
  }

  pauseText(): string {
    const p = this.party;
    return `Family round · hole ${p.hole + 1} of ${p.holes.length} · ${FAMILY[this.player].name} is putting`;
  }
}
