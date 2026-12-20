import { DOGS, FAMILY, type FamilyId, type HatKind } from '../content/cast';
import { PassingGame, type PassingEvent, type PassingRound } from '../games/sports/passing';
import { PassingView } from '../games/sports/passingView';
import { ICONS } from './dom';
import type { GameScene, SceneContext, SceneResult } from './scene';

/** Who runs routes, in the order they are asked. Whoever is throwing sits this one out. */
const RUNNERS: FamilyId[] = ['jay', 'jason', 'natalie', 'megan'];

/** Go Long: football on the old venue lawn. You throw; two of the family run routes. */
export class PassingScene implements GameScene {
  readonly challenge: string;
  readonly game: PassingGame;
  readonly view: PassingView;
  private toldDog = false;
  private misses = 0;

  constructor(
    private readonly ctx: SceneContext,
    readonly round: PassingRound,
    who: FamilyId,
    hat?: HatKind,
  ) {
    this.challenge = round.id;
    this.game = new PassingGame(round);
    this.view = new PassingView(ctx.canvas, this.game);
    const [a, b] = RUNNERS.filter((r) => r !== who);
    this.view.passer = who;
    this.view.receivers = [a, b];
    this.view.hat = hat;
  }

  enter(look: Parameters<GameScene['enter']>[0]): void {
    const c = this.ctx;
    c.hud.configure({ icon: ICONS.football, required: `/${this.round.plays.length}`, label: 'play' });
    c.controls.enabled = false;
    c.controls.tapMode = false;
    c.controls.keyMap = {};
    c.controls.pointerMode = true;
    c.controls.onPointer = (kind, x, y) => {
      if (kind !== 'down') return;
      const p = this.view.toField(x, y);
      this.game.throwTo(p.x, p.y);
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
    this.toldDog = false;
    this.misses = 0;
  }

  resize(w: number, h: number, dpr: number, insetTop: number): void {
    this.view.insetTop = insetTop;
    this.view.resize(w, h, dpr);
  }

  step(dt: number): void {
    const g = this.game;
    g.step(dt);
    for (const e of g.drainEvents()) this.handle(e);
  }

  private handle(e: PassingEvent): void {
    const { sfx, toast, hud } = this.ctx;
    this.view.handleEvent(e);
    switch (e.type) {
      case 'hike':
        sfx.tick();
        break;
      case 'catch':
        sfx.collect();
        hud.bump();
        this.misses = 0;
        if (e.touchdown && this.game.touchdowns === 1) toast.show(`<b>Touchdown!</b>${FAMILY[this.view.receivers[e.receiver]].name} is doing a dance in the end zone.`, 2.6);
        break;
      case 'pick':
        sfx.bark();
        this.misses++;
        if (!this.toldDog) toast.show(`<b>${DOGS.find((d) => d.id === (e.dog === 0 ? 'annie' : 'axle'))!.name} has it!</b>Any ball that lands by a dog is the dog's ball now.`, 2.8);
        this.toldDog = true;
        break;
      case 'drop':
        sfx.thud();
        this.misses++;
        break;
      case 'late':
        sfx.oops();
        this.misses++;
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
      hud.setCount(String(Math.min(this.round.plays.length, g.play + 1)));
      hud.setTime(`${g.catches} caught`);
      hud.setScore('');
      let h: string | null = null;
      if (g.play === 0 && (g.phase === 'huddle' || g.phase === 'live')) h = 'Watch the chalk routes, then <em>tap where the ball should come down</em>.';
      else if (this.misses >= 2 && g.phase !== 'air') h = 'Throw <em>ahead</em> of the runner. The ball takes a moment to get there.';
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
    const td = this.game.touchdowns;
    return {
      stars: r.stars,
      score: r.score,
      title: r.stars === 3 ? 'What an arm!' : r.stars > 0 ? 'Nice throwing!' : 'Drive over',
      sub: `${this.round.name}: ${r.catches} of ${this.round.plays.length} caught${td ? `, ${td} ${td === 1 ? 'touchdown' : 'touchdowns'}` : ''}.`,
      lines: r.lines,
      finished: r.stars > 0,
    };
  }

  pauseText(): string {
    const g = this.game;
    return `Play ${Math.min(this.round.plays.length, g.play + 1)} of ${this.round.plays.length} · ${g.catches} caught`;
  }
}
