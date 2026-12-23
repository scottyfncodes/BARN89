import { DOGS, FAMILY, type FamilyId, type HatKind } from '../../content/cast';
import { clamp, lerp } from '../../core/math';
import { drawDog } from '../../render/animals';
import { C } from '../../render/palette';
import { Backdrop, paintBale, paintBoards } from '../../render/scenery';
import { drawPerson } from '../../render/people';
import { ballShadow, basketball, Calls, SideStage, type Ctx } from './draw';
import { BALL_R, BOARD, COURT_W, RELEASE_H, RELEASE_X, RIM, SPOTS, type HoopsEvent, type HoopsGame } from './hoops';

const AXLE = DOGS.find((d) => d.id === 'axle')!;
/** People are drawn large enough that the rim hangs about twice their height. */
const FIGURE = 1.35;

/** Draws Barn Hoops: the old wedding barn from the side, a hoop on a post, and whoever is shooting. */
export class HoopsView {
  insetTop = 0;
  shooter: FamilyId = 'jay';
  rebounder: FamilyId = 'natalie';
  hat: HatKind | undefined;
  /** Aim from the scene: direction (y up) and power 0..1. */
  aim: { dx: number; dy: number; power: number } | null = null;
  private readonly backdrop = new Backdrop();
  private ctx: Ctx;
  private stage: SideStage;
  private calls = new Calls();
  private clock = 0;
  private spin = 0;
  /** Where the shooter is standing (they walk between spots). */
  private px = SPOTS[0].x;
  private walk = 0;
  private walking = false;
  private sinceShot = 9;
  private cheerT = 0;
  private netT = 0;
  private rimT = 0;
  private wag = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly game: HoopsGame,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.stage = new SideStage(canvas, COURT_W, 258);
  }

  resize(w: number, h: number, dpr: number): void {
    this.stage.resize(w, h, dpr, this.insetTop);
  }

  reset(): void {
    this.px = SPOTS[this.game.spot].x;
    this.calls.clear();
    this.sinceShot = 9;
    this.cheerT = this.netT = this.rimT = 0;
  }

  handleEvent(e: HoopsEvent): void {
    if (e.type === 'shoot') this.sinceShot = 0;
    else if (e.type === 'rim') this.rimT = 0.25;
    else if (e.type === 'make') {
      this.netT = 0.6;
      this.cheerT = 0.9;
      this.wag = 1;
      this.calls.add(e.swish ? `Swish! +${e.points}` : `+${e.points}`, RIM.x - 6, -(RIM.y + 34), e.swish ? C.barnRed : C.ink, e.swish ? 22 : 20);
    } else if (e.type === 'miss') this.calls.add(e.how === 'short' ? 'Short' : e.how === 'long' ? 'Long' : 'Higher', RIM.x - 6, -(RIM.y + 34), C.ink, 20);
    else if (e.type === 'buzzer') this.calls.add('Time!', COURT_W / 2, -170, C.barnRed, 26);
    else if (e.type === 'done') this.cheerT = 2;
  }

  update(dt: number): void {
    const g = this.game;
    this.clock += dt;
    this.calls.update(dt);
    this.sinceShot += dt;
    this.cheerT = Math.max(0, this.cheerT - dt);
    this.netT = Math.max(0, this.netT - dt);
    this.rimT = Math.max(0, this.rimT - dt);
    this.wag = Math.max(0.25, this.wag - dt * 0.5);
    if (g.phase === 'flight' || g.phase === 'rest') this.spin += (g.ball.vx / BALL_R) * dt * 0.6;
    // Stroll to the next spot.
    const tx = SPOTS[g.spot].x;
    const d = tx - this.px;
    this.walking = Math.abs(d) > 0.5;
    if (this.walking) {
      const stepLen = Math.min(Math.abs(d), Math.max(200, Math.abs(d) * 4) * dt);
      this.px += Math.sign(d) * stepLen;
      this.walk += stepLen * 0.22;
    }
  }

  render(): void {
    const ctx = this.ctx;
    const g = this.game;
    const st = this.stage;
    st.begin(ctx);
    this.drawBarn(ctx);

    // Axle, flopped down by the hay.
    this.figure(ctx, 30, -2, () => drawDog(ctx, AXLE, { x: 0, y: 0, faceX: 1, pose: this.wag > 0.6 ? 'sit' : 'lie', phase: 0, clock: this.clock, wag: this.wag }));
    // Whoever is fetching rebounds, by the post.
    const R = FAMILY[this.rebounder].look;
    this.figure(ctx, 382, 0, () => drawPerson(ctx, R, { x: 0, y: 0, faceX: -1, speed01: 0, walkPhase: 0, clock: this.clock, action: this.cheerT > 0 ? 'cheer' : 'none' }));

    // The shooter: ball at the chest, lifted to the release point as the shot is pulled back.
    const L = FAMILY[this.shooter].look;
    const k = L.scale * FIGURE;
    const aiming = g.phase === 'aim' && !this.walking;
    const a = this.aim;
    const lift = aiming && a ? clamp(a.power * 5, 0, 1) : 0;
    const hop = this.sinceShot < 0.36 ? Math.sin((this.sinceShot / 0.36) * Math.PI) * 8 : 0;
    const inHands = g.phase === 'aim' || g.phase === 'complete';
    const follow = this.sinceShot < 0.45;
    const cheering = !follow && this.cheerT > 0 && g.phase !== 'aim';
    // The ball in the shooter's own space.
    // Set: up at the release point, or as high as their arms go (the hop covers the rest).
    const set = { x: RELEASE_X / k, y: Math.max(-RELEASE_H / k, -61) };
    const held = this.walking ? { x: 9, y: -29 } : { x: lerp(13, set.x, lift), y: lerp(-33, set.y, lift) };
    this.figure(ctx, this.px, -hop, () =>
      drawPerson(ctx, L, {
        x: 0,
        y: 0,
        faceX: this.walking && SPOTS[g.spot].x < this.px ? -1 : 1,
        speed01: this.walking ? 0.8 : 0,
        walkPhase: this.walk,
        clock: this.clock,
        hat: this.hat,
        action: cheering ? 'cheer' : 'none',
        hands: follow ? { front: { x: 13, y: -57 }, back: { x: 6, y: -51 } } : inHands ? { front: { x: held.x + 2.5, y: held.y + 4 }, back: { x: held.x - 4, y: held.y + 5 } } : undefined,
      }),
    );

    // The ball: in the hands, or on its arc.
    let bx = g.ball.x;
    let by = -g.ball.y;
    if (inHands) {
      const face = this.walking && SPOTS[g.spot].x < this.px ? -1 : 1;
      bx = this.px + held.x * k * face;
      by = -hop + held.y * k;
    } else if (this.sinceShot < 0.08) {
      // Off the fingertips and onto the arc.
      const t = this.sinceShot / 0.08;
      bx = lerp(this.px + set.x * k, bx, t);
      by = lerp(set.y * k, by, t);
    }
    if (!inHands) ballShadow(ctx, bx, 0, BALL_R, -by);
    basketball(ctx, bx, by, BALL_R, this.spin);
    this.drawHoop(ctx);

    // The start of the arc the shot will take, over a faint trace of the last one from here.
    if (aiming && a && a.power > 0.12) {
      const was = g.lastShot;
      if (was) {
        ctx.fillStyle = C.ink;
        ctx.globalAlpha = 0.28;
        for (const p of g.preview(was.dx, was.dy, was.power)) {
          ctx.beginPath();
          ctx.arc(p.x, -p.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      const pts = g.preview(a.dx, a.dy, a.power);
      const col = a.power < 0.45 ? '#3f9a3f' : a.power < 0.8 ? '#d9952a' : C.barnRed;
      pts.forEach((p, i) => {
        ctx.beginPath();
        ctx.arc(p.x, -p.y, 3.4 - i * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.globalAlpha = 1 - i * 0.07;
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    this.calls.draw(ctx, st.left, st.right);
  }

  /** Draws something standing on the floor at the size people are in here. */
  private figure(ctx: Ctx, x: number, y: number, draw: () => void): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(FIGURE, FIGURE);
    draw();
    ctx.restore();
  }

  private drawBarn(ctx: Ctx): void {
    const g = this.game;
    this.backdrop.draw(ctx, (c) => this.paintBarn(c));
    // A strip of tape for every spot, and what a basket is worth from there.
    ctx.font = '900 12px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    SPOTS.forEach((sp, i) => {
      const on = i === g.spot && g.phase !== 'complete';
      ctx.beginPath();
      ctx.roundRect(sp.x - 13, 5, 26, 6, 2);
      ctx.fillStyle = on ? C.gold : 'rgba(255,250,240,0.75)';
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = on ? C.ink : 'rgba(59,42,32,0.45)';
      ctx.stroke();
      ctx.fillStyle = on ? C.ink : 'rgba(59,42,32,0.5)';
      ctx.fillText(String(sp.points), sp.x, 21);
    });
  }

  /** The inside of the barn, painted once. */
  private paintBarn(ctx: Ctx): void {
    const st = this.stage;
    const x0 = st.left - 4;
    const w = st.right - st.left + 8;
    // Whitewashed boards, warm where the lights catch them and dim up in the rafters.
    paintBoards(ctx, x0, -st.top - 4, w, st.top + 8, '#e9dcc0', { size: 26, upright: true, seed: 8, vary: 0.24 });
    const glow = ctx.createLinearGradient(0, -st.top, 0, 0);
    glow.addColorStop(0, 'rgba(58,34,44,0.72)');
    glow.addColorStop(Math.max(0.05, 1 - 250 / Math.max(260, st.top)), 'rgba(58,34,44,0.4)');
    glow.addColorStop(Math.max(0.1, 1 - 200 / Math.max(260, st.top)), 'rgba(255,214,140,0.2)');
    glow.addColorStop(1, 'rgba(92,54,44,0.24)');
    ctx.fillStyle = glow;
    ctx.fillRect(x0, -st.top - 4, w, st.top + 8);
    // Afternoon through the high window, thrown across the boards.
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const ray = ctx.createLinearGradient(40, -230, 210, 0);
    ray.addColorStop(0, 'rgba(255,240,190,0.95)');
    ray.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(20, -236);
    ctx.lineTo(96, -236);
    ctx.lineTo(262, 0);
    ctx.lineTo(120, 0);
    ctx.fill();
    ctx.restore();
    // The number, painted on a long time ago.
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = C.barnRed;
    ctx.font = '900 150px "Rokkitt", Rockwell, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('89', 176, -62);
    ctx.restore();
    // A beam along the wall with the party lights still strung from it.
    const beam = 236;
    paintBoards(ctx, x0, -beam - 14, w, 14, '#7a5234', { size: 14, seed: 3, vary: 0.2 });
    ctx.fillStyle = 'rgba(48,26,34,0.3)';
    ctx.fillRect(x0, -beam, w, 7);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x0, -beam - 14, w, 14);
    const span = 104;
    for (let i = Math.floor(st.left / span) - 1; i * span < st.right; i++) {
      const ax = i * span + 22;
      ctx.beginPath();
      ctx.moveTo(ax, -beam);
      ctx.quadraticCurveTo(ax + span / 2, -beam + 30, ax + span, -beam);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      for (let j = 1; j < 6; j++) {
        const t = j / 6;
        const lx = ax + span * t;
        const ly = -beam + 30 * 2 * t * (1 - t);
        const halo = ctx.createRadialGradient(lx, ly + 3.2, 1, lx, ly + 3.2, 17);
        halo.addColorStop(0, 'rgba(255,220,130,0.62)');
        halo.addColorStop(1, 'rgba(255,220,130,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(lx - 17, ly - 14, 34, 34);
        ctx.beginPath();
        ctx.arc(lx, ly + 3.2, 3, 0, Math.PI * 2);
        ctx.fillStyle = (i * 5 + j) % 3 ? '#ffd98a' : '#fff3c4';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    // Hay stacked in the corner.
    ctx.fillStyle = 'rgba(48,26,34,0.28)';
    ctx.fillRect(-20, -5, 122, 6);
    for (const [bx, by, bw] of [[-26, 0, 56], [30, 0, 52], [0, 32, 56]] as const) paintBale(ctx, bx, -by, bw, 32);
    // Floorboards running the length of the barn, worn pale down the middle.
    const deep = -st.bottom + 8;
    let y = 0;
    for (let i = 0; y < deep; i++) {
      const size = 17 + i * 7;
      paintBoards(ctx, x0, y, w, size, '#bd8a58', { size, length: 250 + i * 40, seed: 40 + i, vary: 0.42 });
      y += size;
    }
    const worn = ctx.createLinearGradient(0, 0, 0, deep);
    worn.addColorStop(0, 'rgba(255,236,190,0.4)');
    worn.addColorStop(0.3, 'rgba(255,236,190,0.08)');
    worn.addColorStop(1, 'rgba(48,24,34,0.42)');
    ctx.fillStyle = worn;
    ctx.fillRect(x0, 0, w, deep);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + w, 0);
    ctx.stroke();
    // The post the hoop hangs from.
    ctx.fillStyle = 'rgba(48,26,34,0.28)';
    ctx.fillRect(374, -beam, 9, beam);
    paintBoards(ctx, 361, -beam, 13, beam, '#96683f', { size: 13, upright: true, seed: 5, vary: 0 });
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = C.ink;
    ctx.strokeRect(361, -beam, 13, beam);
  }

  private drawHoop(ctx: Ctx): void {
    const shake = this.rimT > 0 ? Math.sin(this.rimT * 70) * this.rimT * 5 : 0;
    const ry = -RIM.y + shake;
    const x1 = RIM.x - RIM.half;
    const x2 = BOARD.x;
    // Bracket and backboard, edge on.
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(BOARD.x + 8, -BOARD.lo - 34);
    ctx.lineTo(363, -BOARD.lo - 34);
    ctx.moveTo(BOARD.x + 8, -BOARD.lo - 58);
    ctx.lineTo(363, -BOARD.lo - 48);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(BOARD.x, -BOARD.hi, 8, BOARD.hi - BOARD.lo, 2);
    ctx.fillStyle = C.white;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = C.barnRed;
    ctx.fillRect(BOARD.x + 1, -BOARD.lo - 32, 2.6, 24);
    // Net: swings when a shot drops through.
    const sway = this.netT > 0 ? Math.sin(this.netT * 26) * this.netT * 9 : 0;
    const depth = 25 + (this.netT > 0 ? Math.sin(this.netT * 13) * this.netT * 6 : 0);
    const top = (t: number) => lerp(x1 + 2, x2 - 3, t);
    const bot = (t: number) => lerp(x1 + 8, x2 - 9, t) + sway;
    ctx.strokeStyle = 'rgba(255,250,240,0.95)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      ctx.moveTo(top(t), ry);
      ctx.lineTo(bot(clamp(t + 0.2, 0, 1)), ry + depth);
      ctx.moveTo(top(t), ry);
      ctx.lineTo(bot(clamp(t - 0.2, 0, 1)), ry + depth);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(59,42,32,0.35)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // Rim.
    ctx.beginPath();
    ctx.moveTo(x1, ry);
    ctx.lineTo(x2, ry);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 5.4;
    ctx.stroke();
    ctx.strokeStyle = '#e2562c';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}
