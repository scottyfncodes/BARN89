import { FAMILY, type FamilyId, type HatKind } from '../../content/cast';
import { clamp, hash2, lerp } from '../../core/math';
import { C } from '../../render/palette';
import { drawPerson } from '../../render/people';
import { drawBluebird } from '../../render/wildlife';
import { Calls, fromLocal, SideStage, type Ctx } from '../sports/draw';
import { drawBobber, drawBoot, drawFish, drawTurtle, drawWorm, fishLength, mouthOffset } from './fishArt';
import { BANK_X, BED_SLOPE, bedAt, BOOT_X, DEEP, FAR_X, SNAP_AT, SPECIES, weight, type Fish, type FishingEvent, type FishingGame, type Species } from './fishing';

/** Height of the water's surface, and of the bank, above the stage floor. */
const SURF = DEEP + 6;
const LAND = SURF + 9;
/** Where the far bank starts to shelve up (only seen on a wide screen). */
const FAR_SLOPE = FAR_X + 26;
/** Where that cut bank meets the surface: steeper than the near side. */
const FAR_TOP = FAR_SLOPE + DEEP / 3;
const ANGLER_X = 46;
const PARTNER_X = 16;
const ROD = 66;
/** The drowned snag, the log against it, and where the turtle suns. */
const SNAG_X = FAR_X + 6;
const TURTLE_X = FAR_X - 9;

type P = { x: number; y: number };
const ease = (t: number): number => t * t * (3 - 2 * t);
/** Canvas y of a depth under the surface. */
const yOf = (d: number): number => -(SURF - d);

