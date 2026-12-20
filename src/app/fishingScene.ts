import type { FamilyId, HatKind } from '../content/cast';
import { FishingGame, weight, type FishingEvent, type FishingRound } from '../games/fishing/fishing';
import { FishingView } from '../games/fishing/fishingView';
import { partner } from '../games/sports/draw';
import { ICONS } from './dom';
import type { GameScene, SceneContext, SceneResult } from './scene';

/** Fishing at the creek hole with Grandpa: put the worm where the fish are, hook them, and get them in. */
export class FishingScene implements GameScene {
  readonly challenge: string;
  readonly game: FishingGame;
  readonly view: FishingView;
  private casts = 0;
  private bites = 0;
  private fights = 0;
  private pulled = 0;
  private stolen = 0;
  private toldBoot = false;
  private toldTurtle = false;

  constructor(
    private readonly ctx: SceneContext,
    readonly round: FishingRound,
    who: FamilyId,
    hat?: HatKind,
  ) {
    this.challenge = round.id;
    this.game = new FishingGame(round);
    this.view = new FishingView(ctx.canvas, this.game);
    this.view.angler = who;
    this.view.partner = partner('grandpa', who, 'jay');
    this.view.hat = hat;
  }

  enter(look: Parameters<GameScene['enter']>[0]): void {
    const c = this.ctx;
    c.hud.configure({ icon: ICONS.fish, required: '', label: 'worms' });
    c.controls.enabled = false;
    c.controls.tapMode = false;
    c.controls.keyMap = {};
    c.controls.pointerMode = true;
    c.controls.onPointer = (kind, x, y) => {
      if (kind === 'down') {
        const p = this.view.toWater(x, y);
        this.game.press(p.x, p.d);
      } else if (kind === 'up') this.game.release();
    };
    this.view.insetTop = look.insetTop;
    this.restart();
  }

  exit(): void {
    this.ctx.controls.pointerMode = false;
    this.ctx.controls.onPointer = () => {};
    this.ctx.hint.set(null);
  }

  restart(): void {
    this.game.reset();
    this.view.reset();
    this.casts = this.bites = this.fights = this.pulled = this.stolen = 0;
  }

  resize(w: number, h: number, dpr: number, insetTop: number): void {
    this.view.insetTop = insetTop;
    this.view.resize(w, h, dpr);
  }

  step(dt: number): void {
    this.game.step(dt);
    for (const e of this.game.drainEvents()) this.handle(e);
  }

  private handle(e: FishingEvent): void {
    const { sfx, toast, hud } = this.ctx;
    this.view.handleEvent(e);
    switch (e.type) {
      case 'cast':
        this.casts++;
        break;
      case 'splash':
        sfx.splash();
        if (this.view.turtleStartled && !this.toldTurtle) {
          this.toldTurtle = true;
          toast.show('<b>Plop.</b>The turtle was enjoying that log.', 2.6);
        }
        break;
      case 'nibble':
        sfx.tick();
        break;
      case 'bite':
        this.bites++;
        sfx.clunk();
        break;
      case 'pulled':
        this.pulled++;
        break;
      case 'hook':
        if (e.species !== 'boot') {
          this.fights++;
          sfx.chop(0.6);
        }
        break;
      case 'surge':
        sfx.thud();
        break;
      case 'lost':
        if (e.why === 'stolen') this.stolen++;
        sfx.oops();
        break;
      case 'landed':
        sfx.splash();
        if (e.catch.kept) {
          sfx.collect();
          hud.bump();
        } else if (e.catch.species === 'boot' && !this.toldBoot) {
          this.toldBoot = true;
          toast.show('<b>A boot.</b>Nobody is owning up to it.', 2.6);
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
      hud.setCount(String(g.worms));
      hud.setLabel(g.worms === 1 ? 'worm' : 'worms');
      hud.setTime(weight(g.ounces));
      hud.setScore('');
      let h: string | null = null;
      if (this.casts === 0) h = this.round.keeper ? 'Only fish over <em>a pound</em> count. Tap deep, under the little ones.' : '<em>Tap the water</em> where you want the worm. The big fish are deeper.';
      else if (g.phase === 'fight' && this.fights <= 2) h = '<em>Hold</em> to reel. <em>Let go</em> when it runs, before the needle reaches red.';
      else if (this.bites === 0) h = 'A twitch is a nibble. Tap when the bobber goes <em>under</em>.';
      else if (this.pulled >= 2 && this.fights === 0) h = 'A tap moves the worm. Leave it be until the bobber goes <em>under</em>.';
      else if (this.stolen >= 2 && this.fights === 0) h = 'Tap the moment the bobber <em>disappears</em>.';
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
    return {
      stars: r.stars,
      score: r.score,
      title: r.stars === 3 ? 'What a stringer!' : r.stars > 0 ? 'Good fishing!' : 'Out of worms',
      sub: r.ounces > 0 ? `${this.round.name}: ${weight(r.ounces)} on the stringer.` : `${this.round.name}: nothing on the stringer this time.`,
      lines: r.lines,
      finished: r.stars > 0,
    };
  }

  pauseText(): string {
    const g = this.game;
    return `${g.worms} ${g.worms === 1 ? 'worm' : 'worms'} left · ${weight(g.ounces)} on the stringer`;
  }
}
