import { companion, onlooker } from '../content/activities';
import type { FamilyId, HatKind } from '../content/cast';
import { HitStop, HOLD } from '../core/hitStop';
import { BattingGame, type BattingEvent, type BattingRound } from '../games/sports/batting';
import { BattingView } from '../games/sports/battingView';
import { ICONS } from './dom';
import type { GameScene, SceneContext, SceneResult } from './scene';

/** Batting Practice: in the arena with Dad and Jay. One pitches, one is in the field, you swing. */
export class BattingScene implements GameScene {
  readonly challenge: string;
  readonly game: BattingGame;
  readonly view: BattingView;
  private readonly pitcher: FamilyId;
  private taps = 0;
  private swings = 0;
  private whiffs = 0;
  private toldHomer = false;
  private readonly hold = new HitStop();

  constructor(
    private readonly ctx: SceneContext,
    readonly round: BattingRound,
    who: FamilyId,
    hat?: HatKind,
  ) {
    this.challenge = round.id;
    this.game = new BattingGame(round);
    this.view = new BattingView(ctx.canvas, this.game);
    this.pitcher = companion(round.id, who);
    this.view.batter = who;
    this.view.pitcher = this.pitcher;
    this.view.fielder = onlooker(round.id, who);
    this.view.hat = hat;
  }

  enter(look: Parameters<GameScene['enter']>[0]): void {
    const c = this.ctx;
    c.hud.configure({ icon: ICONS.bat, required: `/${this.round.pitches}`, label: 'pitch' });
    c.controls.enabled = false;
    c.controls.tapMode = true;
    c.controls.keyMap = {};
    c.controls.onTap = () => this.taps++;
    this.view.insetTop = look.insetTop;
    this.restart();
  }

  exit(): void {
    this.ctx.controls.tapMode = false;
    this.ctx.controls.onTap = () => {};
    this.ctx.hint.set(null);
  }

  restart(): void {
    // A new order every go, so it is the skill that gets learned.
    this.game.reset(1 + Math.floor(Math.random() * 1e9));
    this.view.reset();
    this.taps = this.swings = this.whiffs = 0;
    this.toldHomer = false;
    this.hold.clear();
  }

  resize(w: number, h: number, dpr: number, insetTop: number): void {
    this.view.insetTop = insetTop;
    this.view.resize(w, h, dpr);
  }

  step(dt: number): void {
    const g = this.game;
    if (this.hold.step(dt)) return;
    if (this.taps > 0) {
      this.taps = 0;
      g.swing();
    }
    g.step(dt);
    for (const e of g.drainEvents()) this.handle(e);
  }

  private handle(e: BattingEvent): void {
    const { sfx, toast, hud } = this.ctx;
    this.view.handleEvent(e);
    switch (e.type) {
      case 'swing':
        this.swings++;
        break;
      case 'outcome':
        if (e.grade === 'miss' || e.grade === 'take') {
          sfx.thud();
          if (e.grade === 'miss') this.whiffs++;
        } else {
          // The crack of the bat: sharper the better it was hit.
          sfx.chop(e.bases >= 3 ? 1 : e.bases > 0 ? 0.6 : 0.3);
          if (e.bases >= 3) this.hold.start(e.grade === 'homer' ? HOLD.homer : HOLD.triple);
          if (e.bases > 0) {
            hud.bump();
            this.whiffs = 0;
          }
        }
        if (e.grade === 'homer') {
          sfx.collect();
          if (!this.toldHomer) toast.show('<b>Over the fence!</b>Somebody is going to have to go and find that one.', 2.6);
          this.toldHomer = true;
        }
        break;
      case 'done':
        sfx.victory();
        break;
      default:
        break;
    }
  }

  frame(dt: number, _alpha: number, paused: boolean): void {
    const g = this.game;
    const { hud, hint } = this.ctx;
    if (!paused) {
      hud.setCount(String(Math.min(this.round.pitches, g.pitch + 1)));
      hud.setTime(this.round.derby ? `${g.homers} ${g.homers === 1 ? 'homer' : 'homers'}` : `${g.bases} ${g.bases === 1 ? 'base' : 'bases'}`);
      hud.setScore('');
      let h: string | null = null;
      if (this.swings === 0) h = '<em>Tap</em> to swing just as the ball reaches the chalk ring.';
      else if (this.whiffs >= 2) h = 'Watch the <em>ball</em>, not the arm. The slow ones take their time.';
      else if (this.round.derby && g.pitch < 2) h = 'Only the ones <em>over the fence</em> count this time.';
      hint.set(g.phase === 'complete' ? null : h);
    }
    this.view.update(paused || this.hold.holding ? 0 : dt);
    this.view.render();
  }

  isComplete(): boolean {
    return this.game.phase === 'complete';
  }

  result(): SceneResult {
    const r = this.game.result!;
    const n = this.round.pitches;
    return {
      stars: r.stars,
      score: r.score,
      title: r.stars === 3 ? 'Slugger!' : r.stars > 0 ? 'Good hitting!' : 'Practice over',
      sub: this.round.derby ? `${this.round.name}: ${r.homers} over the fence from ${n} pitches.` : `${this.round.name}: ${r.bases} ${r.bases === 1 ? 'base' : 'bases'} from ${n} pitches.`,
      lines: r.lines,
      finished: r.stars > 0,
    };
  }

  pauseText(): string {
    const g = this.game;
    return `Pitch ${Math.min(this.round.pitches, g.pitch + 1)} of ${this.round.pitches} · ${this.round.derby ? `${g.homers} over the fence` : `${g.bases} bases`}`;
  }
}