/** Draws the fishing hole from the side, the water cut away: you on the bank, the fish below. */
export class FishingView {
  insetTop = 0;
  angler: FamilyId = 'natalie';
  partner: FamilyId = 'grandpa';
  hat: HatKind | undefined;
  /** The turtle has been splashed off its log (the scene says something, once). */
  turtleStartled = false;
  private ctx: Ctx;
  private stage: SideStage;
  private calls = new Calls();
  private clock = 0;
  private ripples: { x: number; t: number; big: boolean }[] = [];
  /** Seconds since the last cast began, nibble, hook-set and surge (big when long ago). */
  private castT = 9;
  private nibbleT = 9;
  private setT = 9;
  private surgeT = 9;
  private cheerT = 0;
  private reel = 0;
  /** Seconds until the turtle climbs back on its log (0: it is there). */
  private turtleAway = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly game: FishingGame,
  ) {
    this.ctx = canvas.getContext('2d')!;
    // The floor here is the bottom of the pool, so the hint sits on the bank's earth and needs no strip.
    this.stage = new SideStage(canvas, 330, LAND + 132, 16);
  }

  resize(w: number, h: number, dpr: number): void {
    this.stage.resize(w, h, dpr, this.insetTop);
  }

  reset(): void {
    this.calls.clear();
    this.ripples = [];
    this.castT = this.nibbleT = this.setT = this.surgeT = 9;
    this.cheerT = 0;
    this.turtleAway = 0;
  }

  /** A touch on the screen, as a spot in the water: x across, depth under the surface. */
  toWater(clientX: number, clientY: number): { x: number; d: number } {
    const st = this.stage;
    return { x: (clientX - st.ox) / st.s, d: SURF + (clientY - st.floorY) / st.s };
  }

  handleEvent(e: FishingEvent): void {
    const g = this.game;
    const top = yOf(0);
    switch (e.type) {
      case 'cast':
        this.castT = 0;
        break;
      case 'splash':
        this.ripples.push({ x: e.x, t: 0, big: true });
        if (this.turtleAway <= 0 && Math.abs(e.x - TURTLE_X) < 34) {
          this.turtleAway = 14;
          this.turtleStartled = true;
          this.ripples.push({ x: TURTLE_X + 6, t: -0.15, big: true });
        }
        break;
      case 'nibble':
        this.nibbleT = 0;
        this.ripples.push({ x: g.hook.x, t: 0, big: false });
        break;
      case 'bite':
        this.ripples.push({ x: g.hook.x, t: 0, big: true });
        break;
      case 'pulled':
        this.calls.add('Too soon', g.hook.x, top - 14, C.ink, 17);
        break;
      case 'hook':
        this.setT = 0;
        this.calls.add(e.species === 'boot' ? 'Something heavy' : 'Fish on!', clamp(g.hook.x, 120, 270), top - 12);
        break;
      case 'surge':
        this.surgeT = 0;
        break;
      case 'lost':
        this.calls.add(e.why === 'snap' ? 'Snap!' : e.why === 'thrown' ? 'It got off' : 'Worm gone', clamp(g.hook.x, 120, 270), top - 12, C.ink);
        this.ripples.push({ x: g.hook.x, t: 0, big: true });
        break;
      case 'landed': {
        const c = e.catch;
        const text = c.species === 'boot' ? 'A boot' : c.kept ? weight(c.oz) : 'Too small';
        this.calls.add(text, 150, -(LAND + 92), c.kept ? C.barnRed : C.ink, c.kept && c.oz >= 16 ? 24 : 20);
        this.ripples.push({ x: BANK_X + 10, t: 0, big: true });
        if (c.kept) this.cheerT = c.oz >= 16 ? 1.6 : 0.9;
        break;
      }
      case 'done':
        this.cheerT = 2.2;
        break;
      default:
        break;
    }
  }

  update(dt: number): void {
    this.clock += dt;
    this.calls.update(dt);
    this.castT += dt;
    this.nibbleT += dt;
    this.setT += dt;
    this.surgeT += dt;
    this.cheerT = Math.max(0, this.cheerT - dt);
    this.turtleAway = Math.max(0, this.turtleAway - dt);
    if (this.game.phase === 'fight' && this.game.holding) this.reel += dt * 14;
    for (const r of this.ripples) r.t += dt;
    this.ripples = this.ripples.filter((r) => r.t < 1.1);
  }

  /** The rod: how far it is raised (radians above level) and how hard it is bent, 0..1. */
  private rodPose(): { angle: number; bend: number } {
    const g = this.game;
    const deg = Math.PI / 180;
    if (g.phase === 'cast' || this.castT < 0.5) {
      // Back over the shoulder, then through.
      const k = clamp(this.castT / 0.5, 0, 1);
      return { angle: (k < 0.35 ? lerp(40, 118, ease(k / 0.35)) : lerp(118, 26, ease((k - 0.35) / 0.65))) * deg, bend: k > 0.35 && k < 0.8 ? 0.35 : 0 };
    }
    if (g.phase === 'fight') {
      const jerk = this.surgeT < 0.3 ? Math.sin(this.surgeT * 60) * 4 : 0;
      return { angle: (64 + jerk - g.tension * 10) * deg, bend: clamp(g.tension, 0.15, 1) };
    }
    if (g.phase === 'land') return { angle: 52 * deg, bend: g.landed && g.landed.oz >= 16 ? 0.5 : 0.2 };
    if (this.setT < 0.3) return { angle: lerp(78, 40, ease(this.setT / 0.3)) * deg, bend: 0.3 };
    return { angle: (38 + Math.sin(this.clock * 1.3) * 1.5) * deg, bend: 0.06 };
  }

  render(): void {
    const ctx = this.ctx;
    const g = this.game;
    const st = this.stage;
    st.begin(ctx);
    const x0 = st.left - 4;
    const x1 = st.right + 4;
    const top = yOf(0);
    const clock = this.clock;

    this.backdrop(ctx, x0, x1);

    // Water, lighter at the top.
    const water = ctx.createLinearGradient(0, top, 0, yOf(DEEP));
    water.addColorStop(0, C.waterLight);
    water.addColorStop(0.3, C.water);
    water.addColorStop(1, '#2f7c9f');
    ctx.fillStyle = water;
    ctx.fillRect(BANK_X - 8, top, x1 - BANK_X + 8, SURF + 4);
    // Sunlight slanting in.
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (const [rx, w] of [[BANK_X + 76, 26], [BANK_X + 150, 18], [BANK_X + 214, 30]] as const) {
      ctx.beginPath();
      ctx.moveTo(rx, top);
      ctx.lineTo(rx + w, top);
      ctx.lineTo(rx + w - 38, yOf(DEEP * 0.8));
      ctx.lineTo(rx - 46, yOf(DEEP * 0.8));
      ctx.closePath();
      ctx.fill();
    }

    this.bed(ctx, x0, x1);

    // Weeds on the bed, swaying.
    for (const [wx, wh] of [[BANK_X + 44, 22], [BANK_X + 70, 30], [BANK_X + 124, 42], [BANK_X + 150, 34], [BANK_X + 196, 46], [BANK_X + 236, 38]] as const) {
      const by = yOf(bedAt(wx));
      for (let i = 0; i < 3; i++) {
        const sx = wx + (i - 1) * 4;
        const h = wh * (0.7 + hash2(wx, i, 5) * 0.4);
        const sway = Math.sin(clock * 0.9 + wx * 0.1 + i) * 5;
        ctx.beginPath();
        ctx.moveTo(sx, by + 1);
        ctx.quadraticCurveTo(sx - sway * 0.4, by - h * 0.5, sx + sway, by - h);
        ctx.strokeStyle = i % 2 ? '#3f7a55' : '#4f8a4a';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
    }
    // A sunk log, and the boot.
    ctx.save();
    ctx.translate(BANK_X + 168, yOf(DEEP) - 4);
    ctx.rotate(-0.05);
    ctx.beginPath();
    ctx.roundRect(-27, -5, 54, 10, 5);
    ctx.fillStyle = '#6b4a30';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = C.ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(27, 0, 2.6, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#b08a5c';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (g.boot) drawBoot(ctx, BOOT_X, yOf(bedAt(BOOT_X)) - 1, -0.12);

    // Fish, the hooked one last.
    for (const f of g.fish) if (f !== g.suitor) this.fish(ctx, f);
    if (g.suitor) this.fish(ctx, g.suitor);

    // A wash of water over everything down there, heavier with depth.
    const wash = ctx.createLinearGradient(0, top, 0, yOf(DEEP));
    wash.addColorStop(0, 'rgba(95,182,214,0)');
    wash.addColorStop(1, 'rgba(47,124,159,0.3)');
    ctx.save();
    ctx.beginPath();
    for (const [i, p] of this.profile(x1).slice(1, 6).entries()) {
      if (i === 0) ctx.moveTo(p.x, top);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = wash;
    ctx.fillRect(BANK_X - 4, top, x1 - BANK_X + 4, SURF);
    ctx.restore();

    this.snag(ctx);

    // The surface: a bright line, and rings where something touched it.
    ctx.beginPath();
    for (let x = BANK_X - 2; x <= Math.min(x1, FAR_TOP); x += 8) {
      const y = top + Math.sin(x * 0.09 + clock * 1.6) * 0.9;
      if (x === BANK_X - 2) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const r of this.ripples) {
      if (r.t < 0) continue;
      const k = r.t / 1.1;
      ctx.beginPath();
      ctx.ellipse(r.x, top, (r.big ? 5 : 3) + k * (r.big ? 22 : 12), 1.2 + k * (r.big ? 3.2 : 2), 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    // Lily pads by the bank.
    for (const [lx, r] of [[BANK_X + 11, 7], [BANK_X + 24, 5.5]] as const) {
      ctx.beginPath();
      ctx.ellipse(lx, top + Math.sin(clock * 1.6 + lx) * 0.6, r, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5f9e3f';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = C.ink;
      ctx.stroke();
    }

    this.bankTop(ctx, x0, x1);
    this.people(ctx);
    if (g.phase === 'fight') this.meter(ctx);
    this.calls.draw(ctx, st.left, st.right);
  }

  private backdrop(ctx: Ctx, x0: number, x1: number): void {
    const st = this.stage;
    const w = x1 - x0;
    const sky = ctx.createLinearGradient(0, -st.top, 0, -LAND);
    sky.addColorStop(0, '#8fcbe8');
    sky.addColorStop(1, '#e9f1d4');
    ctx.fillStyle = sky;
    ctx.fillRect(x0, -st.top - 4, w, st.top - LAND + 8);
    ctx.fillStyle = 'rgba(255,250,240,0.85)';
    for (let i = 0; i < 3; i++) {
      const cx = st.left + ((i + 0.5) / 3) * w + (hash2(i, 3, 9) - 0.5) * 70;
      const cy = -(LAND + 150 + hash2(i, 5, 9) * Math.max(30, st.top - LAND - 190));
      for (const [dx, dy, r] of [[-16, 2, 11], [0, -3, 15], [17, 3, 10]] as const) {
        ctx.beginPath();
        ctx.ellipse(cx + dx, cy + dy, r * 1.5, r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // The creek woods on the far side: oaks and a few pines, two rows deep.
    const first = Math.floor(st.left / 34) - 1;
    const last = Math.ceil(st.right / 34) + 1;
    for (const row of [0, 1]) {
      for (let i = first; i <= last; i++) {
        const cx = i * 34 + hash2(i, row, 7) * 20 + row * 17;
        const base = -LAND - 4 + row * 3;
        if (hash2(i, row + 3, 7) < 0.28) {
          const h = 70 + hash2(i, row, 11) * 34 - row * 16;
          ctx.beginPath();
          ctx.moveTo(cx, base - h);
          ctx.lineTo(cx + 17, base);
          ctx.lineTo(cx - 17, base);
          ctx.closePath();
          ctx.fillStyle = row ? '#3f7a45' : '#356a3d';
          ctx.fill();
        } else {
          const r = 24 + hash2(i, row, 4) * 14 - row * 4;
          ctx.beginPath();
          ctx.arc(cx, base - r * 0.9, r, 0, Math.PI * 2);
          ctx.fillStyle = row ? (i % 2 ? '#5f9a42' : '#69a54a') : i % 2 ? '#4a8236' : '#54903c';
          ctx.fill();
        }
      }
    }
    // The far bank: a strip of grass and reeds at the water's edge.
    ctx.fillStyle = '#7fb24f';
    ctx.fillRect(x0, -LAND - 5, w, LAND - SURF + 5);
    ctx.strokeStyle = '#4f7d32';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = Math.floor(x0 / 9) * 9; x < x1; x += 9) {
      const h = 5 + hash2(x, 1, 3) * 8;
      ctx.moveTo(x, -SURF);
      ctx.lineTo(x + (hash2(x, 2, 3) - 0.5) * 4, -SURF - h);
    }
    ctx.stroke();
  }

  /** The bed's profile, bank to far bank, as canvas points. */
  private profile(x1: number): P[] {
    const pts: P[] = [
      { x: BANK_X - 9, y: -LAND },
      { x: BANK_X - 3, y: yOf(2) },
      { x: BANK_X, y: yOf(bedAt(BANK_X)) },
    ];
    const flatFrom = BANK_X + (DEEP - 24) / BED_SLOPE;
    pts.push({ x: flatFrom, y: yOf(DEEP) }, { x: FAR_SLOPE, y: yOf(DEEP) });
    // The far side is a cut bank, steeper, where the screen is wide enough to show it.
    pts.push({ x: FAR_TOP, y: yOf(0) }, { x: FAR_TOP + 8, y: -LAND }, { x: Math.max(x1, FAR_TOP + 9), y: -LAND });
    return pts;
  }

  private bed(ctx: Ctx, x0: number, x1: number): void {
    const st = this.stage;
    const low = -st.bottom + 6;
    const pts = this.profile(x1);
    ctx.beginPath();
    ctx.moveTo(x0, -LAND);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.lineTo(Math.max(x1, pts[pts.length - 1].x), low);
    ctx.lineTo(x0, low);
    ctx.closePath();
    const earth = ctx.createLinearGradient(0, -LAND, 0, 30);
    earth.addColorStop(0, '#c8703f');
    earth.addColorStop(0.5, '#a85a36');
    earth.addColorStop(1, '#7a4630');
    ctx.fillStyle = earth;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Stones in the red dirt.
    for (let i = 0; i < 26; i++) {
      const sx = x0 + hash2(i, 1, 21) * (x1 - x0);
      const sy = -LAND + 14 + hash2(i, 2, 21) * (LAND + 40);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 3 + hash2(i, 3, 21) * 5, 2 + hash2(i, 4, 21) * 2.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(59,42,32,0.16)';
      ctx.fill();
    }
    // Things the creek has buried in the bank: a horseshoe, and an arrowhead a good deal older.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(26, -LAND + 62, 6, 0.5, Math.PI - 0.5, true);
    ctx.strokeStyle = 'rgba(59,42,32,0.55)';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.strokeStyle = '#8f8a84';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.save();
    ctx.translate(48, -LAND + 128);
    ctx.rotate(0.5);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(3.4, 2.4);
    ctx.lineTo(1.3, 2);
    ctx.lineTo(1.6, 5);
    ctx.lineTo(-1.6, 5);
    ctx.lineTo(-1.3, 2);
    ctx.lineTo(-3.4, 2.4);
    ctx.closePath();
    ctx.fillStyle = '#d6cdbd';
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = 'rgba(59,42,32,0.7)';
    ctx.stroke();
    ctx.restore();
    // Silt along the bed.
    ctx.beginPath();
    for (const [i, p] of pts.entries()) {
      if (i < 2 || i > 5) continue;
      if (i === 2) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = 'rgba(233,196,140,0.5)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    for (const [i, p] of pts.entries()) {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  /** Grass on the near bank (and the far one), and cattails at the water's edge. */
  private bankTop(ctx: Ctx, x0: number, x1: number): void {
    const farTop = FAR_TOP + 8;
    for (const [a, b] of [[x0, BANK_X - 9], [farTop, Math.max(x1, farTop)]] as const) {
      if (b <= a) continue;
      ctx.beginPath();
      ctx.roundRect(a, -LAND - 3, b - a + 2, 7, 3);
      ctx.fillStyle = C.grass;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = C.ink;
      ctx.stroke();
      ctx.strokeStyle = C.grassDark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = Math.ceil(a / 11) * 11; x < b - 2; x += 11) {
        ctx.moveTo(x, -LAND - 2);
        ctx.lineTo(x + (hash2(x, 4, 2) - 0.5) * 5, -LAND - 7 - hash2(x, 5, 2) * 4);
      }
      ctx.stroke();
    }
    // Cattails.
    for (const [cx, h] of [[BANK_X - 6, 30], [BANK_X - 1, 38], [BANK_X + 4, 26]] as const) {
      const sway = Math.sin(this.clock * 1.1 + cx) * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, yOf(6));
      ctx.quadraticCurveTo(cx + sway * 0.3, -SURF - h * 0.5, cx + sway, -SURF - h);
      ctx.strokeStyle = '#4f7d32';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(cx + sway - 1.8, -SURF - h - 1, 3.6, 9, 1.8);
      ctx.fillStyle = '#6b4a30';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = C.ink;
      ctx.stroke();
    }
  }

  /** The drowned snag at the deep end, the log against it, the turtle, and who is sitting up top. */
  private snag(ctx: Ctx): void {
    const top = yOf(0);
    const clock = this.clock;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(SNAG_X - 4, yOf(DEEP));
    ctx.lineTo(SNAG_X - 2.5, top - 62);
    ctx.lineTo(SNAG_X + 1, top - 70);
    ctx.lineTo(SNAG_X + 3.5, top - 60);
    ctx.lineTo(SNAG_X + 4, yOf(DEEP));
    ctx.closePath();
    ctx.fillStyle = '#8a7a66';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = C.ink;
    ctx.stroke();
    // A bare limb reaching back over the water.
    ctx.beginPath();
    ctx.moveTo(SNAG_X - 2, top - 44);
    ctx.quadraticCurveTo(SNAG_X - 16, top - 54, SNAG_X - 30, top - 52);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.strokeStyle = '#8a7a66';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // The bluebird has come down to the creek too.
    drawBluebird(ctx, { x: SNAG_X - 24, y: top - 54.5, z: 0, faceX: -1, flying: false, grounded: false, settle: 0, clock });
    // A log floating against the snag, low in the water.
    const bob = Math.sin(clock * 1.2) * 0.6;
    ctx.beginPath();
    ctx.roundRect(TURTLE_X - 13, top - 3 + bob, SNAG_X - TURTLE_X + 10, 7.5, 3.6);
    ctx.fillStyle = '#7a5a3c';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = C.ink;
    ctx.stroke();
    if (this.turtleAway <= 0) drawTurtle(ctx, TURTLE_X, top - 2.6 + bob, -1);
    else if (this.turtleAway > 13.2) {
      // Sliding off.
      const k = (14 - this.turtleAway) / 0.8;
      drawTurtle(ctx, TURTLE_X - k * 14, top - 2.6 + k * k * 16, -1, 1);
    } else if (this.turtleAway < 1) drawTurtle(ctx, TURTLE_X, top - 2.6 + bob + this.turtleAway * 6, -1, this.turtleAway);
  }

  private fish(ctx: Ctx, f: Fish): void {
    const g = this.game;
    const hooked = f.state === 'hooked';
    const busy = f.state === 'flee' ? 1 : hooked ? (g.mode === 'run' ? 1 : g.mode === 'surge' ? 0.8 : 0.3) : f.state === 'approach' ? 0.35 : 0;
    let tilt = 0;
    if (f.state === 'approach') tilt = clamp(((g.hook.d - f.d) / 60) * f.dir, -0.5, 0.5);
    else if (f.state === 'take') tilt = 0.45;
    else if (hooked) tilt = g.mode === 'run' ? 0.3 : -0.25;
    const shake = hooked && this.surgeT < 0.32 ? Math.sin(this.surgeT * 70) * 1.6 : 0;
    drawFish(ctx, f.species, f.x + shake, yOf(f.d), f.dir, f.size, f.phase, busy, tilt);
  }

  private people(ctx: Ctx): void {
    const g = this.game;
    const clock = this.clock;
    const top = yOf(0);
    const L = FAMILY[this.angler].look;
    const cheering = this.cheerT > 0;
    // Whoever came along holds the bait can, and is pleased for you.
    drawPerson(ctx, FAMILY[this.partner].look, { x: PARTNER_X, y: -LAND, faceX: 1, speed01: 0, walkPhase: 0, clock: clock + 2, action: cheering ? 'cheer' : 'none', hold: cheering ? null : 'pail' });

    const { angle, bend } = this.rodPose();
    const hand: P = { x: 11, y: -30 };
    const reeling = g.phase === 'fight' && g.holding;
    const back: P = { x: 6.5 + (reeling ? Math.cos(this.reel) * 1.6 : 0), y: -26.5 + (reeling ? Math.sin(this.reel) * 1.6 : 0) };
    drawPerson(ctx, L, { x: ANGLER_X, y: -LAND, faceX: 1, speed01: 0, walkPhase: 0, clock, hat: this.hat, action: 'none', hands: { front: hand, back } });

    // The rod: butt behind the hands, tip pulled toward the line when something is on it.
    const grip = fromLocal(L, ANGLER_X, -LAND, 1, hand.x, hand.y);
    const butt: P = { x: grip.x - Math.cos(angle) * 9, y: grip.y + Math.sin(angle) * 9 };
    const straight: P = { x: grip.x + Math.cos(angle) * ROD, y: grip.y - Math.sin(angle) * ROD };
    const tip: P = { x: straight.x + bend * 9, y: straight.y + bend * 17 };
    const mid: P = { x: grip.x + Math.cos(angle) * ROD * 0.62, y: grip.y - Math.sin(angle) * ROD * 0.62 };
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(butt.x, butt.y);
    ctx.lineTo(grip.x, grip.y);
    ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#d9b46a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // The reel under the grip.
    ctx.beginPath();
    ctx.arc(grip.x - 1.5, grip.y + 3.2, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#59606a';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.ink;
    ctx.stroke();

    const line = (to: P, sag: number, color = 'rgba(255,250,240,0.9)') => {
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo((tip.x + to.x) / 2, (tip.y + to.y) / 2 + sag, to.x, to.y);
      ctx.strokeStyle = 'rgba(59,42,32,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    };
    const h = g.hook;
    if (g.phase === 'ready' || g.phase === 'complete') {
      // Reeled in: the bobber and the worm hang off the tip.
      const sway = Math.sin(clock * 2) * 2;
      const at: P = { x: tip.x + sway, y: tip.y + 18 };
      line(at, 0);
      if (g.worms > 0) drawWorm(ctx, at.x, at.y + 9, clock);
      drawBobber(ctx, at.x, at.y, 0, sway * 0.05);
    } else if (g.phase === 'cast') {
      const k = ease(clamp((g.castK - 0.3) / 0.7, 0, 1));
      const at: P = { x: lerp(tip.x, h.x, k), y: lerp(tip.y + 12, top, k) - Math.sin(Math.PI * k) * 46 };
      line(at, 6);
      drawBobber(ctx, at.x, at.y, 0, 0.4);
    } else if (g.phase === 'wait' || g.phase === 'bite') {
      const dip = this.nibbleT < 0.3 ? Math.sin((this.nibbleT / 0.3) * Math.PI) * 3.2 : 0;
      const sunk = g.phase === 'bite' ? 9 : Math.sin(clock * 2.2 + h.x) * 0.8 + dip;
      line({ x: h.x, y: top + sunk - 6 }, 10);
      ctx.beginPath();
      ctx.moveTo(h.x, top + sunk);
      ctx.lineTo(h.x, yOf(h.d) - 3);
      ctx.strokeStyle = 'rgba(255,250,240,0.6)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // Whoever has taken it has the worm in its mouth.
      if (!(g.phase === 'bite' && g.suitor)) drawWorm(ctx, h.x, yOf(h.d), clock);
      drawBobber(ctx, h.x, top, sunk);
      if (g.phase === 'bite') {
        ctx.font = '900 24px Rockwell, "Roboto Slab", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#fff8e9';
        ctx.strokeText('!', h.x, top - 14);
        ctx.fillStyle = C.barnRed;
        ctx.fillText('!', h.x, top - 14);
      }
    } else if (g.phase === 'fight' && g.suitor) {
      const f = g.suitor;
      const m = mouthOffset(f.species, f.size);
      const strain = g.tension >= SNAP_AT ? C.barnRed : g.tension > 0.8 ? '#f2b33a' : 'rgba(255,250,240,0.95)';
      line({ x: f.x + f.dir * m, y: yOf(f.d) }, g.tension < 0.15 ? 14 : 0, strain);
    } else if (g.phase === 'land' && g.landed) {
      const c = g.landed;
      const at: P = { x: tip.x, y: tip.y + 16 };
      line(at, 0);
      if (c.species === 'boot') drawBoot(ctx, at.x - 2, at.y + 17, 0.2 + Math.sin(clock * 5) * 0.08);
      else {
        const def = SPECIES[c.species as Species];
        const size = (c.oz - def.oz[0]) / (def.oz[1] - def.oz[0]);
        const len = fishLength(c.species as Species, size);
        // Held up by the lip, tail still going.
        drawFish(ctx, c.species as Species, at.x + Math.sin(clock * 9) * 1.2, at.y + len * 0.42, 1, size, clock, 0.6, -Math.PI / 2);
      }
    }
  }

  /** How hard the line is being asked to work: slack on the left, about to part on the right. */
  private meter(ctx: Ctx): void {
    const g = this.game;
    const w = 132;
    const x = (BANK_X + FAR_X) / 2 + 12 - w / 2;
    const y = -(LAND + 80);
    const shake = g.tension >= SNAP_AT ? Math.sin(this.clock * 80) * 1.2 : 0;
    ctx.save();
    ctx.translate(shake, 0);
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 3, w + 6, 15, 7.5);
    ctx.fillStyle = '#fff8e9';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = C.ink;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, 9, 4.5);
    ctx.clip();
    for (const [from, to, color] of [[0, 0.08, '#aeb7bf'], [0.08, 0.8, '#6fae4a'], [0.8, SNAP_AT, '#f2b33a'], [SNAP_AT, 1, C.barnRed]] as const) {
      ctx.fillStyle = color;
      ctx.fillRect(x + w * from, y, w * (to - from) + 0.5, 9);
    }
    ctx.restore();
    const nx = x + w * clamp(g.tension, 0, 1);
    ctx.beginPath();
    ctx.moveTo(nx, y + 6);
    ctx.lineTo(nx - 5, y + 16);
    ctx.lineTo(nx + 5, y + 16);
    ctx.closePath();
    ctx.fillStyle = C.ink;
    ctx.fill();
    ctx.restore();
  }
}
