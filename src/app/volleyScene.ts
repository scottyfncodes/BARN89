import { companion, onlooker } from '../content/activities';
import { FAMILY, type FamilyId, type HatKind } from '../content/cast';
import { VolleyGame, type VolleyEvent, type VolleyRound } from '../games/sports/volley';
import { VolleyView } from '../games/sports/volleyView';
import { ICONS } from './dom';
import type { GameScene, SceneContext, SceneResult } from './scene';

/** Arena Volleyball: one against one over a net on the arena sand, Natalie or Mom on the other side. */
export class VolleyScene implements GameScene {
  readonly challenge: string;
  readonly game: VolleyGame;
  readonly view: VolleyView;
  private readonly other: FamilyId;
  private yourHits = 0;

  constructor(
    private readonly ctx: SceneContext,
    readonly round: VolleyRound,
    who: FamilyId,
    hat?: HatKind,
  ) {
    this.challenge = round.id;
    this.game = new VolleyGame(round);
    this.view = new VolleyView(ctx.canvas, this.game);
    this.other = companion(round.id, who);
    this.view.you = who;
    this.view.them = this.other;
    this.view.watching = onlooker(round.id, who);
    this.view.hat = hat;
  }

  enter(look: Parameters<GameScene['enter']>[0]): void {
    const c = this.ctx;
    c.hud.configure({ icon: ICONS.volley, required: `/${this.round.to}`, label: 'you' });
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
    // A new order every go, so it is the skill that gets learned.
    this.game.reset(1 + Math.floor(Math.random() * 1e9));
    this.view.reset();
    this.yourHits = 0;
    this.ctx.controls.moved = false;
  }

  resize(w: number, h: number, dpr: number, insetTop: number): void {
    this.view.insetTop = insetTop;
    this.view.resize(w, h, dpr);
  }

  step(dt: number): void {
    const g = this.game;
    g.step(dt, this.ctx.controls.stick().x);
    for (const e of g.drainEvents()) this.handle(e);
  }

  private handle(e: VolleyEvent): void {
    const { sfx, toast, hud } = this.ctx;
    this.view.handleEvent(e);
    switch (e.type) {
      case 'hit':
        if (e.hard) sfx.clunk();
        else sfx.thud();
        if (e.by === 'you') this.yourHits++;
        break;
      case 'serve':
        sfx.tick();
        break;
      case 'point':
        if (e.to === 'you') {
          sfx.collect();
          hud.bump();
        } else sfx.oops();
        if (e.rally >= 8) toast.show(`<b>${e.rally} hits in that rally!</b>The sand is flying.`, 2.2);
        break;
      case 'done':
        if (e.won) sfx.victory();
        break;
      default:
        break;
    }
  }

  frame(dt: number, _alpha: number, paused: boolean): void {
    const g = this.game;
    const { hud, hint } = this.ctx;
    if (!paused) {
      hud.setCount(String(g.score.you));
      hud.setTime(`${FAMILY[this.other].name} ${g.score.them}`);
      hud.setScore('');
      let h: string | null = null;
      if (this.yourHits === 0) h = '<em>Drag left and right</em> to stand on the gold mark. The bump happens by itself.';
      else if (this.yourHits < 8 && g.score.you < 2) h = 'The <em>chalk cross</em> shows where your return will land. Shift a step to move it <em>away from them</em>, or they smash it.';
      hint.set(g.phase === 'complete' ? null : h);
    }
    this.view.update(paused ? 0 : dt);
    this.view.render();
  }

  isComplete(): boolean {
    return this.game.phase === 'complete';
  }

  result(): SceneResult {
    const r = this.game.result!;
    const { you, them } = this.game.score;
    const name = FAMILY[this.other].name;
    return {
      stars: r.stars,
      score: r.score,
      title: r.won ? (them === 0 ? 'A clean sweep!' : 'You win!') : `${name} takes it`,
      sub: r.won ? `${this.round.name}: ${you} to ${them} over ${name}.` : `${this.round.name}: ${name} won ${them} to ${you}. Win the game for a star.`,
      lines: r.lines,
      finished: r.stars > 0,
    };
  }

  pauseText(): string {
    const { you, them } = this.game.score;
    return `You ${you} · ${FAMILY[this.other].name} ${them}`;
  }
}
