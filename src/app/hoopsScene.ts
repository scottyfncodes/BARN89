import { FAMILY, type FamilyId, type HatKind } from '../content/cast';
import { partner } from '../games/sports/draw';
import { HoopsGame, SPOTS, type HoopsEvent, type HoopsRound } from '../games/sports/hoops';
import { HoopsView } from '../games/sports/hoopsView';
import { formatTime, ICONS } from './dom';
import type { GameScene, SceneContext, SceneResult } from './scene';

/** Barn Hoops: shooting baskets in the old wedding barn, Grandpa on rebounds. */
export class HoopsScene implements GameScene {
  readonly challenge: string;
  readonly game: HoopsGame;
  readonly view: HoopsView;
  private aim: { dx: number; dy: number; power: number } | null = null;
  private readonly helper: FamilyId;

  constructor(
    private readonly ctx: SceneContext,
    readonly round: HoopsRound,
    who: FamilyId,
    hat?: HatKind,
  ) {
    this.challenge = round.id;
    this.game = new HoopsGame(round);
    this.view = new HoopsView(ctx.canvas, this.game);
    this.helper = partner('grandpa', who, 'jay');
    this.view.shooter = who;
    this.view.rebounder = this.helper;
    this.view.hat = hat;
  }

  enter(look: Parameters<GameScene['enter']>[0]): void {
    const c = this.ctx;
    const spots = this.round.mode === 'spots';
    c.hud.configure({ icon: ICONS.hoop, required: spots ? `/${SPOTS.length * this.round.ballsPerSpot}` : '', label: spots ? 'made' : 'points' });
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
    this.game.reset();
    this.view.reset();
    this.aim = null;
    this.ctx.controls.moved = false;
  }

  resize(w: number, h: number, dpr: number, insetTop: number): void {
    this.view.insetTop = insetTop;
    this.view.resize(w, h, dpr);
  }

  step(dt: number): void {
    const g = this.game;
    const s = this.ctx.controls.stick();
    const mag = Math.hypot(s.x, s.y);
    if (g.phase === 'aim' && mag > 0.08) {
      // Pull back and down like a slingshot: the ball goes up and away. (The stick's y runs down the screen.)
      this.aim = { dx: -s.x, dy: s.y, power: Math.min(1, mag) };
    } else if (this.aim && mag === 0) {
      if (g.phase === 'aim' && this.aim.power > 0.12) g.shoot(this.aim.dx, this.aim.dy, this.aim.power);
      this.aim = null;
    }
    this.view.aim = this.aim;
    g.step(dt);
    for (const e of g.drainEvents()) this.handle(e);
  }

  private handle(e: HoopsEvent): void {
    const { sfx, toast, hud } = this.ctx;
    this.view.handleEvent(e);
    switch (e.type) {
      case 'shoot':
        sfx.tick();
        break;
      case 'rim':
        sfx.clunk();
        break;
      case 'board':
        sfx.thud();
        break;
      case 'make':
        sfx.collect();
        hud.bump();
        if (e.streak === 3) toast.show(`<b>Three in a row!</b>${FAMILY[this.helper].name} can hardly keep up with the rebounds.`, 2.4);
        break;
      case 'buzzer':
        sfx.whistle();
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
      if (this.round.mode === 'spots') {
        hud.setCount(String(g.makes));
        hud.setTime(`Spot ${g.spot + 1}/${SPOTS.length}`);
        hud.setScore('');
      } else {
        hud.setCount(String(g.points));
        hud.setTime(formatTime(g.timeLeft));
        hud.setScore('');
      }
      let h: string | null = null;
      if (g.shots === 0) h = '<em>Pull back and down</em>, then <em>let go</em> to shoot. The dots show the arc.';
      else if (g.shots >= 3 && g.makes === 0 && g.phase === 'aim') h = 'The <em>faint dots</em> are your last shot. Short? Pull a little further. Long? A little less.';
      else if (this.round.mode === 'clock' && g.makes === 1 && g.phase === 'aim') h = 'Every basket moves you <em>back a spot</em>. The far ones are worth three.';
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
      title: r.stars === 3 ? 'Lights out!' : r.stars > 0 ? 'Nice shooting!' : 'Round done!',
      sub: `${this.round.name}: ${r.makes} of ${r.shots} made, ${r.points} ${r.points === 1 ? 'point' : 'points'}.`,
      lines: r.lines,
      finished: r.stars > 0,
    };
  }

  pauseText(): string {
    const g = this.game;
    return this.round.mode === 'spots' ? `Spot ${g.spot + 1} of ${SPOTS.length} · ${g.makes} made` : `${g.points} points · ${formatTime(g.timeLeft)} left`;
  }
}
