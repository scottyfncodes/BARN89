import { FAMILY, type FamilyId } from '../content/cast';
import { mixHex, type Light, type Weather } from '../content/sky';
import { CRATE_LINES, GROWNUP_WALKIE, HANDSHAKE, isKid, PENNANTS, RUGS, SECRET_NOTE, SIGNS, WALKIE } from '../content/treehouse';
import { treasure, type TreasureId } from '../content/treasures';
import { species, type SpeciesId } from '../content/wildlife';
import { clamp, hash2 } from '../core/math';
import type { Keepsakes, TreehouseLook } from '../core/save';
import { ALL_FINDS } from '../content/adventures';
import type { Homestead } from '../hub/homestead';
import { TREEHOUSE_PERCHES } from '../hub/homestead';
import type { HubView } from '../hub/hubView';
import { drawKittenFigure } from '../render/characters';
import { drawFeather } from '../render/creekLife';
import { C } from '../render/palette';
import { drawPerson } from '../render/people';
import { drawWild } from '../render/wildlife';
import type { GameScene, SceneContext, SceneResult } from './scene';

type Ctx = CanvasRenderingContext2D;

/** The room is laid out in a 400 x 600 frame, scaled to fit and centred; the plank walls run on to the edges. */
const RW = 400;
const RH = 600;
const FLOOR = 420;

type Spot =
  | 'window'
  | 'binoculars'
  | 'telescope'
  | 'shelf'
  | 'walkie'
  | 'pennants'
  | 'rug'
  | 'sign'
  | 'lantern'
  | 'board'
  | 'knothole'
  | 'drawings'
  | 'hoop'
  | 'crate'
  | 'beanbag'
  | 'hatch'
  | 'kid0'
  | 'kid1'
  | 'cat'
  | 'nature'
  | 'fairyDoor'
  | `treasure:${string}`
  | `drawing:${string}`
  | `find:${string}`
  | `crayon:${number}`;

interface Hot {
  id: Spot;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TreehouseState {
  explorer: FamilyId;
  look: TreehouseLook;
  treasures: string[];
  wildlife: string[];
  /** What the kids have made and brought back from their own adventures. */
  keepsakes?: Keepsakes;
}

/**
 * Up the ladder into the treehouse: Natalie and Jay's headquarters. A cosy cut-away room to poke
 * around in: cushions and a beanbag, a toy crate, a little hoop on the wall, the treasure shelf
 * (whatever has turned up at the creek), drawings of the wildlife they've spotted, the pennants,
 * rug and sign they've picked, binoculars for the lookout window (the real homestead, live), a
 * telescope, a walkie-talkie, and a couple of secrets. Nothing to win; climb down when you like.
 */
export class TreehouseScene implements GameScene {
  readonly challenge = 'treehouse';
  private w = 1;
  private h = 1;
  private dpr = 1;
  private insetTop = 0;
  private s = 1;
  private ox = 0;
  private oy = 0;
  private clock = 0;
  private hots: Hot[] = [];
  private done = false;
  private mode: 'room' | 'lookout' | 'telescope' = 'room';
  /** Lookout: where the binoculars are pointed, and the drag that's moving them. */
  private look = { x: 1180, y: 600 };
  private drag: { x: number; y: number; lx: number; ly: number; moved: number } | null = null;
  /** Who has come up the ladder to join you, and seconds until the next one arrives. */
  private kids: FamilyId[] = [];
  private coming: { who: FamilyId[]; t: number } | null = null;
  /** The foam ball on its way to the hoop. */
  private shot: { t: number; swish: boolean } | null = null;
  private netT = 0;
  private crateN = 0;
  private flapT = 0;
  private tapped = false;

  constructor(
    private readonly ctx: SceneContext,
    private readonly state: TreehouseState,
    private readonly hub: Homestead,
    private readonly hubView: HubView,
    private readonly light: () => Light,
  ) {}

  /** The look as the kids have left it. */
  get saved(): TreehouseLook {
    return this.state.look;
  }

  enter(look: Parameters<GameScene['enter']>[0]): void {
    const c = this.ctx;
    c.controls.enabled = false;
    c.controls.tapMode = false;
    c.controls.keyMap = {};
    c.controls.onPointer = (kind, x, y) => this.pointer(kind, x, y);
    this.insetTop = look.insetTop;
    this.restart();
  }

  exit(): void {
    this.ctx.hint.set(null);
    this.ctx.controls.pointerMode = false;
    this.ctx.controls.onPointer = () => {};
    this.hubView.backdrop = false;
  }

  restart(): void {
    this.done = false;
    this.mode = 'room';
    this.kids = [];
    this.coming = null;
    const who = this.state.explorer;
    const line = isKid(who) ? 'Headquarters. Official business only.' : `${FAMILY[who].name} squeezes up through the hatch. The sign says no grown-ups. Nobody is checking.`;
    this.ctx.toast.show(`<b>The Treehouse</b>${line}`, 3.6);
  }

  resize(w: number, h: number, dpr: number, insetTop: number): void {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(2, dpr);
    this.insetTop = insetTop;
    const c = this.ctx.canvas;
    if (c.width !== Math.round(w * this.dpr)) c.width = Math.round(w * this.dpr);
    if (c.height !== Math.round(h * this.dpr)) c.height = Math.round(h * this.dpr);
    this.hubView.resize(w, h, dpr);
    const top = insetTop + 8;
    this.s = Math.min(w / RW, (h - top - 8) / RH);
    this.ox = (w - RW * this.s) / 2;
    this.oy = top + (h - top - 8 - RH * this.s) / 2;
  }

  isComplete(): boolean {
    return this.done;
  }

  result(): SceneResult {
    return { stars: 0, score: 0, title: 'The Treehouse', sub: '', lines: [], finished: true };
  }

  pauseText(): string {
    return 'The Treehouse';
  }

  step(dt: number): void {
    this.clock += dt;
    this.netT = Math.max(0, this.netT - dt);
    this.flapT = Math.max(0, this.flapT - dt);
    if (this.shot) {
      this.shot.t += dt;
      if (this.shot.t >= 0.75) {
        const swish = this.shot.swish;
        this.shot = null;
        if (swish) {
          this.netT = 0.6;
          this.ctx.sfx.collect();
        } else this.ctx.sfx.tock();
        this.ctx.toast.show(swish ? '<b>Swish.</b>Nothing but net.' : '<b>Off the rim.</b>It bounces under the beanbag.', 1.8);
      }
    }
    if (this.coming) {
      this.coming.t -= dt;
      if (this.coming.t <= 0) {
        const who = this.coming.who.shift();
        if (who && !this.kids.includes(who)) {
          this.kids.push(who);
          this.flapT = 0.5;
          this.ctx.sfx.tock();
          this.ctx.toast.show(`<b>${FAMILY[who].name}</b>${WALKIE[who as 'natalie' | 'jay'].arrive}`, 2.6);
        }
        this.coming = this.coming.who.length ? { who: this.coming.who, t: 1.2 } : null;
      }
    }
  }

  /* --- Input --------------------------------------------------------------------------- */

  pointer(kind: 'down' | 'move' | 'up', x: number, y: number): void {
    if (this.mode === 'lookout') {
      if (kind === 'down') this.drag = { x, y, lx: this.look.x, ly: this.look.y, moved: 0 };
      else if (kind === 'move' && this.drag) {
        const z = this.hubView.cam.zoom;
        this.drag.moved = Math.max(this.drag.moved, Math.hypot(x - this.drag.x, y - this.drag.y));
        this.look.x = clamp(this.drag.lx - (x - this.drag.x) / z, 380, 1980);
        this.look.y = clamp(this.drag.ly - (y - this.drag.y) / z, 160, 2300);
      } else if (kind === 'up') {
        const tap = !this.drag || this.drag.moved < 8;
        this.drag = null;
        if (tap && this.inBack(x, y)) this.back();
      }
      return;
    }
    if (kind !== 'up') return;
    if (this.mode === 'telescope') {
      this.back();
      return;
    }
    const lx = (x - this.ox) / this.s;
    const ly = (y - this.oy) / this.s;
    if (this.inBack(x, y)) {
      this.leave();
      return;
    }
    // Last drawn is on top: check from the end.
    for (let i = this.hots.length - 1; i >= 0; i--) {
      const h = this.hots[i];
      if (lx >= h.x && lx <= h.x + h.w && ly >= h.y && ly <= h.y + h.h) {
        this.tap(h.id);
        return;
      }
    }
  }

  /** The pill button along the bottom: "Climb down" in the room, "Back" at the lookout. */
  private backBox(): { x: number; y: number; w: number; h: number } {
    const w = 150;
    const h = 46;
    // Wide screens: off to the side, clear of the room.
    const side = this.ox + RW * this.s + 16;
    if (this.w - side >= w + 20) return { x: this.w - w - 24, y: this.h - h - 18, w, h };
    return { x: this.w / 2 - w / 2, y: this.h - h - 18 - Math.max(0, (this.h - (this.oy + RH * this.s)) * 0.2), w, h };
  }

  private inBack(x: number, y: number): boolean {
    const b = this.backBox();
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  private back(): void {
    this.mode = 'room';
    this.hubView.backdrop = false;
    this.ctx.controls.pointerMode = true;
    this.ctx.sfx.click();
  }

  private leave(): void {
    this.ctx.sfx.click();
    this.done = true;
  }

  private say(title: string, text: string, t = 3): void {
    this.ctx.toast.show(`<b>${title}</b>${text}`, t);
  }

  private tap(id: Spot): void {
    const { sfx } = this.ctx;
    const L = this.state.look;
    this.tapped = true;
    this.ctx.hint.set(null);
    if (id.startsWith('treasure:')) {
      const t = treasure(id.slice(9));
      if (t) this.say(t.name, t.text, 4.4);
      sfx.tick();
      return;
    }
    if (id.startsWith('find:')) {
      const f = ALL_FINDS.find((x) => x.id === id.slice(5));
      if (f) this.say('The nature shelf', `${capital(f.name)}. ${FOUND_BY[ALL_FINDS.indexOf(f) % FOUND_BY.length]}`, 3.6);
      sfx.tick();
      return;
    }
    if (id.startsWith('crayon:')) {
      const n = Number(id.slice(7));
      this.say('A crayon picture', CRAYONS[n % CRAYONS.length], 3.6);
      sfx.tick();
      return;
    }
    if (id.startsWith('drawing:')) {
      const sp = species(id.slice(8));
      const n = this.state.wildlife.indexOf(id.slice(8));
      if (sp) this.say('A drawing', `${n % 2 ? "Jay's" : "Natalie's"} drawing of a ${sp.name.toLowerCase()}, from the field guide. ${DRAWN[n % DRAWN.length]}`, 3.6);
      sfx.tick();
      return;
    }
    switch (id) {
      case 'hatch':
        this.leave();
        return;
      case 'nature':
        this.say('The nature shelf', 'For the best things found outside. Nothing alive, nothing that bites.', 3);
        sfx.tick();
        return;
      case 'fairyDoor':
        sfx.tock();
        this.say('A tiny door', "Painted on the baseboard, with a knob made from a button. It's for the fairies, in case of emergencies.", 4);
        return;
      case 'window':
      case 'binoculars':
        this.mode = 'lookout';
        this.hubView.backdrop = true;
        sfx.click();
        this.say('The lookout', 'Drag to look around the place.', 2.4);
        return;
      case 'telescope':
        this.mode = 'telescope';
        sfx.click();
        return;
      case 'pennants':
        L.pennant = (L.pennant + 1) % PENNANTS.length;
        sfx.tick();
        this.say('Pennants', `${PENNANTS[L.pennant].name} colours.`, 1.6);
        return;
      case 'rug':
        L.rug = (L.rug + 1) % RUGS.length;
        sfx.tick();
        return;
      case 'sign':
        L.sign = (L.sign + 1) % SIGNS.length;
        sfx.tick();
        return;
      case 'lantern':
        L.lantern = !L.lantern;
        sfx.click();
        return;
      case 'shelf':
        if (!this.state.treasures.length) this.say('The treasure shelf', 'Room for anything good that turns up down at the creek.', 3);
        sfx.tick();
        return;
      case 'board': {
        sfx.scrape();
        const first = !L.secrets.includes('tin');
        if (first) L.secrets.push('tin');
        this.say(first ? 'A loose board!' : 'The tin', first ? `There's a tin under it, with a note. ${SECRET_NOTE}` : 'Right where you left it. The rules have not changed.', first ? 6 : 2.6);
        return;
      }
      case 'knothole': {
        if (!L.secrets.includes('knothole')) L.secrets.push('knothole');
        this.say('Through the knothole', this.peek(), 3.4);
        sfx.tick();
        return;
      }
      case 'drawings':
        this.say('Drawings', 'Spot something new for the field guide and somebody will draw it.', 3);
        return;
      case 'hoop':
        if (!this.shot) {
          this.shot = { t: 0, swish: Math.random() < 0.6 };
          sfx.whistle();
        }
        return;
      case 'crate':
        sfx.tock();
        this.say('The toy crate', CRATE_LINES[this.crateN++ % CRATE_LINES.length], 2.6);
        return;
      case 'beanbag':
        sfx.tock();
        this.say('The beanbag', 'You flop into it. It goes whumpf.', 2);
        return;
      case 'cat': {
        const c = this.perched()[0];
        if (c) {
          sfx.purr();
          this.say(c.name, `${c.name} is up here too, and purrs without opening an eye.`, 2.6);
        }
        return;
      }
      case 'walkie':
        this.walkie();
        return;
      case 'kid0':
      case 'kid1': {
        const who = this.kids[id === 'kid0' ? 0 : 1];
        if (!who) return;
        sfx.tick();
        const both = this.kids.length === 2 || (isKid(this.state.explorer) && this.kids.length === 1);
        if (both && Math.random() < 0.35) this.say('The handshake', HANDSHAKE, 3.4);
        else {
          const lines = WALKIE[who as 'natalie' | 'jay'].lines;
          this.say(FAMILY[who].name, lines[Math.floor(Math.random() * lines.length)], 2.6);
        }
        return;
      }
    }
  }

  /** On the walkie-talkie: the other kid answers and climbs up; grown-ups get both of them. */
  private walkie(): void {
    const { sfx } = this.ctx;
    sfx.tick();
    const me = this.state.explorer;
    const want: FamilyId[] = isKid(me) ? [me === 'natalie' ? 'jay' : 'natalie'] : ['natalie', 'jay'];
    const missing = want.filter((k) => !this.kids.includes(k));
    if (!missing.length) {
      this.say('Walkie-talkie', 'Just static. Everybody is already here.', 2.2);
      return;
    }
    if (this.coming) return;
    this.say('Walkie-talkie', isKid(me) ? `${FAMILY[missing[0]].name}: "${WALKIE[missing[0] as 'natalie' | 'jay'].answer}"` : GROWNUP_WALKIE, 3.2);
    this.coming = { who: missing, t: 2.6 };
  }

  /** What you can see through the knothole, from what's really going on outside. */
  private peek(): string {
    const h = this.hub;
    const near = (p: { x: number; y: number }, r: number) => Math.hypot(p.x - 1150, p.y - 960) < r;
    const cat = h.cats.find((c) => c.state === 'rest' && c.lift === 0 && near(c, 420));
    if (cat) return `${cat.name}, ${cat.personality === 'sleepy' ? 'fast asleep' : 'washing a paw'}, with no idea anybody is watching.`;
    const hen = h.flock.hens.find((x) => x.state !== 'roost' && near(x, 500));
    if (hen) return hen.rooster ? 'The rooster, strutting about like he owns the place.' : 'A hen, pecking at nothing, very seriously.';
    if (h.weather.rain > 0.2) return 'Rain dripping off the leaves, and the lawn going shiny.';
    return 'A bit of the front lawn and a lot of sky.';
  }

  /** Barn cats up on the treehouse platform right now. */
  private perched() {
    return this.hub.cats.filter((c) => c.lift > 0 && TREEHOUSE_PERCHES.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 10));
  }

  /* --- Drawing ------------------------------------------------------------------------- */

  frame(dt: number, _alpha: number, paused: boolean): void {
    void dt;
    const g = this.ctx.canvas.getContext('2d')!;
    if (!this.tapped && this.clock > 2.5 && this.mode === 'room') this.ctx.hint.set('Tap anything to have a closer look.');
    if (this.mode === 'lookout') {
      this.renderLookout(g);
      return;
    }
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.controls.pointerMode = !paused;
    this.renderRoom(g);
    if (this.mode === 'telescope') this.renderTelescope(g);
    this.drawButton(g, this.mode === 'telescope' ? 'Back' : 'Climb down');
  }

  private renderLookout(g: Ctx): void {
    const v = this.hubView;
    v.cam.x = this.look.x;
    v.cam.y = this.look.y;
    v.cam.zoom = v.baseZoom() * 1.35;
    v.clampCam();
    v.effects(0);
    v.render(1);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // The binoculars: two round lenses, everything else dark.
    const r = Math.min(this.w * 0.3, this.h * 0.36);
    const cy = this.insetTop + (this.h - this.insetTop) / 2 - 10;
    const cx = this.w / 2;
    g.save();
    g.beginPath();
    g.rect(0, 0, this.w, this.h);
    // One outline around both lenses, so the overlap stays clear under even-odd.
    const a = Math.acos(0.78);
    g.moveTo(cx, cy + r * Math.sin(a));
    g.arc(cx - r * 0.78, cy, r, a, Math.PI * 2 - a);
    g.arc(cx + r * 0.78, cy, r, Math.PI + a, Math.PI * 3 - a);
    g.closePath();
    g.fillStyle = 'rgba(24,18,12,0.94)';
    g.fill('evenodd');
    for (const sx of [-1, 1]) {
      const vg = g.createRadialGradient(cx + sx * r * 0.78, cy, r * 0.82, cx + sx * r * 0.78, cy, r);
      vg.addColorStop(0, 'rgba(24,18,12,0)');
      vg.addColorStop(1, 'rgba(24,18,12,0.45)');
      g.fillStyle = vg;
      g.beginPath();
      g.arc(cx + sx * r * 0.78, cy, r, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    this.drawButton(g, 'Back');
  }

  private renderTelescope(g: Ctx): void {
    const dark = this.light().dark;
    const r = Math.min(this.w, this.h) * 0.38;
    const cx = this.w / 2;
    const cy = this.insetTop + (this.h - this.insetTop) / 2 - 20;
    g.save();
    g.fillStyle = 'rgba(24,18,12,0.92)';
    g.fillRect(0, 0, this.w, this.h);
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.clip();
    const sky = g.createLinearGradient(0, cy - r, 0, cy + r);
    if (dark > 0.35) {
      sky.addColorStop(0, '#1a2140');
      sky.addColorStop(1, '#343c6a');
    } else {
      sky.addColorStop(0, '#7fb6e0');
      sky.addColorStop(1, '#cfe6f4');
    }
    g.fillStyle = sky;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    // The moon, up in the daytime as often as not.
    g.beginPath();
    g.arc(cx + r * 0.32, cy - r * 0.28, r * 0.2, 0, Math.PI * 2);
    g.fillStyle = dark > 0.35 ? '#f4eed8' : 'rgba(255,255,255,0.75)';
    g.fill();
    g.fillStyle = dark > 0.35 ? 'rgba(180,172,150,0.5)' : 'rgba(190,200,215,0.45)';
    for (const [mx, my, mr] of [
      [0.26, -0.33, 0.04],
      [0.38, -0.22, 0.05],
      [0.3, -0.18, 0.025],
    ]) {
      g.beginPath();
      g.arc(cx + r * mx, cy + r * my, r * mr, 0, Math.PI * 2);
      g.fill();
    }
    if (dark > 0.35) {
      for (let i = 0; i < 70; i++) {
        const x = cx - r + hash2(i, 1, 4) * r * 2;
        const y = cy - r + hash2(i, 2, 4) * r * 2;
        const tw = 0.5 + 0.5 * Math.sin(this.clock * (1 + hash2(i, 3, 4) * 3) + i);
        g.fillStyle = `rgba(255,250,230,${0.35 + tw * 0.5})`;
        g.fillRect(x, y, 1.6, 1.6);
      }
      // The Big Dipper.
      const dip = [
        [-0.62, 0.1],
        [-0.42, 0.06],
        [-0.26, 0.14],
        [-0.1, 0.22],
        [0.0, 0.42],
        [-0.24, 0.5],
        [-0.3, 0.3],
      ];
      g.strokeStyle = 'rgba(255,250,230,0.25)';
      g.lineWidth = 1;
      g.beginPath();
      dip.forEach(([x, y], i) => (i ? g.lineTo(cx + x * r, cy + y * r) : g.moveTo(cx + x * r, cy + y * r)));
      g.lineTo(cx + dip[3][0] * r, cy + dip[3][1] * r);
      g.stroke();
      g.fillStyle = '#fffbe8';
      for (const [x, y] of dip) {
        g.beginPath();
        g.arc(cx + x * r, cy + y * r, 2.6, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      g.fillStyle = 'rgba(255,255,255,0.8)';
      for (const [x, y, s] of [
        [-0.4, 0.3, 1],
        [-0.15, 0.36, 0.7],
      ]) {
        g.beginPath();
        g.ellipse(cx + (x + Math.sin(this.clock * 0.05) * 0.05) * r, cy + y * r, r * 0.22 * s, r * 0.08 * s, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.strokeStyle = '#3b2a20';
    g.lineWidth = 8;
    g.stroke();
    g.fillStyle = '#fff3d6';
    g.font = `800 15px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(dark > 0.35 ? 'The Big Dipper, right over the barn.' : 'The moon, out in the daytime sky.', cx, cy + r + 30);
  }

  private drawButton(g: Ctx, label: string): void {
    const b = this.backBox();
    g.save();
    g.beginPath();
    g.roundRect(b.x, b.y + 4, b.w, b.h, 23);
    g.fillStyle = 'rgba(59,42,32,0.45)';
    g.fill();
    g.beginPath();
    g.roundRect(b.x, b.y, b.w, b.h, 23);
    g.fillStyle = '#fff3d6';
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = C.ink;
    g.font = `900 16px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    g.restore();
  }

  private renderRoom(g: Ctx): void {
    const L = this.state.look;
    const light = this.light();
    const w = this.hub.weather;
    this.hots = [];
    const hot = (id: Spot, x: number, y: number, ww: number, hh: number) => this.hots.push({ id, x, y, w: ww, h: hh });
    // Plank walls, edge to edge.
    g.fillStyle = '#9a6a3e';
    g.fillRect(0, 0, this.w, this.h);
    g.save();
    g.translate(this.ox, this.oy);
    g.scale(this.s, this.s);
    const left = -this.ox / this.s;
    const right = (this.w - this.ox) / this.s;
    const top = -this.oy / this.s;
    const bottom = (this.h - this.oy) / this.s;
    for (let x = Math.floor(left / 34) * 34; x < right; x += 34) {
      const k = hash2(Math.round(x / 34), 1, 3);
      g.fillStyle = k > 0.66 ? '#a8774a' : k > 0.33 ? '#9c6c40' : '#93633a';
      g.fillRect(x, top, 34, FLOOR - top);
      g.fillStyle = 'rgba(59,42,32,0.35)';
      g.fillRect(x, top, 2, FLOOR - top);
      g.fillStyle = 'rgba(59,42,32,0.4)';
      g.beginPath();
      g.arc(x + 8 + k * 16, 60 + k * 300, 1.6, 0, Math.PI * 2);
      g.fill();
    }
    // Ceiling beam.
    g.fillStyle = '#6e4626';
    g.fillRect(left, top, right - left, 26 - top);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(left, 26, right - left, 6);
    // Floor.
    g.fillStyle = '#b5824f';
    g.fillRect(left, FLOOR, right - left, bottom - FLOOR);
    for (let y = FLOOR + 22; y < bottom; y += 26) {
      g.fillStyle = 'rgba(59,42,32,0.3)';
      g.fillRect(left, y, right - left, 2);
    }
    g.fillStyle = '#6e4626';
    g.fillRect(left, FLOOR - 8, right - left, 10);

    this.drawWindow(g, light, w);
    hot('window', 140, 84, 120, 118);
    this.drawPennants(g, L);
    hot('pennants', 10, 30, 380, 36);
    this.drawSign(g, SIGNS[L.sign % SIGNS.length]);
    hot('sign', 18, 84, 104, 40);
    this.drawDrawings(g, hot);
    this.drawHoop(g);
    hot('hoop', 30, 262, 76, 84);
    this.drawShelf(g, hot);
    this.drawNature(g, hot);
    this.drawCrayons(g, hot);
    this.drawKnothole(g);
    hot('knothole', 346, 268, 28, 24);
    this.drawTelescope(g);
    hot('telescope', 286, 300, 92, 120);
    this.drawRug(g, RUGS[L.rug % RUGS.length]);
    hot('rug', 110, 470, 180, 64);
    this.drawHatch(g);
    hot('hatch', 166, 540, 68, 40);
    this.drawBoard(g, L.secrets.includes('tin'));
    hot('board', 300, 550, 80, 22);
    this.drawCrate(g);
    hot('crate', 290, 432, 90, 66);
    if (this.state.keepsakes?.made.fairyHouse) {
      this.drawFairyDoor(g);
      hot('fairyDoor', 132, 384, 22, 30);
    }
    this.drawBeanbag(g);
    hot('beanbag', 30, 436, 100, 72);
    this.drawWalkie(g);
    hot('walkie', 140, 196, 28, 24);
    hot('binoculars', 200, 192, 50, 22);
    // Cushions, and whoever's up here.
    this.drawCushion(g, 150, 512, '#c8432f');
    this.drawCushion(g, 248, 520, '#2f63c0');
    const cat = this.perched()[0];
    if (cat) {
      g.save();
      g.translate(150, 506);
      g.scale(1.5, 1.5);
      drawKittenFigure(g, { x: 0, y: 0, faceX: 1, coat: cat.coat, pose: 'lie', phase: 0, speed: 0, alarm: 0, happy: false, clock: this.clock, ring: null });
      g.restore();
      hot('cat', 124, 470, 54, 44);
    }
    const seats = [
      { x: 84, y: 486, face: 1 },
      { x: 258, y: 518, face: -1 },
    ];
    this.kids.forEach((who, i) => {
      const st = seats[i];
      g.save();
      g.translate(st.x, st.y);
      g.scale(1.7, 1.7);
      drawPerson(g, FAMILY[who].look, { x: 0, y: this.flapT > 0 && i === this.kids.length - 1 ? this.flapT * 20 : 0, faceX: st.face, speed01: 0, walkPhase: 0, clock: this.clock + i, action: 'none' });
      g.restore();
      hot(i ? 'kid1' : 'kid0', st.x - 22, st.y - 110, 44, 112);
    });
    this.drawLantern(g, L.lantern);
    hot('lantern', 318, 26, 34, 62);
    this.drawShot(g);
    // Light: the time of day through the window, the lantern's warm glow, the odd flash of lightning.
    const lamp = L.lantern ? Math.max(light.lamps, light.dark * 0.9) : 0;
    g.restore();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (light.tint !== '#ffffff' || w.cloud > 0.2) {
      g.save();
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = mixHex(light.tint, '#c9cfdb', w.cloud * 0.25 + w.storm * 0.25);
      g.fillRect(0, 0, this.w, this.h);
      g.restore();
    }
    if (lamp > 0.05) {
      const lx = this.ox + 335 * this.s;
      const ly = this.oy + 70 * this.s;
      const rg = g.createRadialGradient(lx, ly, 10, lx, ly, Math.max(this.w, this.h) * 0.75);
      rg.addColorStop(0, `rgba(255,200,120,${0.4 * lamp})`);
      rg.addColorStop(1, 'rgba(255,200,120,0)');
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = rg;
      g.fillRect(0, 0, this.w, this.h);
      g.restore();
    }
    if (w.flash > 0) {
      g.fillStyle = `rgba(235,240,255,${w.flash * 0.22})`;
      g.fillRect(0, 0, this.w, this.h);
    }
  }

  private drawWindow(g: Ctx, light: Light, w: Weather): void {
    const x = 140;
    const y = 84;
    const ww = 120;
    const hh = 118;
    g.save();
    g.beginPath();
    g.rect(x, y, ww, hh);
    g.clip();
    const sky = g.createLinearGradient(0, y, 0, y + hh);
    const day = mixHex('#9fd0ee', '#c9cfdb', w.cloud * 0.6 + w.storm * 0.3);
    sky.addColorStop(0, mixHex(day, '#2a3160', light.dark));
    sky.addColorStop(1, mixHex(mixHex('#e8f4f8', '#ffd7a4', light.warm * 1.4), '#4b4f80', light.dark));
    g.fillStyle = sky;
    g.fillRect(x, y, ww, hh);
    if (light.dark > 0.4) {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = `rgba(255,250,230,${0.4 + 0.4 * Math.sin(this.clock * 2 + i)})`;
        g.fillRect(x + hash2(i, 1, 9) * ww, y + hash2(i, 2, 9) * hh * 0.5, 1.4, 1.4);
      }
    }
    // Clouds drifting by.
    g.fillStyle = `rgba(255,255,255,${0.5 + w.cloud * 0.3 - light.dark * 0.3})`;
    for (let i = 0; i < 2 + Math.round(w.cloud * 2); i++) {
      const cx = x + ((this.clock * 4 + i * 70) % (ww + 80)) - 40;
      g.beginPath();
      g.ellipse(cx, y + 24 + i * 16, 22, 7, 0, 0, Math.PI * 2);
      g.fill();
    }
    // The far treeline and the lawn.
    g.fillStyle = mixHex('#4f7f3a', '#1d2a28', light.dark * 0.8);
    g.beginPath();
    g.moveTo(x, y + hh);
    for (let i = 0; i <= 10; i++) g.lineTo(x + (ww * i) / 10, y + hh * 0.66 - hash2(i, 5, 2) * 16);
    g.lineTo(x + ww, y + hh);
    g.fill();
    g.fillStyle = mixHex('#8dc25a', '#2a3a2a', light.dark * 0.8);
    g.fillRect(x, y + hh * 0.84, ww, hh * 0.2);
    if (w.rain > 0.05) {
      g.strokeStyle = `rgba(220,232,245,${0.25 + w.rain * 0.4})`;
      g.lineWidth = 1;
      for (let i = 0; i < 24 * w.rain + 4; i++) {
        const rx = x + ((hash2(i, 1, 6) * ww + this.clock * 60) % ww);
        const ry = y + ((hash2(i, 2, 6) * hh + this.clock * 420) % hh);
        g.beginPath();
        g.moveTo(rx, ry);
        g.lineTo(rx - 3, ry + 10);
        g.stroke();
      }
    }
    if (w.rainbow > 0.05 && light.dark < 0.3) {
      ['#e04646', '#f2b33a', '#ffd34d', '#6a9a3e', '#3f93bd', '#7b4a8c'].forEach((col, i) => {
        g.beginPath();
        g.arc(x + ww * 0.6, y + hh * 0.9, 70 - i * 4, Math.PI, Math.PI * 2);
        g.strokeStyle = col;
        g.globalAlpha = w.rainbow * 0.4;
        g.lineWidth = 4;
        g.stroke();
      });
      g.globalAlpha = 1;
    }
    g.restore();
    // Frame and cross bars.
    g.strokeStyle = '#5a3a22';
    g.lineWidth = 9;
    g.strokeRect(x, y, ww, hh);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x + ww / 2, y);
    g.lineTo(x + ww / 2, y + hh);
    g.moveTo(x, y + hh / 2);
    g.lineTo(x + ww, y + hh / 2);
    g.stroke();
    // Sill.
    g.fillStyle = '#7a5434';
    g.fillRect(x - 12, y + hh + 2, ww + 24, 10);
    // Binoculars on the sill.
    g.save();
    g.translate(222, 200);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.roundRect(s * 9 - 7, -8, 14, 16, 4);
      g.fillStyle = '#2f2e33';
      g.fill();
      g.beginPath();
      g.arc(s * 9, -8, 5.5, 0, Math.PI * 2);
      g.fillStyle = '#5c6a7a';
      g.fill();
    }
    g.fillStyle = '#2f2e33';
    g.fillRect(-3, -5, 6, 8);
    g.restore();
  }

  private drawWalkie(g: Ctx): void {
    g.save();
    g.translate(152, 204);
    g.beginPath();
    g.roundRect(-8, -14, 16, 22, 3);
    g.fillStyle = '#f2c64a';
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 1.4;
    g.stroke();
    g.fillStyle = C.ink;
    g.fillRect(4, -24, 2, 10);
    for (let i = 0; i < 3; i++) g.fillRect(-5, -10 + i * 3, 10, 1.2);
    // A little red light when somebody's on their way.
    g.beginPath();
    g.arc(-4, 4, 1.8, 0, Math.PI * 2);
    g.fillStyle = this.coming && Math.sin(this.clock * 10) > 0 ? '#e04646' : '#7a2a20';
    g.fill();
    g.restore();
  }

  private drawPennants(g: Ctx, L: TreehouseLook): void {
    const cols = PENNANTS[L.pennant % PENNANTS.length].colors;
    const n = 11;
    const at = (t: number) => ({ x: 12 + t * 376, y: 36 + Math.sin(t * Math.PI) * 22 });
    g.strokeStyle = '#3b2a20';
    g.lineWidth = 1.4;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const p = at(i / 40);
      if (i) g.lineTo(p.x, p.y);
      else g.moveTo(p.x, p.y);
    }
    g.stroke();
    for (let i = 0; i < n; i++) {
      const a = at((i + 0.15) / n);
      const b = at((i + 0.85) / n);
      const sway = Math.sin(this.clock * 1.4 + i) * 1.5;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.lineTo((a.x + b.x) / 2 + sway, (a.y + b.y) / 2 + 22);
      g.closePath();
      g.fillStyle = cols[i % cols.length];
      g.fill();
      g.strokeStyle = 'rgba(59,42,32,0.6)';
      g.lineWidth = 1;
      g.stroke();
    }
  }

  private drawSign(g: Ctx, text: string): void {
    g.save();
    g.translate(70, 104);
    g.rotate(-0.04);
    g.beginPath();
    g.roundRect(-50, -18, 100, 36, 4);
    g.fillStyle = '#e8d6ad';
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#c8432f';
    g.font = `900 ${text.length > 10 ? 11 : 14}px ${SLAB}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 0, 1);
    g.fillStyle = '#6e4626';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(s * 42, -11, 2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  /** One drawing per animal in the field guide, pinned up beside the window (the newest six). */
  private drawDrawings(g: Ctx, hot: (id: Spot, x: number, y: number, w: number, h: number) => void): void {
    const seen = this.state.wildlife.filter((id) => species(id)).slice(-6);
    if (!seen.length) {
      hot('drawings', 18, 136, 104, 112);
      return;
    }
    seen.forEach((id, i) => {
      const x = 22 + (i % 2) * 52;
      const y = 138 + Math.floor(i / 2) * 40;
      g.save();
      g.translate(x + 22, y + 17);
      g.rotate((hash2(i, 1, 2) - 0.5) * 0.18);
      g.fillStyle = '#fffaf0';
      g.fillRect(-22, -16, 44, 33);
      g.strokeStyle = 'rgba(59,42,32,0.35)';
      g.lineWidth = 1;
      g.strokeRect(-22, -16, 44, 33);
      g.save();
      g.scale(0.62, 0.62);
      g.translate(0, 18);
      drawWild(g, id as SpeciesId, { x: 0, y: 0, z: id === 'vulture' ? 0 : 0, faceX: i % 2 ? -1 : 1, run: false, walk: false, act: 0, phase: 0, clock: 0.3, tint: 0, alpha: 0.9 });
      g.restore();
      g.beginPath();
      g.arc(0, -14, 2.2, 0, Math.PI * 2);
      g.fillStyle = '#c8432f';
      g.fill();
      g.restore();
      hot(`drawing:${id}`, x, y, 44, 34);
    });
  }

  private drawHoop(g: Ctx): void {
    g.save();
    g.translate(68, 290);
    g.fillStyle = '#fffaf0';
    g.fillRect(-30, -26, 60, 40);
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    g.strokeRect(-30, -26, 60, 40);
    g.strokeStyle = '#c8432f';
    g.strokeRect(-12, -12, 24, 16);
    g.beginPath();
    g.ellipse(0, 16, 15, 4, 0, 0, Math.PI * 2);
    g.strokeStyle = '#e8963f';
    g.lineWidth = 3;
    g.stroke();
    const jig = this.netT > 0 ? Math.sin(this.netT * 30) * 3 : 0;
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(i * 6.5, 18);
      g.lineTo(i * 4 + jig, 40);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-10 + jig, 30);
    g.lineTo(10 + jig, 30);
    g.stroke();
    g.restore();
  }

  private drawShot(g: Ctx): void {
    const s = this.shot;
    if (!s) return;
    const k = Math.min(1, s.t / 0.75);
    const x = 220 + (68 + (s.swish ? 0 : 14) - 220) * k;
    const y = 470 + (300 - 470) * k - Math.sin(Math.PI * k) * 130;
    g.beginPath();
    g.arc(x, y, 7, 0, Math.PI * 2);
    g.fillStyle = '#e8963f';
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 1.5;
    g.stroke();
  }

  /** The treasure shelf: every creek find so far, in the order they turned up. */
  private drawShelf(g: Ctx, hot: (id: Spot, x: number, y: number, w: number, h: number) => void): void {
    g.fillStyle = '#6e4626';
    for (const y of [160, 236]) {
      g.fillRect(280, y, 108, 8);
      g.fillStyle = 'rgba(0,0,0,0.2)';
      g.fillRect(280, y + 8, 108, 4);
      g.fillStyle = '#6e4626';
    }
    hot('shelf', 278, 110, 112, 140);
    this.state.treasures.slice(0, 10).forEach((id, i) => {
      const x = 292 + (i % 5) * 21;
      const y = i < 5 ? 160 : 236;
      drawTreasure(g, id as TreasureId, x, y);
      hot(`treasure:${id}`, x - 10, y - 30, 20, 30);
    });
  }

  /** A plank under the window for the best things found outside, one of each, as they turn up. */
  private drawNature(g: Ctx, hot: (id: Spot, x: number, y: number, w: number, h: number) => void): void {
    const finds = this.state.keepsakes?.finds ?? [];
    if (!finds.length) return;
    g.fillStyle = '#6e4626';
    g.fillRect(140, 268, 124, 7);
    g.fillStyle = 'rgba(0,0,0,0.2)';
    g.fillRect(140, 275, 124, 3);
    hot('nature', 140, 240, 124, 38);
    finds.slice(0, 10).forEach((id, i) => {
      const x = 148 + i * 12;
      drawFind(g, id, x, 268);
      hot(`find:${id}`, x - 6, 248, 12, 20);
    });
  }

  /** Crayon pictures from afternoons at the big table, taped up in a row (the newest four). */
  private drawCrayons(g: Ctx, hot: (id: Spot, x: number, y: number, w: number, h: number) => void): void {
    const n = Math.min(4, this.state.keepsakes?.made.drawing ?? 0);
    for (let i = 0; i < n; i++) {
      const x = 146 + i * 30;
      const y = 300 + (i % 2) * 8;
      g.save();
      g.translate(x + 13, y + 11);
      g.rotate((hash2(i, 4, 9) - 0.5) * 0.2);
      g.fillStyle = '#fffaf0';
      g.fillRect(-13, -11, 26, 22);
      g.strokeStyle = 'rgba(59,42,32,0.3)';
      g.lineWidth = 0.8;
      g.strokeRect(-13, -11, 26, 22);
      // Tape.
      g.fillStyle = 'rgba(240,226,170,0.8)';
      g.fillRect(-4, -13, 8, 4);
      crayon(g, i);
      g.restore();
      hot(`crayon:${i}`, x, y, 26, 22);
    }
  }

  /** The little painted door, once there's a fairy house down by the creek. */
  private drawFairyDoor(g: Ctx): void {
    g.save();
    g.translate(143, 412);
    g.beginPath();
    g.moveTo(-8, 0);
    g.lineTo(-8, -18);
    g.quadraticCurveTo(0, -27, 8, -18);
    g.lineTo(8, 0);
    g.closePath();
    g.fillStyle = '#4f8a5a';
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 1.2;
    g.stroke();
    g.beginPath();
    g.arc(4, -9, 1.6, 0, Math.PI * 2);
    g.fillStyle = '#e8b84a';
    g.fill();
    g.restore();
  }

  private drawKnothole(g: Ctx): void {
    g.beginPath();
    g.ellipse(360, 280, 9, 7, 0.2, 0, Math.PI * 2);
    g.fillStyle = '#5a3a22';
    g.fill();
    g.beginPath();
    g.ellipse(360, 280, 4.5, 3.5, 0.2, 0, Math.PI * 2);
    g.fillStyle = mixHex('#fff3d6', '#2a3160', this.light().dark);
    g.fill();
  }

  private drawTelescope(g: Ctx): void {
    g.save();
    g.translate(332, 412);
    g.strokeStyle = '#3b2a20';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -60);
    g.lineTo(-24, 0);
    g.moveTo(0, -60);
    g.lineTo(24, 0);
    g.moveTo(0, -60);
    g.lineTo(2, 2);
    g.stroke();
    g.translate(0, -62);
    g.rotate(-0.7);
    g.beginPath();
    g.roundRect(-34, -7, 68, 14, 4);
    g.fillStyle = '#2f63c0';
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#f2c64a';
    g.fillRect(-36, -8, 6, 16);
    g.fillRect(16, -7, 4, 14);
    g.restore();
  }

  private drawRug(g: Ctx, r: { base: string; stripe: string }): void {
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(200, 500, 96 - i * 20, 32 - i * 7, 0, 0, Math.PI * 2);
      g.fillStyle = i % 2 ? r.stripe : r.base;
      g.fill();
    }
    g.beginPath();
    g.ellipse(200, 500, 96, 32, 0, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(59,42,32,0.5)';
    g.lineWidth = 2;
    g.stroke();
  }

  private drawHatch(g: Ctx): void {
    g.fillStyle = '#5a3a22';
    g.fillRect(166, 546, 68, 34);
    g.fillStyle = '#2a1a10';
    g.fillRect(172, 552, 56, 28);
    g.fillStyle = '#9a6a3e';
    for (let i = 0; i < 2; i++) g.fillRect(176, 560 + i * 11, 48, 4);
  }

  private drawBoard(g: Ctx, open: boolean): void {
    g.save();
    g.translate(340, 560);
    g.rotate(open ? -0.05 : -0.02);
    g.fillStyle = open ? '#a87648' : '#b98a58';
    g.fillRect(-38, -6, 76, 12);
    g.strokeStyle = 'rgba(59,42,32,0.55)';
    g.lineWidth = 1.2;
    g.strokeRect(-38, -6, 76, 12);
    g.fillStyle = '#7a7470';
    g.fillRect(30, -9, 2.4, 6);
    g.restore();
  }

  private drawCrate(g: Ctx): void {
    g.save();
    g.translate(335, 470);
    g.fillStyle = '#c99a62';
    g.fillRect(-42, -26, 84, 52);
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    g.strokeRect(-42, -26, 84, 52);
    g.fillStyle = 'rgba(59,42,32,0.25)';
    g.fillRect(-42, -6, 84, 3);
    g.fillRect(-42, 12, 84, 3);
    // Things sticking out of the top.
    g.fillStyle = '#e04646';
    g.beginPath();
    g.arc(-20, -30, 9, Math.PI, 0);
    g.fill();
    g.fillStyle = '#3f9a52';
    g.fillRect(4, -42, 5, 18);
    g.fillStyle = '#f2c64a';
    g.beginPath();
    g.moveTo(18, -26);
    g.lineTo(30, -40);
    g.lineTo(34, -26);
    g.fill();
    g.restore();
  }

  private drawBeanbag(g: Ctx): void {
    g.beginPath();
    g.ellipse(80, 490, 46, 18, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0,0,0,0.2)';
    g.fill();
    g.beginPath();
    g.moveTo(36, 488);
    g.quadraticCurveTo(30, 446, 74, 440);
    g.quadraticCurveTo(122, 444, 124, 488);
    g.quadraticCurveTo(80, 502, 36, 488);
    g.fillStyle = '#7b4a8c';
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    g.stroke();
    g.beginPath();
    g.ellipse(70, 456, 14, 6, -0.3, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fill();
  }

  private drawCushion(g: Ctx, x: number, y: number, col: string): void {
    g.beginPath();
    g.roundRect(x - 26, y - 10, 52, 20, 9);
    g.fillStyle = col;
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(x - 18, y - 5, 20, 3);
  }

  private drawLantern(g: Ctx, on: boolean): void {
    g.save();
    g.translate(335, 26);
    const sway = Math.sin(this.clock * 1.2) * 0.04;
    g.rotate(sway);
    g.strokeStyle = '#3b2a20';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 22);
    g.stroke();
    g.fillStyle = '#2f2e33';
    g.fillRect(-10, 22, 20, 5);
    g.beginPath();
    g.roundRect(-9, 27, 18, 26, 3);
    g.fillStyle = on ? '#ffd98a' : '#8a8478';
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 1.6;
    g.stroke();
    if (on) {
      g.beginPath();
      g.ellipse(0, 41, 3, 5 + Math.sin(this.clock * 9) * 0.6, 0, 0, Math.PI * 2);
      g.fillStyle = '#ff9a3a';
      g.fill();
    }
    g.fillStyle = '#2f2e33';
    g.fillRect(-10, 52, 20, 4);
    g.restore();
  }
}

const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif";
const SLAB = "'Rockwell Extra Bold', Rockwell, 'Roboto Slab', Georgia, serif";
const DRAWN = ['It is mostly legs.', 'Signed, with a heart.', 'Very accurate, except the colours.', 'There is a cat in the corner for no reason.'];

/** A creek treasure, sitting on the shelf at (x, y). */
export function drawTreasure(g: Ctx, id: TreasureId, x: number, y: number): void {
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  g.strokeStyle = C.ink;
  g.lineWidth = 1.2;
  const fs = (c: string) => {
    g.fillStyle = c;
    g.fill();
    g.stroke();
  };
  switch (id) {
    case 'arrowhead':
      g.beginPath();
      g.moveTo(0, -18);
      g.lineTo(6, -4);
      g.lineTo(3, -4);
      g.lineTo(3, 0);
      g.lineTo(-3, 0);
      g.lineTo(-3, -4);
      g.lineTo(-6, -4);
      g.closePath();
      fs('#8c8a86');
      break;
    case 'bottleCap':
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = i % 2 ? 6 : 7;
        g.lineTo(Math.cos(a) * r, -7 + Math.sin(a) * r * 0.5);
      }
      g.closePath();
      fs('#c8432f');
      break;
    case 'toyTruck':
      g.beginPath();
      g.rect(-8, -9, 16, 6);
      g.rect(2, -13, 6, 4);
      fs('#b8562e');
      for (const wx of [-5, 5]) {
        g.beginPath();
        g.arc(wx, -2, 2.4, 0, Math.PI * 2);
        fs('#2f2e33');
      }
      break;
    case 'marble':
      g.beginPath();
      g.arc(0, -6, 6, 0, Math.PI * 2);
      fs('rgba(160,210,230,0.85)');
      g.beginPath();
      g.moveTo(-3, -9);
      g.quadraticCurveTo(0, -5, 3, -3);
      g.strokeStyle = '#e8963f';
      g.lineWidth = 2;
      g.stroke();
      break;
    case 'spur':
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = i % 2 ? 3 : 8;
        g.lineTo(Math.cos(a) * r, -9 + Math.sin(a) * r);
      }
      g.closePath();
      fs('#9a8a6a');
      break;
    case 'blueBottle':
      g.beginPath();
      g.moveTo(-5, 0);
      g.lineTo(-5, -12);
      g.quadraticCurveTo(-5, -16, -2, -17);
      g.lineTo(-2, -22);
      g.lineTo(2, -22);
      g.lineTo(2, -17);
      g.quadraticCurveTo(5, -16, 5, -12);
      g.lineTo(5, 0);
      g.closePath();
      fs('rgba(63,120,200,0.8)');
      break;
    case 'geode':
      g.beginPath();
      g.moveTo(-7, 0);
      g.quadraticCurveTo(-9, -10, -1, -12);
      g.quadraticCurveTo(8, -12, 7, 0);
      g.closePath();
      fs('#9a948a');
      break;
    case 'toenail':
      g.beginPath();
      g.moveTo(-6, 0);
      g.quadraticCurveTo(-8, -12, 2, -14);
      g.quadraticCurveTo(7, -12, 5, -8);
      g.quadraticCurveTo(0, -9, 1, 0);
      g.closePath();
      fs('#b9b0a0');
      break;
    case 'feather':
      g.rotate(-1.2);
      drawFeather(g, 8, 0);
      break;
  }
  g.restore();
}

/** Who found what, by turns. */
const FOUND_BY = ['Natalie found it.', 'Jay found it.', 'They found it together, and agree on that.'];

/** What's in each crayon picture. */
const CRAYONS = [
  'Everybody at Sunday breakfast. Grandpa has a speech bubble that says PANCAKES.',
  'The donkeys, very tall. Their ears go off the top of the page.',
  'The treehouse at night, with the lantern on and a big yellow moon.',
  'Barn 89, in red, with N + J on the door in case anybody forgets whose it is.',
];

function capital(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** A crayon scribble of picture `i` on a 26 x 22 sheet (origin at its middle). */
function crayon(g: Ctx, i: number): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 1.3;
  const line = (col: string, pts: [number, number][]) => {
    g.strokeStyle = col;
    g.beginPath();
    pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  switch (i % 4) {
    case 0:
      // The family in a row, a table line.
      line('#8a5a2e', [
        [-10, 4],
        [10, 4],
      ]);
      for (let k = 0; k < 4; k++) {
        const x = -8 + k * 5.4;
        line(['#c8432f', '#2f63c0', '#3fae5a', '#7a5bc7'][k], [
          [x, 3],
          [x, -2],
        ]);
        g.beginPath();
        g.arc(x, -4, 1.6, 0, Math.PI * 2);
        g.stroke();
      }
      break;
    case 1:
      // Two tall donkeys.
      for (const x of [-5, 5]) {
        line('#8d8f96', [
          [x - 4, 6],
          [x - 4, 0],
          [x + 3, 0],
          [x + 3, 6],
        ]);
        line('#8d8f96', [
          [x + 3, 0],
          [x + 5, -4],
          [x + 4, -10],
        ]);
      }
      break;
    case 2:
      // The treehouse, a moon.
      line('#8a5a2e', [
        [0, 8],
        [0, -2],
      ]);
      line('#c8432f', [
        [-6, -2],
        [6, -2],
        [6, -7],
        [-6, -7],
        [-6, -2],
      ]);
      g.fillStyle = '#f2c53d';
      g.beginPath();
      g.arc(8, -7, 2.6, 0, Math.PI * 2);
      g.fill();
      break;
    default:
      // A red barn.
      line('#c8432f', [
        [-8, 7],
        [-8, -2],
        [0, -8],
        [8, -2],
        [8, 7],
        [-8, 7],
      ]);
      line('#fffaf0', [
        [-3, 7],
        [-3, 1],
      ]);
      line('#c8432f', [
        [-3, 7],
        [-3, 1],
        [3, 1],
        [3, 7],
      ]);
  }
}

/** Something from outside on the nature shelf, standing on the plank at (x, y). */
function drawFind(g: Ctx, id: string, x: number, y: number): void {
  g.save();
  g.translate(x, y);
  g.scale(1.3, 1.3);
  g.strokeStyle = C.ink;
  g.lineWidth = 0.8;
  const blob = (cx: number, cy: number, rx: number, ry: number, fill: string, rot = 0) => {
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  switch (id) {
    case 'robinShell':
      blob(0, -4, 3.2, 4, '#8fd0e0');
      break;
    case 'snailShell':
      blob(0, -3.6, 4, 3.6, '#d9b98a');
      g.beginPath();
      g.arc(0.4, -3.6, 1.8, 0, Math.PI * 1.6);
      g.stroke();
      break;
    case 'clover':
      for (const [cx, cy] of [
        [-1.6, -7],
        [1.6, -7],
        [-1.6, -4],
        [1.6, -4],
      ])
        blob(cx, cy, 1.7, 1.7, '#5f9e3f');
      g.beginPath();
      g.moveTo(0, -4);
      g.lineTo(0.6, 0);
      g.stroke();
      break;
    case 'cicadaShell':
      blob(0, -4, 2.4, 4.2, '#b98a4a');
      blob(0, -8.4, 1.8, 1.4, '#a6783a');
      break;
    case 'quartz':
      g.beginPath();
      g.moveTo(-4, 0);
      g.lineTo(-3, -5);
      g.lineTo(0, -8);
      g.lineTo(3, -4.5);
      g.lineTo(4, 0);
      g.closePath();
      g.fillStyle = '#f2f0ea';
      g.fill();
      g.stroke();
      break;
    case 'redLeaf':
      blob(0, -5, 2.6, 5, '#c8432f', 0.3);
      break;
    case 'pecan':
      blob(0, -3, 2.6, 3, '#7a4e2c');
      break;
    case 'acorn':
      blob(0, -3, 2.4, 3, '#b07a3c');
      blob(0, -5.6, 2.9, 1.5, '#6e4626');
      break;
    case 'pinecone':
      blob(0, -4.4, 3, 4.4, '#8a5a2e');
      g.beginPath();
      for (let k = -6; k <= -2; k += 2) {
        g.moveTo(-2.6, k);
        g.lineTo(2.6, k);
      }
      g.stroke();
      break;
    case 'birdNest':
      blob(0, -2.6, 5.4, 2.8, '#a6824a');
      g.beginPath();
      g.ellipse(0, -3.6, 3.6, 1.2, 0, 0, Math.PI * 2);
      g.fillStyle = '#6e4626';
      g.fill();
      break;
  }
  g.restore();
}
