import { ACTIVITIES } from '../content/activities';
import { FAMILY, PRESENTS, type FamilyId, type HatKind } from '../content/cast';
import { clamp, dist, lerp } from '../core/math';
import { drawDog, drawDonkey } from '../render/animals';
import { drawEmote, drawKittenFigure, star } from '../render/characters';
import { shade } from '../render/furniture';
import { C } from '../render/palette';
import { drawPerson, paintPortrait, type PersonAction } from '../render/people';
import { chimneyTop, type BuildingSprites, type TreeSprites } from '../render/sprites';
import type { TerrainTiles } from '../render/terrain';
import { BIKES, type WheelsId } from '../content/rides';
import { drawMotorcycle, drawMower, drawRide, RIDE_SEAT, type MowerPaint } from '../render/vehicles';
import { WorldView, type Box } from '../render/worldView';
import { MOTO_PARKED, MOTO_RIDERS, MOWER_PARKED, type MotoSeat, type Npc, type Sport } from './family';
import { AIR_TIME, BIG_JUMP, DAD_TRUCK, TRAMPOLINE, type HubEvent, type Homestead } from './homestead';
import type { Critter } from './critters';
import { BARREL_LOOP_R, BARREL_START, BARRELS, HAT_LAWN, HUNT_ITEMS, ORNAMENTS, PORCH_TREE, PUDDLES, RACE_COURSE, RACE_GATE_R, RACE_GATES, RACE_START, RAMPS, ROUNDS_TASKS, type OrnamentDef } from './missions';
import { MOCK_SONGS, VULTURE_ALT } from './wildlife';
import { SETTLE } from './bluebird';
import { drawBluebird, drawVultureShadow, drawWild } from '../render/wildlife';
import { SILLY_HATS } from '../content/hatday';
import { species, TRACKS, TRACKS_WET } from '../content/wildlife';
import { drawChicken } from '../render/animals';
import { drawDigSpot, drawEgg, drawFeather, drawTracks, drawFeed, drawFrog, drawHollow, drawPool, drawRipple, drawRock, drawRunningCreek, drawScuttle, drawStone } from '../render/creekLife';
import { POOLS, ROCKS, STONES } from './creek';
import { blobPoints } from '../world/organic';
import { CREEK, HOLLOW_OAK } from '../world/ranch';
import { towerStones, type AdventureId } from '../content/adventures';
import { traceOutline } from '../render/terrain';
import { drawDirtArt, drawFairyHouse, drawFlowerJar, drawLeafPile, drawRockTower, drawSnowman, drawStickFort } from '../render/keepsakes';

type Ctx = CanvasRenderingContext2D;

export { PORCH_TREE };
/** The tire swing hanging off the big tree on the north lawn. */
export const TIRE_SWING = { x: 1248, y: 330 };


export class HubView extends WorldView {
  hat: HatKind | undefined;
  mowerPaint: MowerPaint = 'red';
  /** What the explorer is riding (Natalie's scooter, Jay's truck, Megan's mower, Jason's bike). */
  ride: WheelsId | null = null;
  /** Screen rect kept clear of the HUD for edge markers. */
  guideRect = { left: 0, top: 0, right: 0, bottom: 0 };
  /** Cats already petted (faint heart under them). */
  petted = new Set<string>();
  /** Who's wearing their Hat Day hat (family ids, and 'dogs'). */
  hatsOn = new Set<string>();
  /** Hat Day is ready and hasn't happened yet: point the way to the front lawn. */
  hatDayCall = false;
  /** Seconds left of the family photo's flash. */
  flashT = 0;
  /** Christmas morning: the presents are out under the porch tree, and these people have opened theirs. */
  presents: Set<string> | null = null;
  /** The explorer's own present is still wrapped: point the way to the tree. */
  presentCall = false;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly hub: Homestead,
    shared?: { tiles: TerrainTiles; trees: TreeSprites; buildings: BuildingSprites },
  ) {
    super(canvas, hub.map, shared);
    this.ambient.donkeys = false;
    // The homestead runs its own flock (see chickens.ts).
    this.ambient.chickens = false;
    this.snapTo(hub.player.x, hub.player.y);
  }

  /** Jump the camera to the explorer, framed the way follow() settles (clear of the HUD and cards). */
  snap(): void {
    this.snapTo(this.hub.player.x, this.hub.player.y);
    this.cam.y += (this.insets.bottom - this.insets.top) / 2 / this.cam.zoom - 20;
    this.clampCam();
  }

  /** Seconds left of the first look round, before the camera has settled on the explorer. */
  private arriveT = 0;

  /** The very first time in: a wide look at the place, then in close on whoever opened it. */
  arrive(): void {
    this.snap();
    if (this.calm || this.overview) return;
    this.arriveT = ARRIVE_S;
    this.cam.zoom *= ARRIVE_ZOOM;
    this.clampCam();
  }

  /** Something the kids made, `k` of the way built. */
  private drawKeepsake(ctx: CanvasRenderingContext2D, id: AdventureId, x: number, y: number, k: number, clock: number): void {
    const made = this.hub.keep.made;
    const building = k < 1 && this.hub.family.adv?.def.id === id;
    // Drawn a touch bigger than life, so they read on a phone.
    const big = KEEPSAKE_SCALE[id] ?? 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(big, big);
    x = 0;
    y = 0;
    switch (id) {
      case 'rockTower':
        {
          // Built up from however tall it already was.
          const was = towerStones(made.rockTower ?? 0);
          const to = building ? towerStones((made.rockTower ?? 0) + 1) : was;
          drawRockTower(ctx, x, y, Math.max(1, Math.round(was + (to - was) * k)));
        }
        break;
      case 'fairyHouse':
        drawFairyHouse(ctx, x, y, made.fairyHouse ?? 1, building && !made.fairyHouse ? k : 1);
        break;
      case 'fort':
        drawStickFort(ctx, x, y, building && !made.fort ? k : 1);
        break;
      case 'dirtArt':
        drawDirtArt(ctx, x, y, building && this.hub.keep.art ? 1 : k);
        break;
      case 'flowers':
        drawFlowerJar(ctx, x, y);
        break;
      case 'leafPile':
        drawLeafPile(ctx, x, y, building && !made.leafPile ? k : 1, clock);
        break;
      case 'snow':
        drawSnowman(ctx, x, y, k);
        break;
    }
    ctx.restore();
  }

  handleEvent(e: HubEvent): void {
    switch (e.type) {
      case 'ornament':
        this.burst('spark', e.x, e.y - 10, C.gold, 100, 16);
        this.floatText(e.x, e.y - 30, `Ornament ${e.count}/8`, '#fff3b0');
        break;
      case 'fetched':
        this.burst('heart', e.x, e.y - 20, '#ef5d84', 40, 4);
        break;
      case 'carrot':
        if (e.ok) this.burst('heart', e.x, e.y - 50, '#ef5d84', 40, 4);
        else this.floatText(e.x, e.y - 70, 'nope', '#ffffff', 12);
        break;
      case 'pet':
        this.burst('heart', e.x, e.y - 18, '#ef5d84', 30, 3);
        this.petted.add(e.cat);
        break;
      case 'pupPet':
        this.burst('heart', e.x, e.y - 14, '#ef5d84', 26, 2);
        break;
      case 'task':
        this.burst('spark', e.x, e.y - 20, C.gold, 90, 14);
        this.ring(e.x, e.y, 70, '#fff3b0');
        break;
      case 'huntItem':
        this.burst('spark', e.x, e.y - 10, C.gold, 100, 18);
        break;
      case 'roundsDone':
        this.confetti();
        break;
      case 'made':
        if (e.text) this.burst('spark', e.x, e.y - 16, C.gold, 80, 10);
        break;
      case 'keepsake':
        if (e.id === 'leafPile') this.burst('dust', e.x, e.y - 6, '#d9862e', 110, 16);
        else if (e.id === 'snow') this.burst('spark', e.x, e.y - 20, '#ffffff', 50, 6);
        else this.burst('spark', e.x, e.y - 12, '#fff3b0', 50, 5);
        break;
      case 'kidsFx':
        if (e.kind === 'splash') {
          this.burst('spark', e.x, e.y - 4, '#a6e0ef', 80, 6);
          this.ring(e.x, e.y, 18, '#d8f2fa');
        } else if (e.kind === 'rustle') this.burst('dust', e.x, e.y - 4, '#c9a46a', 50, 5);
        break;
      case 'splash':
        this.burst('spark', e.x, e.y - 4, '#a6e0ef', e.big ? 120 : 80, e.big ? 9 : 5);
        this.ring(e.x, e.y, e.big ? 30 : 20, '#d8f2fa');
        break;
      case 'hop':
        this.burst('dust', e.x, e.y, '#d8c49a', 70, 6);
        break;
      case 'wild':
        this.ring(e.x, e.y, 46, '#fff3b0');
        this.floatText(e.x, e.y - 40, species(e.species)?.name ?? '', '#fff3b0', 12);
        break;
      case 'barrelRound':
        this.burst('spark', e.x, e.y - 20, C.gold, 100, 14);
        this.ring(e.x, e.y, 60, '#fff3b0');
        break;
      case 'barrelKnock':
        this.floatText(e.x, e.y - 44, '+5', '#ffd0c8', 15);
        this.burst('dust', e.x, e.y, '#e8d4a6', 60, 6);
        break;
      case 'barrelsDone':
      case 'seekDone':
        this.confetti();
        break;
      case 'seekFound':
        this.burst('spark', e.x, e.y - 30, C.gold, 110, 16);
        this.floatText(e.x, e.y - 76, 'Found you!', '#fff3b0', 14);
        break;
      case 'ants':
        this.floatText(e.x, e.y - 70, 'OUCH!', '#ffd0c8', 15);
        this.burst('dust', e.x, e.y, '#b5482e', 50, 8);
        break;
      case 'tumbleweed':
        this.burst('dust', e.x, e.y, '#d8c49a', 60, 6);
        break;
      case 'hen':
        if (e.what === 'scatter') this.burst('spark', e.x, e.y - 10, '#fffaf0', 70, 6);
        else if (e.what === 'lay') this.floatText(e.x, e.y - 26, 'bawk bawk BAWK', '#fff3b0', 11);
        else if (e.what === 'crow') this.floatText(e.x, e.y - 30, 'cock-a-doodle-doo!', '#fff3b0', 12);
        break;
      case 'feed':
        this.burst('grass', e.x, e.y, '#e8c56a', 60, 10);
        break;
      case 'egg':
        this.burst('spark', e.x, e.y - 6, C.gold, 60, 6);
        break;
      case 'frog':
        if (!e.croak) this.burst('spark', e.x, e.y - 3, '#a6e0ef', 50, 5);
        break;
      case 'rock':
        this.burst('dust', e.x, e.y, '#a8714a', 40, 4);
        break;
      case 'treasure':
        this.burst('spark', e.x, e.y - 10, C.gold, 110, 16);
        this.ring(e.x, e.y, 50, '#fff3b0');
        break;
      case 'dogPet':
        this.burst(e.brush ? 'dust' : 'heart', e.x, e.y - 22, e.brush ? '#e6dccb' : '#ef5d84', 34, e.brush ? 5 : 3);
        break;
      case 'brush':
        this.burst('dust', e.x, e.y - 30, '#cdb48c', 40, 6);
        this.burst('heart', e.x, e.y - 60, '#ef5d84', 30, 2);
        break;
      case 'play':
        if (e.ok) this.burst('grass', e.x, e.y - 4, '#9cc95a', 50, 6);
        break;
      case 'shake':
        this.burst('spark', e.x, e.y - 16, '#a6e0ef', 110, 14);
        break;
      case 'zoomies':
        this.burst('dust', e.x, e.y, '#d8c49a', 70, 8);
        break;
      default:
        break;
    }
  }

  private dustT = 0;
  /** Drawn behind the title screen: no pointers to things to go and do. */
  backdrop = false;
  /** Seconds until the next note drifts up off Grandpa while he hums. */
  private humT = 0;
  private swing = { a: 0, v: 0 };

  update(dt: number, mode: 'title' | 'play'): void {
    const h = this.hub;
    const p = h.player;
    this.backdrop = mode === 'title';
    if (mode === 'title') this.drift(dt, 1250, 1500, 520, 900);
    else {
      this.arriveT = Math.max(0, this.arriveT - dt);
      const t = Math.min(1, this.arriveT / ARRIVE_EASE_S);
      const wide = t * t * (3 - 2 * t);
      this.follow(p.x, p.y, p.vx, p.vy, dt, 1 + (ARRIVE_ZOOM - 1) * wide);
    }
    // A dust trail behind a ride going flat out (not while it's in the air).
    const sp = Math.hypot(p.vx, p.vy);
    this.dustT -= dt;
    if (this.ride && sp > 200 && h.airT <= 0 && this.dustT <= 0 && !h.gathered) {
      this.dustT = 0.07;
      this.push({ kind: 'dust', x: p.x - (p.vx / sp) * 18 + (Math.random() - 0.5) * 8, y: p.y + 1, vx: -p.vx * 0.08, vy: -10, life: 0.55, max: 0.55, size: 5 + Math.random() * 4, color: h.onPath ? '#e2cc9c' : '#cfe3a8' });
    }
    // The tire swing: brush past it and it swings, then settles.
    const s = this.swing;
    const d = dist(p, TIRE_SWING);
    if (d < 34 && sp > 40) s.v += (p.vx / 260) * dt * 6;
    s.v += -s.a * 9 * dt;
    s.v *= Math.exp(-dt * 0.6);
    s.a += s.v * dt;
    // Grandpa humming: a note drifts up off him now and then.
    const hum = h.hummer();
    this.humT -= dt;
    if (hum && this.humT <= 0) {
      this.humT = 0.35 + Math.random() * 0.3;
      const tall = 64 * FAMILY.grandpa.look.scale;
      this.push({ kind: 'note', x: hum.x + 8 + Math.random() * 6, y: hum.y - tall - 4, vx: 8 + Math.random() * 10, vy: -24, life: 2, max: 2, size: 5.6, color: '#3b2a20', rot: Math.random() * 6 });
    }
    // His chihuahuas, beside themselves to see him.
    if (h.explorer === 'grandpa') {
      for (const d of h.pups) if (d.heartT > 0 && d.state !== 'inside' && Math.random() < dt * 1.2) this.burst('heart', d.x, d.y - 22, '#ef5d84', 30);
    }
    this.effects(dt);
  }

  /**
   * The camera flash and whatever is in the air (sparkle, confetti). These keep moving on their
   * own while a scene holds everyone still, so the Hat Day photo's flash fades and its confetti falls.
   */
  effects(dt: number): void {
    this.flashT = Math.max(0, this.flashT - dt);
    this.updateParticles(dt);
  }

  render(alpha: number): void {
    const h = this.hub;
    const p = h.player;
    const px = lerp(p.px, p.x, alpha);
    const py = lerp(p.py, p.y, alpha);
    const clock = h.clock;
    const me = FAMILY[h.explorer].look;
    const sp = Math.hypot(p.vx, p.vy);
    const riding = !h.gathered ? this.ride : null;
    // Bouncing on the trampoline: lifted off the mat, with a shadow left on it.
    const lift = h.trampolineLift() + h.ouchLift();
    // Airborne off a ramp.
    const air = riding ? h.airLift() : 0;
    const spin = p.walkPhase * 2;
    const bike = BIKES[h.explorer];
    const pedalling = riding === 'bike';
    const drawMe = (ctx: Ctx, ghost: boolean) => {
      // Seen through a tree or a roof, a ride shows as itself (a see-through rider would show through its body).
      if (ghost && riding) {
        drawRide(ctx, riding, px, py - air, p.faceX, false, spin, bike);
        drawRide(ctx, riding, px, py - air, p.faceX, true, spin, bike);
        return;
      }
      if (air > 0 && !ghost) {
        ctx.beginPath();
        ctx.ellipse(px, py + 1, 24 - air * 0.25, 4.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fill();
      }
      // On a ride: aboard, hands on the bars (or the wheel), wheels turning.
      if (riding && !ghost) drawRide(ctx, riding, px, py - air, p.faceX, false, spin, bike);
      if (lift > 0 && !ghost) {
        ctx.beginPath();
        ctx.ellipse(px, py - TRAMPOLINE.mat, 11 - (lift - TRAMPOLINE.mat) * 0.08, 3.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fill();
      }
      // Jay doesn't just jump on the trampoline: he flips.
      const flip = h.explorer === 'jay' && h.bigJumpT > 0 && !riding ? (1 - h.bigJumpT / BIG_JUMP) * Math.PI * 2 * -p.faceX : 0;
      if (flip) {
        ctx.save();
        ctx.translate(px, py - lift - 30);
        ctx.rotate(flip);
        ctx.translate(-px, -(py - lift - 30));
      }
      drawPerson(ctx, me, {
        x: px,
        y: riding ? py - air - RIDE_SEAT[riding] : py - lift,
        faceX: p.faceX,
        // Exploring as Grandpa: standing still is more of a suggestion.
        // On a bicycle the legs keep turning; on anything else they stay put.
        speed01: pedalling ? clamp(sp / p.maxSpeed, 0, 1) * 0.45 : riding ? 0 : h.explorer === 'grandpa' && sp < 5 && lift === 0 ? 0.14 : clamp(sp / p.maxSpeed, 0, 1),
        walkPhase: h.explorer === 'grandpa' && sp < 5 && !riding ? clock * 7 : p.walkPhase * 0.85,
        clock,
        action: p.throwT > 0 ? 'throw' : riding ? (air > 8 ? 'cheer' : 'point') : h.bigJumpT > 0 ? 'cheer' : 'none',
        actionT: p.throwT / 0.5,
        hat: this.hat ?? this.sillyHat(h.explorer),
        hold: h.mission?.kind === 'rounds' && h.mission.done.has('eggs') && !h.mission.done.has('kitchen') ? 'basket' : null,
        ghost: ghost || !!riding || lift > 0,
      });
      if (flip) ctx.restore();
      if (riding && !ghost) drawRide(ctx, riding, px, py - air, p.faceX, true, spin, bike);
    };
    const m = h.mission;

    this.renderFrame({
      clock,
      focus: { x: px, y: py },
      ground: (ctx, v) => {
        // Soft rings where activities start (not while the family is gathered).
        if (!m && !h.gathered) {
          for (const a of ACTIVITIES) {
            if (a.id === 'race' && !h.raceOpen) continue;
            if (!a.fixed && onOuting(h, a.who)) continue;
            // The ring goes wherever the person is (Megan on the mower gets a bigger one).
            const st = h.stationPos(a);
            if (!inBox(st, v, 80)) continue;
            const near = h.nearStation?.id === a.id;
            const riding = a.who === 'megan' && h.family.mow && h.family.mow.phase !== 'walk';
            ctx.beginPath();
            ctx.ellipse(st.x, st.y + 4, riding ? 58 : 46, riding ? 26 : 18, 0, 0, Math.PI * 2);
            ctx.fillStyle = near ? 'rgba(255,236,150,0.45)' : 'rgba(255,248,220,0.22)';
            ctx.fill();
            ctx.setLineDash([7, 6]);
            ctx.lineDashOffset = -clock * 10;
            ctx.strokeStyle = near ? 'rgba(255,246,200,0.95)' : 'rgba(255,248,220,0.55)';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        // Hat Day: a glow under the big tree once the whole family is beaten.
        if (!m && !h.gathered && h.hatDayOpen && inBox(HAT_LAWN, v, 80)) {
          const near = h.action?.kind === 'hatday';
          ctx.beginPath();
          ctx.ellipse(HAT_LAWN.x, HAT_LAWN.y, 70, 28, 0, 0, Math.PI * 2);
          ctx.fillStyle = near ? 'rgba(255,236,150,0.45)' : 'rgba(255,248,220,0.24)';
          ctx.fill();
          ctx.setLineDash([7, 6]);
          ctx.lineDashOffset = -clock * 10;
          ctx.strokeStyle = 'rgba(255,246,200,0.9)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        // Vulture shadows sliding over the ground.
        for (const w of h.wild) if (w.sp === 'vulture' && inBox(w, v, 40)) drawVultureShadow(ctx, w.x, w.y);
        // Rain puddles.
        // They spread after rain.
        const wet = h.weather.wet;
        for (const q of PUDDLES) if (inBox(q, v, 40)) drawPuddle(ctx, q.x, q.y, q.rx * (1 + wet * 0.45), q.ry * (1 + wet * 0.45), clock, h.weather.rain);
        // The creek: water over the rocks after rain, the tadpole pools, the stepping stones, rocks to turn over, things in the banks.
        if (v.x0 < 950 && v.y1 > 1850) {
          drawRunningCreek(ctx, CREEK, wet, clock);
          for (const q of POOLS) if (inBox(q, v, 40)) drawPool(ctx, q, clock, dist(p, q) < 160 ? p : null, wet);
          STONES.forEach((s2, i) => inBox(s2, v, 20) && drawStone(ctx, s2, i));
          ROCKS.forEach((r, i) => inBox(r, v, 30) && drawRock(ctx, r, h.creek.flipped[i]));
          h.creek.digs(h.treasures).forEach((d, i) => inBox(d, v, 20) && drawDigSpot(ctx, d, d.rain, clock, i));
          for (const r of h.creek.ripples) if (inBox(r, v, 30)) drawRipple(ctx, r.x, r.y, r.t, r.big);
          if (h.feather && inBox(h.feather, v, 20)) drawFeather(ctx, h.feather.x, h.feather.y);
        }
        // Footprints in the mud after rain, fading as it dries.
        if (wet > TRACKS_WET * 0.8) for (const t of TRACKS) if (inBox(t, v, 40)) drawTracks(ctx, t.kind, t.x, t.y, t.a, (wet - TRACKS_WET * 0.8) / 0.15);
        // Scratch grains, and eggs where the hens left them.
        const fd = h.flock.feed;
        if (fd && inBox(fd, v, 40)) drawFeed(ctx, fd.x, fd.y, fd.t);
        for (const e of h.flock.eggs) if (inBox(e, v, 20)) drawEgg(ctx, e.x, e.y, e.brown);
        // Dirt kickers on the Loop.
        for (const r of RAMPS) if (inBox(r, v, 60)) drawRamp(ctx, r.x, r.y, r.dir);
        if (m?.kind === 'race') {
          // Arrows on the ground along the next stretch of the Loop.
          const from = m.gate === 0 ? RACE_START : RACE_COURSE[m.gate - 1];
          const ahead = [from, ...RACE_COURSE.slice(m.gate, m.gate + 3)];
          drawTrackArrows(ctx, ahead, clock, v);
          // The next gate glows; the one after is faint, so you can see where you're headed.
          for (let i = m.gate; i < Math.min(RACE_COURSE.length, m.gate + 2); i++) {
            const g = RACE_COURSE[i];
            if (!inBox(g, v, 80)) continue;
            const next = i === m.gate;
            const pulse = 0.5 + 0.5 * Math.sin(clock * 5);
            ctx.beginPath();
            ctx.ellipse(g.x, g.y, RACE_GATE_R, RACE_GATE_R * 0.42, 0, 0, Math.PI * 2);
            ctx.fillStyle = next ? `rgba(255,220,110,${0.3 + pulse * 0.2})` : 'rgba(255,255,255,0.14)';
            ctx.fill();
            ctx.setLineDash(next ? [] : [6, 6]);
            ctx.strokeStyle = next ? '#fff3b0' : 'rgba(255,255,255,0.5)';
            ctx.lineWidth = next ? 3.5 : 2;
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        if (m?.kind === 'barrels') {
          // The next barrel glows, with a ring that fills as you go round it; then the gate.
          const pulse = 0.5 + 0.5 * Math.sin(clock * 5);
          if (m.next < BARRELS.length) {
            const b = BARRELS[m.next];
            ctx.beginPath();
            ctx.ellipse(b.x, b.y, 62, 27, 0, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255,220,110,${0.22 + pulse * 0.16})`;
            ctx.fill();
            ctx.setLineDash([6, 6]);
            ctx.lineDashOffset = -clock * 12;
            ctx.strokeStyle = 'rgba(255,246,200,0.8)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.setLineDash([]);
            const k = h.barrelProgress();
            if (k > 0) {
              ctx.beginPath();
              ctx.ellipse(b.x, b.y, 62, 27, 0, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
              ctx.strokeStyle = C.gold;
              ctx.lineWidth = 5;
              ctx.stroke();
            }
            // Faint outer edge: stay inside it while you circle.
            ctx.beginPath();
            ctx.ellipse(b.x, b.y, BARREL_LOOP_R, BARREL_LOOP_R * 0.44, 0, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.18)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          for (let i = 0; i < m.next && i < BARRELS.length; i++) {
            const b = BARRELS[i];
            ctx.beginPath();
            ctx.ellipse(b.x, b.y, 30, 13, 0, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(140,220,120,0.8)';
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }
          if (m.next >= BARRELS.length || m.countdown > 0) {
            const g = BARREL_START;
            ctx.beginPath();
            ctx.ellipse(g.x - 10, g.y, 52, 24, 0, 0, Math.PI * 2);
            ctx.fillStyle = m.countdown > 0 ? 'rgba(255,255,255,0.16)' : `rgba(255,220,110,${0.3 + pulse * 0.2})`;
            ctx.fill();
            ctx.strokeStyle = '#fff3b0';
            ctx.lineWidth = 3;
            ctx.stroke();
          }
        }
        if (m?.kind === 'rounds') {
          for (const t of ROUNDS_TASKS) {
            if (m.done.has(t.id) || !inBox(t, v, 80)) continue;
            const blocked = !!t.needs && !m.done.has(t.needs);
            const pulse = 0.5 + 0.5 * Math.sin(clock * 4);
            ctx.beginPath();
            ctx.ellipse(t.x, t.y, 34, 14, 0, 0, Math.PI * 2);
            ctx.fillStyle = blocked ? 'rgba(255,255,255,0.12)' : `rgba(255,220,110,${0.25 + pulse * 0.2})`;
            ctx.fill();
            ctx.strokeStyle = blocked ? 'rgba(255,255,255,0.4)' : '#fff3b0';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            if (m.holding?.task === t.id) {
              ctx.beginPath();
              ctx.ellipse(t.x, t.y, 40, 17, 0, -Math.PI / 2, -Math.PI / 2 + (m.holding.t / 0.9) * Math.PI * 2);
              ctx.strokeStyle = C.gold;
              ctx.lineWidth = 5;
              ctx.stroke();
            }
          }
        }
      },
      actors: (items, v) => {
        const ctx = this.ctx;
        // Jason's motorcycle: parked, or out with Jason and Natalie (or the explorer) aboard.
        const moto = h.family.moto;
        const seated = (seat: MotoSeat) => {
          if (moto?.player === seat) return 'me';
          const n = h.npcs.find((x) => x.who === MOTO_RIDERS[seat]);
          return n && n.outing === 'moto' && moto && moto.phase !== 'gather' ? n : null;
        };
        const driver = seated('driver');
        const passenger = seated('passenger');
        const lead = driver ?? passenger;
        const bx = lead === 'me' ? px : lead ? lerp(lead.px, lead.x, alpha) : MOTO_PARKED.x;
        const by = lead === 'me' ? py : lead ? lerp(lead.py, lead.y, alpha) : MOTO_PARKED.y;
        const bf = moto && lead ? moto.faceX : 1;
        if (inBox({ x: bx, y: by }, v, 60)) {
          const spin = clock * (lead ? 18 : 0);
          const rider = (r: Npc | 'me' | null, seat: MotoSeat) => {
            if (!r) return;
            const L = r === 'me' ? me : FAMILY[r.who].look;
            const off = seat === 'driver' ? 3 : -11;
            drawPerson(ctx, L, { x: bx + bf * off, y: by - 7, faceX: bf, speed01: 0, walkPhase: 0, clock, action: seat === 'driver' ? 'point' : 'none', hat: r === 'me' ? this.hat : undefined, ghost: true });
          };
          items.push({
            y: by,
            draw: () => {
              drawMotorcycle(ctx, bx, by, bf, false, spin);
              rider(passenger, 'passenger');
              rider(driver, 'driver');
              drawMotorcycle(ctx, bx, by, bf, true, spin);
            },
          });
        }
        // On the trampoline, draw over it rather than behind its far edge.
        if (!moto?.player) items.push({ y: lift > 0 ? Math.max(py, TRAMPOLINE.y + 13) : py, draw: () => drawMe(ctx, false) });
        const ride = h.family.mow && h.family.mow.phase !== 'walk' ? h.family.mow : null;
        for (const n of h.npcs) {
          const x = lerp(n.px, n.x, alpha);
          const y = lerp(n.py, n.y, alpha);
          if (!inBox({ x, y }, v, 40)) continue;
          const L = FAMILY[n.who].look;
          if (n.outing === 'moto' && moto && moto.phase !== 'gather') continue;
          if (n.outing === 'race' && m?.kind === 'race') {
            // Your rival, on the same kind of ride.
            const fx = n.faceX;
            const rd = m.ride;
            const up = m.rivalAir > 0 ? Math.sin(Math.PI * (1 - m.rivalAir / AIR_TIME)) * 34 : 0;
            const sp = m.countdown > 0 ? 0 : clock * 14;
            items.push({
              y,
              draw: () => {
                if (up > 0) {
                  ctx.beginPath();
                  ctx.ellipse(x, y + 1, 22, 4, 0, 0, Math.PI * 2);
                  ctx.fillStyle = 'rgba(0,0,0,0.22)';
                  ctx.fill();
                }
                drawRide(ctx, rd, x, y - up, fx, false, sp);
                drawPerson(ctx, L, { x, y: y - up - RIDE_SEAT[rd], faceX: fx, speed01: 0, walkPhase: 0, clock: clock + n.home.x, action: up > 8 ? 'cheer' : 'point', hat: this.sillyHat(n.who), ghost: true });
                drawRide(ctx, rd, x, y - up, fx, true, sp);
              },
            });
            continue;
          }
          if (ride && n.outing === 'mow') {
            // Megan out on Jay's mower.
            const heading = ride.heading;
            items.push({ y, draw: () => drawMower(ctx, x, y, heading, this.mowerPaint, L, clock, !n.attending) });
            continue;
          }
          // Hiding: only there once you're close enough to spot them.
          if (n.outing === 'seek' && m?.kind === 'seek' && (m.countT > 0 || dist(n, p) > 175)) continue;
          const moving = Math.hypot(n.x - n.px, n.y - n.py) > 0.05;
          items.push({
            y,
            draw: () =>
              drawPerson(ctx, L, {
                x,
                y,
                faceX: n.faceX,
                // Grandpa never quite stands still: foot to foot, even mid-conversation.
                ...(n.who === 'grandpa' && !moving && n.busyT <= 0 && n.spookT <= 0 && !h.gathered
                  ? { speed01: 0.14, walkPhase: clock * 7 }
                  : { speed01: moving ? 0.3 : 0, walkPhase: n.walkPhase }),
                clock: clock + n.home.x,
                // Tools stay put at the breakfast table; out on an adventure, whatever they've got.
                hold: h.gathered ? null : (h.family.advProp(n) ?? n.hold),
                hat: this.sillyHat(n.who),
                ...npcGesture(n, clock),
              }),
          });
        }
        // Things the kids made, and whatever they're making right now.
        const adv = h.family.adv;
        const onSite = adv && BUILT_ON_SITE.has(adv.def.id) && adv.phase === 'play' ? adv.def.id : null;
        for (const q of h.keepsakeSpots()) {
          if (onSite === q.id || !inBox(q, v, 80)) continue;
          items.push({ y: q.y, draw: () => this.drawKeepsake(ctx, q.id, q.x, q.y, 1, clock) });
        }
        if (adv && onSite && inBox(adv.def.at, v, 80)) {
          const k = clamp(adv.t / adv.len, 0.05, 1);
          const at = adv.def.at;
          items.push({ y: at.y, draw: () => this.drawKeepsake(ctx, adv.def.id, at.x, at.y, k, clock) });
        }
        // The start line by the treehouse, once scooter races are open.
        if ((h.raceOpen || m?.kind === 'race') && inBox(RACE_START, v, 60)) items.push({ y: RACE_START.y - 30, draw: () => drawStartLine(ctx, RACE_START.x, RACE_START.y, clock) });
        if (m?.kind === 'race') {
          const g = RACE_COURSE[m.gate];
          if (g && g !== RACE_START && inBox(g, v, 60)) items.push({ y: g.y, draw: () => drawGateFlags(ctx, g.x, g.y, m.gate, clock) });
        }
        // Jay's mower parked at his spot, ready to go (unless Megan's got it).
        if (!ride && inBox(MOWER_PARKED, v, 60)) {
          const { x: mx, y: my, heading } = MOWER_PARKED;
          items.push({ y: my, draw: () => drawMower(ctx, mx, my, heading, this.mowerPaint, null, clock, false) });
        }
        // A skunk out for a stroll.
        const sk = h.skunk;
        if (sk && inBox(sk, v, 30)) {
          const kx = lerp(sk.px, sk.x, alpha);
          const ky = lerp(sk.py, sk.y, alpha);
          const fade = sk.state === 'leave' ? Math.max(0, 1 - Math.max(0, sk.t - 3) / 1) : 1;
          items.push({ y: ky, draw: () => drawSkunk(ctx, kx, ky, sk.faceX, sk.phase, sk.state === 'spray' || (sk.cloudT >= 0 && sk.cloudT < 1.6), fade) });
        }
        // The snake (Grandpa's least favourite resident).
        const sn = h.snake;
        if (sn && inBox(sn, v, 30)) {
          const sx = lerp(sn.px, sn.x, alpha);
          const sy = lerp(sn.py, sn.y, alpha);
          items.push({ y: sy, draw: () => drawSnake(ctx, sx, sy, sn.dx, sn.dy, sn.phase, clock) });
        }
        // Jay and Jason's ball, and Grandpa's golf ball.
        const sb = h.family.sportBall(h.npcs);
        if (sb && inBox(sb, v, 40)) items.push({ y: sb.y + 1, draw: () => drawSportBall(ctx, sb.x, sb.y, sb.lift, sb.sport, clock) });
        const gb = h.family.puttBall();
        if (gb && inBox(gb, v, 30)) {
          items.push({
            y: gb.y,
            draw: () => {
              ctx.save();
              ctx.globalAlpha = gb.alpha;
              ctx.beginPath();
              ctx.arc(gb.x, gb.y - 1.6, 2.2, 0, Math.PI * 2);
              ctx.fillStyle = '#ffffff';
              ctx.fill();
              ctx.strokeStyle = C.ink;
              ctx.lineWidth = 0.9;
              ctx.stroke();
              ctx.restore();
            },
          });
        }
        const hot = h.hot;
        for (const d of h.dogs) {
          const x = lerp(d.px, d.x, alpha);
          const y = lerp(d.py, d.y, alpha);
          if (!inBox({ x, y }, v, 30)) continue;
          const moving = Math.hypot(d.x - d.px, d.y - d.py) > 0.3;
          const fast = Math.hypot(d.x - d.px, d.y - d.py) > 3.5;
          items.push({
            // Up in the truck bed, they draw over the truck.
            y: d.inBed ? DAD_TRUCK.y + 3 : y,
            draw: () =>
              drawDog(ctx, d.def, {
                x,
                y,
                faceX: d.faceX,
                pose: d.state === 'rest' ? 'lie' : moving ? (fast ? 'run' : 'walk') : d.state === 'sniff' || d.state === 'treed' ? 'stand' : 'sit',
                phase: d.phase,
                clock: clock + d.side,
                wag: d.wag,
                ball: d.ball,
                hat: this.hatsOn.has('dogs') ? (d.def.id === 'axle' ? 'topper' : 'party') : undefined,
                pant: hot,
              }),
          });
        }
        for (const d of h.donkeys) {
          const x = lerp(d.px, d.x, alpha);
          const y = lerp(d.py, d.y, alpha);
          if (!inBox({ x, y }, v, 60)) continue;
          const walking = d.state === 'wander' || d.state === 'come' || d.state === 'greet';
          items.push({
            y,
            draw: () =>
              drawDonkey(ctx, d.def, {
                x,
                y,
                faceX: d.faceX,
                walking: walking && Math.hypot(d.x - d.px, d.y - d.py) > 0.05,
                phase: d.phase,
                clock: clock + d.x * 0.01,
                graze: d.state === 'graze' || d.state === 'eat',
                bray: d.brayT > 0,
              }),
          });
        }
        // Grandpa's chihuahuas (unless they're indoors).
        for (const d of h.pups) {
          if (d.state === 'inside') continue;
          const x = lerp(d.px, d.x, alpha);
          const y = lerp(d.py, d.y, alpha);
          if (!inBox({ x, y }, v, 20)) continue;
          const moving = Math.hypot(d.x - d.px, d.y - d.py) > 0.2;
          const fast = Math.hypot(d.x - d.px, d.y - d.py) > 1.6;
          items.push({
            y,
            draw: () =>
              drawDog(ctx, d.def, {
                x,
                y,
                faceX: d.faceX,
                pose: moving ? (fast ? 'run' : 'walk') : d.state === 'guard' ? 'stand' : 'sit',
                phase: d.phase,
                clock: clock * 1.4 + d.phase,
                wag: d.heartT > 0 ? 1 : 0.5,
              }),
          });
        }
        // The hens and the rooster, out and about (in the coop at night).
        h.flock.hens.forEach((hen, i) => {
          if (hen.state === 'roost') return;
          const x = lerp(hen.px, hen.x, alpha);
          const y = lerp(hen.py, hen.y, alpha);
          if (!inBox({ x, y }, v, 30)) return;
          const peckin = hen.state === 'peck' || hen.state === 'feed' ? Math.sin(clock * (hen.state === 'feed' ? 11 : 5) + i * 2.3) > 0.35 : false;
          const scratch = hen.state === 'scratch' ? Math.sin(clock * 9 + i) * 2 : 0;
          const flap = hen.flap > 0 ? Math.abs(Math.sin(clock * 22)) : hen.state === 'dust' ? Math.abs(Math.sin(clock * 6 + i)) * 0.6 : 0;
          items.push({ y, draw: () => drawChicken(ctx, x + scratch * 0.3, y, hen.faceX, peckin, hen.brown, flap, hen.rooster, hen.state === 'dust') });
          if ((hen.state === 'dust' || hen.state === 'scratch') && Math.random() < 0.05) this.burst('dust', x, y, '#d9b98a', 18, 1);
        });
        // Down at the creek: frogs, whatever came out from under a rock, the hollow oak.
        if (v.x0 < 950 && v.y1 > 1850) {
          for (const f of h.creek.frogs) {
            const x = lerp(f.px, f.x, alpha);
            const y = lerp(f.py, f.y, alpha);
            if (!inBox({ x, y }, v, 20)) continue;
            if (f.state === 'under' && f.t > 2.5) continue;
            items.push({ y: f.state === 'under' ? y - 20 : y, draw: () => drawFrog(ctx, f.state === 'under' ? f.water.x : x, f.state === 'under' ? f.water.y : y, f.z, f.faceX, f.state, f.croak) });
          }
          for (const sc of h.creek.scuttles) if (inBox(sc, v, 20)) items.push({ y: sc.y, draw: () => drawScuttle(ctx, sc.kind, sc.x, sc.y, sc.vx >= 0 ? -1 : 1, clock) });
          if (inBox(HOLLOW_OAK, v, 60)) items.push({ y: HOLLOW_OAK.y + 0.5, draw: () => drawHollow(ctx, HOLLOW_OAK.x + 2, HOLLOW_OAK.y) });
        }
        for (const c of h.cats) {
          const x = lerp(c.px, c.x, alpha);
          const y = lerp(c.py, c.y, alpha) - (c.pounceT ? Math.sin(Math.PI * (1 - c.pounceT / 0.5)) * 12 : 0);
          if (!inBox({ x, y }, v, 30)) continue;
          const moving = Math.hypot(c.x - c.px, c.y - c.py) > 0.2;
          // Cats up high (treehouse platform, the roof) draw at their perch, in front of it.
          const up = c.lift;
          items.push({
            y: up > 0 ? y + 2 : y,
            draw: () =>
              drawKittenFigure(ctx, {
                x,
                y: y - up,
                faceX: c.faceX,
                coat: c.coat,
                pose: moving || (up > 0 && c.state !== 'rest') ? 'walk' : c.personality === 'sleepy' ? 'lie' : 'sit',
                phase: c.phase,
                speed: moving ? 60 : 0,
                alarm: c.emote === 'alarm' ? 1 : 0,
                happy: c.emote === 'heart',
                clock,
                ring: null,
              }),
          });
        }
        // Birds, rabbits and butterflies.
        for (const c of h.critters) {
          if (c.state === 'away' || !inBox(c, v, 30)) continue;
          const x = lerp(c.px, c.x, alpha);
          const y = lerp(c.py, c.y, alpha);
          items.push({ y: c.kind === 'butterfly' ? y + 30 : y, draw: () => drawCritter(ctx, c, x, y, clock) });
        }
        // The Big Country wildlife (the vultures are drawn way up, over everything).
        for (const w of h.wild) {
          if (w.sp === 'vulture' || w.state === 'away' || !inBox(w, v, 40)) continue;
          const x = lerp(w.px, w.x, alpha);
          const y = lerp(w.py, w.y, alpha);
          const run = w.state === 'flee' || (w.sp === 'roadrunner' && !!w.goal);
          const walk = !run && (!!w.goal || w.state === 'return');
          const actT = w.sp === 'armadillo' ? 0.5 : w.sp === 'scissortail' ? 1.4 : w.sp === 'mockingbird' ? 2.2 : w.sp === 'turkey' ? 1.2 : w.sp === 'hornedLizard' || w.sp === 'boxTurtle' ? 0.4 : w.sp === 'heron' ? 1 : w.sp === 'barnOwl' ? 3 : w.sp === 'raccoon' ? 2.5 : 0.6;
          // Fading into the trees at the end of a run.
          const fade = w.state === 'flee' ? Math.min(1, w.t / 0.45) : 1;
          items.push({
            y: w.sp === 'monarch' ? y + 30 : w.sp === 'barnOwl' ? y + 24 : y,
            draw: () => drawWild(ctx, w.sp, { x, y, z: w.z, faceX: w.faceX, run, walk, act: w.act > 0 ? w.act / actT : 0, phase: w.phase, clock, tint: w.tint, alpha: fade }),
          });
        }
        // The bluebird, wherever it has settled. It draws just in front of whatever it is sitting on.
        const bb = h.bluebird;
        if (inBox({ x: bb.x, y: bb.y - bb.z }, v, 40)) {
          const x = lerp(bb.px, bb.x, alpha);
          const y = lerp(bb.py, bb.y, alpha);
          const z = lerp(bb.pz, bb.z, alpha);
          const flying = bb.state === 'flying';
          items.push({
            y: y + 1.5,
            draw: () => drawBluebird(ctx, { x, y, z, faceX: bb.faceX, flying, grounded: !flying && bb.z === 0, settle: bb.act / SETTLE, clock }),
          });
        }
        const tw = h.tumbleweed;
        if (tw && inBox(tw, v, 40)) {
          const x = lerp(tw.px, tw.x, alpha);
          const y = lerp(tw.py, tw.y, alpha);
          const fade = Math.min(1, tw.t / 0.6, (13 - tw.t) / 1.2);
          items.push({ y, draw: () => drawTumbleweed(ctx, x, y, tw.hop, tw.spin, fade) });
        }
        if (inBox(TIRE_SWING, v, 80)) items.push({ y: TIRE_SWING.y, draw: () => drawTireSwing(ctx, TIRE_SWING.x, TIRE_SWING.y, this.swing.a) });
        for (const o of ORNAMENTS) {
          if (h.ornaments.has(o.id) || !inBox(o, v, 30)) continue;
          items.push({ y: o.y, draw: () => drawOrnament(ctx, o, clock) });
        }
        if (inBox(PORCH_TREE, v, 60)) {
          const opened = this.presents;
          items.push({
            y: PORCH_TREE.y,
            draw: () => {
              drawPorchTree(ctx, PORCH_TREE.x, PORCH_TREE.y, h.ornaments, clock);
              if (opened) drawPresents(ctx, PORCH_TREE.x, PORCH_TREE.y, opened);
            },
          });
        }
        if (m?.kind === 'hunt' && !m.ready) {
          const it = HUNT_ITEMS[m.step];
          // Hidden objects only show up close by (or while a hint is lit).
          if (it && (dist(it, p) < 190 || m.hintT > 0)) items.push({ y: it.y, draw: () => drawHuntItem(ctx, it.id, it.x, it.y, clock) });
        }
        if (h.ball) {
          const b = h.ball;
          if (b.held) return;
          const f = b.t / b.flight;
          const x = lerp(b.fromX, b.x, f);
          const y = lerp(b.fromY, b.y, f);
          const lift = b.landed ? 0 : Math.sin(f * Math.PI) * 60;
          items.push({
            y: b.y,
            draw: () => {
              ctx.beginPath();
              ctx.ellipse(lerp(b.fromX, b.x, f), lerp(b.fromY + 40, b.y, f), 4, 1.6, 0, 0, Math.PI * 2);
              ctx.fillStyle = C.shadow;
              ctx.fill();
              ctx.beginPath();
              if (b.football) {
                // A tight spiral: the football points where it's going.
                const ang = Math.atan2(b.y - b.fromY - 40, b.x - b.fromX);
                ctx.ellipse(x, y - 4 - lift, 6, 3.6, ang, 0, Math.PI * 2);
                ctx.fillStyle = '#8a4b2a';
                ctx.fill();
                ctx.strokeStyle = C.ink;
                ctx.lineWidth = 1.1;
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(x - Math.cos(ang) * 2.5, y - 4 - lift - Math.sin(ang) * 2.5);
                ctx.lineTo(x + Math.cos(ang) * 2.5, y - 4 - lift + Math.sin(ang) * 2.5);
                ctx.strokeStyle = '#fffaf0';
                ctx.stroke();
              } else {
                ctx.arc(x, y - 4 - lift, 3.6, 0, Math.PI * 2);
                ctx.fillStyle = '#d9e64a';
                ctx.fill();
                ctx.strokeStyle = C.ink;
                ctx.lineWidth = 1.1;
                ctx.stroke();
              }
            },
          });
        }
      },
      ghosts: (ctx) => {
        if (!h.family.moto?.player) drawMe(ctx, true);
      },
      overlay: (ctx, v) => {
        this.chimneys ??= h.map.buildings.map(chimneyTop).filter((c): c is { x: number; y: number } => !!c);
        for (const c of this.chimneys) if (inBox(c, v, 120)) drawSmoke(ctx, c.x, c.y, clock);
        for (const c of h.cats) {
          if (c.emote === 'none' || !inBox(c, v, 20)) continue;
          const lift = (c.personality === 'sleepy' && c.state === 'rest' ? 14 : 26) + c.lift;
          drawEmote(ctx, c.emote, c.x, c.y - lift, Math.min(1, c.emoteT * 4 + 0.3), clock);
        }
        for (const d of h.donkeys) if (d.brayT > 0) this.bubbleText(ctx, d.x + d.faceX * 30, d.y - 78, 'HEE-HAW');
        for (const w of h.wild) {
          if (w.sp === 'vulture') {
            if (inBox({ x: w.x, y: w.y - VULTURE_ALT }, v, 40)) drawWild(ctx, 'vulture', { x: w.x, y: w.y - VULTURE_ALT, z: 0, faceX: w.faceX, run: false, walk: false, act: 0, phase: w.phase, clock, tint: w.tint });
            continue;
          }
          if (!inBox(w, v, 20) || w.act <= 0) continue;
          if (w.sp === 'mockingbird' && w.act > 0.4) this.bubbleText(ctx, w.x + w.faceX * 6, w.y - w.z - 22, MOCK_SONGS[w.tint]);
          if (w.sp === 'turkey' && w.tint === 0 && w.act > 0.3) this.bubbleText(ctx, w.x + w.faceX * 8, w.y - 40, 'gobble gobble');
        }
        // A dog barking up the treehouse at the cat that got away.
        for (const d of h.dogs) if (d.state === 'treed' && d.treedT % 0.9 > 0.45) this.bubbleText(ctx, d.x + d.faceX * 12, d.y - 42 * (d.def.size ?? 1), 'WOOF!');
        for (const n of h.npcs) if (n.spookT > 0) this.bubbleText(ctx, n.x, n.y - 64 * FAMILY[n.who].look.scale - 12, 'SNAKE!', C.barnRed);
        // Grandpa, cheerful as ever (above his name tag).
        const says = h.grandpaSays;
        const ga = says ? h.grandpaAt() : null;
        if (says && ga) this.bubbleText(ctx, ga.x, ga.y - 64 * FAMILY.grandpa.look.scale - (h.explorer === 'grandpa' ? 14 : 36), says.text);
        // The spray, and the smell that follows Annie around after.
        const sk2 = h.skunk;
        if (sk2 && sk2.cloudT >= 0 && sk2.cloudT < 2.4) drawStinkCloud(ctx, sk2.x - sk2.faceX * 14, sk2.y - 12, sk2.cloudT);
        for (const d of h.dogs) if (d.stinkT > 0 && inBox(d, v, 20)) drawStinkLines(ctx, lerp(d.px, d.x, alpha), lerp(d.py, d.y, alpha) - 30 * (d.def.size ?? 1), clock, Math.min(1, d.stinkT / 4));
        h.pups.forEach((d, i) => {
          if (d.yipT > 0 && d.state !== 'inside') this.bubbleText(ctx, d.x + d.faceX * 8, d.y - 30 - i * 16, 'yip!');
        });
        // The kids talking things over (and you, when you're one of them and in it).
        for (const b of h.family.says) {
          const n = h.npcs.find((x) => x.who === b.who);
          const at = n ?? (b.who === h.explorer ? p : null);
          if (!at || !inBox(at, v, 60) || (b.who === 'grandpa' && says)) continue;
          const lift = 64 * FAMILY[b.who].look.scale + (n && dist(n, p) <= 240 && !onOuting(h, n.who) ? 36 : 14);
          this.bubbleText(ctx, at.x, at.y - lift, b.text);
        }
        // Name tags over family members when you're close.
        for (const n of h.gathered ? [] : h.npcs) {
          if (dist(n, p) > 240 || onOuting(h, n.who) || n.spookT > 0 || n.outing === 'seek') continue;
          const L = FAMILY[n.who];
          this.bubbleText(ctx, n.x, n.y - 64 * L.look.scale - 12, L.name, C.barnRed);
        }
        // Gold star over activities you haven't tried yet.
        if (!m && !h.gathered) {
          for (const a of ACTIVITIES) {
            const st = h.stationPos(a);
            if (!this.untried.has(a.id) || !inBox(st, v, 60) || (a.id === 'race' && !h.raceOpen) || (!a.fixed && onOuting(h, a.who))) continue;
            const who = FAMILY[a.who].look.scale;
            const sx = st.x + 16;
            const sy = st.y - 70 * who - 18 + Math.sin(clock * 3) * 2;
            star(ctx, sx, sy, 8, C.gold);
            ctx.strokeStyle = C.ink;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }
      },
      screen: (ctx, left, top, z) => {
        if (!m && !h.gathered) this.familyMarkers(ctx, left, top, z);
        if (!m && !h.gathered && this.hatDayCall && !this.backdrop)
          this.edgeMarker(ctx, left, top, z, HAT_LAWN.x, HAT_LAWN.y, this.guideRect, (c) => {
            c.fillStyle = C.ink;
            c.font = '900 12px ui-rounded, system-ui, sans-serif';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('HAT', 0, 1);
          });
        if (!m && !h.gathered && this.presentCall && !this.backdrop)
          this.edgeMarker(ctx, left, top, z, PORCH_TREE.x, PORCH_TREE.y, this.guideRect, (c) => {
            // A little wrapped box with a bow on top.
            c.strokeStyle = C.ink;
            c.lineWidth = 1.5;
            c.lineJoin = 'round';
            c.fillStyle = '#c23b30';
            c.fillRect(-6, -1.5, 12, 8);
            c.strokeRect(-6, -1.5, 12, 8);
            c.fillRect(-7.2, -4.6, 14.4, 3.4);
            c.strokeRect(-7.2, -4.6, 14.4, 3.4);
            c.fillStyle = '#fff6e2';
            c.fillRect(-1.3, -4.6, 2.6, 11.1);
            for (const sx of [-1, 1]) {
              c.beginPath();
              c.ellipse(sx * 2.7, -6.6, 2.6, 1.8, sx * -0.5, 0, Math.PI * 2);
              c.fill();
              c.stroke();
            }
          });
        // The family photo's flash.
        if (this.flashT > 0) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = `rgba(255,255,255,${Math.min(1, this.flashT / 0.5) * 0.85})`;
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.restore();
        }
        if (m?.kind === 'rounds') {
          for (const t of ROUNDS_TASKS) {
            if (m.done.has(t.id) || (t.needs && !m.done.has(t.needs))) continue;
            this.edgeMarker(ctx, left, top, z, t.x, t.y, this.guideRect, (c) => {
              c.fillStyle = C.ink;
              c.font = '900 13px ui-rounded, system-ui, sans-serif';
              c.textAlign = 'center';
              c.textBaseline = 'middle';
              c.fillText(String(ROUNDS_TASKS.indexOf(t) + 1), 0, 1);
            });
          }
        } else if (m?.kind === 'race') {
          const g = RACE_COURSE[m.gate];
          if (g) this.edgeMarker(ctx, left, top, z, g.x, g.y, this.guideRect, (c) => {
            c.fillStyle = C.ink;
            c.font = '900 13px ui-rounded, system-ui, sans-serif';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(String((m.gate % RACE_GATES.length) + 1), 0, 1);
          });
        } else if (m?.kind === 'barrels') {
          const g = m.next < BARRELS.length ? BARRELS[m.next] : BARREL_START;
          this.edgeMarker(ctx, left, top, z, g.x, g.y, this.guideRect, (c) => {
            c.fillStyle = C.ink;
            c.font = '900 13px ui-rounded, system-ui, sans-serif';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(m.next < BARRELS.length ? String(m.next + 1) : 'GO', 0, 1);
          });
        } else if (m?.kind === 'seek' && m.sniffT > 0) {
          // Axle's nose points the way.
          this.edgeMarker(ctx, left, top, z, m.spot.x, m.spot.y, this.guideRect, (c) => {
            c.fillStyle = C.ink;
            c.font = '900 15px ui-rounded, system-ui, sans-serif';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('?', 0, 1);
          });
        } else if (m?.kind === 'hunt' && m.hintT > 0) {
          const it = h.huntTarget();
          if (it) this.edgeMarker(ctx, left, top, z, it.x, it.y, this.guideRect, (c) => {
            c.fillStyle = C.ink;
            c.font = '900 15px ui-rounded, system-ui, sans-serif';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('?', 0, 1);
          });
        } else if (m?.kind === 'hunt' && m.ready) {
          const g = h.stationPos(ACTIVITIES.find((a) => a.id === 'hunt')!);
          this.edgeMarker(ctx, left, top, z, g.x, g.y, this.guideRect, (c) => {
            c.fillStyle = C.ink;
            c.font = '900 13px ui-rounded, system-ui, sans-serif';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('G', 0, 1);
          });
        }
      },
    });
  }

  /** A hat lands on someone's head: a little burst of sparkle. */
  hatPop(x: number, y: number): void {
    this.burst('spark', x, y - 70, C.gold, 90, 12);
  }

  /** A family member's Hat Day hat, if they're wearing it right now. */
  sillyHat(who: FamilyId): HatKind | undefined {
    return this.hatsOn.has(who) ? SILLY_HATS[who] : undefined;
  }

  /** Chimney tops on the main house and Grandpa's, for the smoke. */
  private chimneys: { x: number; y: number }[] | null = null;

  /** Activities with no stars yet get a little star over the character. */
  untried = new Set<string>();

  private faces = new Map<FamilyId, HTMLCanvasElement>();

  /**
   * Little portraits at the screen edge pointing toward family members just out of view, so
   * there's always someone to go and find. Only the nearest two, and only fairly close by.
   */
  private familyMarkers(ctx: Ctx, left: number, top: number, z: number): void {
    const p = this.hub.player;
    const near = this.hub.npcs
      .map((n) => ({ n, d: dist(n, p) }))
      .filter((e) => e.d < MARKER_RANGE)
      .sort((a, b) => a.d - b.d);
    let shown = 0;
    for (const { n, d } of near) {
      if (shown >= 2) break;
      // Even half in view, they're easy enough to spot without an arrow on top of them.
      const sx = (n.x - left) * z;
      const sy = (n.y - top) * z;
      if (sx > -30 && sx < this.vw + 30 && sy > -20 && sy < this.vh + 70) continue;
      const a = ACTIVITIES.find((x) => x.who === n.who);
      ctx.save();
      ctx.globalAlpha = clamp((MARKER_RANGE - d) / 380, 0.4, 0.92);
      const face = this.face(n.who);
      const drawn = this.edgeMarker(
        ctx,
        left,
        top,
        z,
        n.x,
        n.y - 30,
        this.guideRect,
        (c) => {
          c.save();
          c.beginPath();
          c.arc(0, 0, 13, 0, Math.PI * 2);
          c.clip();
          c.drawImage(face, -13, -13, 26, 26);
          c.restore();
        },
        a && this.untried.has(a.id) ? C.gold : '#fff8e9',
      );
      ctx.restore();
      if (drawn) shown++;
    }
  }

  private face(who: FamilyId): HTMLCanvasElement {
    let c = this.faces.get(who);
    if (!c) {
      c = document.createElement('canvas');
      paintPortrait(c, FAMILY[who].look);
      this.faces.set(who, c);
    }
    return c;
  }
}

/** The first look round: how far out it starts, how long it lasts, and how much of that is moving in. */
const ARRIVE_ZOOM = 0.7;
const ARRIVE_S = 4.2;
const ARRIVE_EASE_S = 2.4;

const KEEPSAKE_SCALE: Partial<Record<AdventureId, number>> = { fairyHouse: 1.4, leafPile: 1.4, flowers: 1.25, snow: 1.3, rockTower: 1.15 };

/** Adventures that make something right where they play (the rest carry it off, or keep it). */
const BUILT_ON_SITE = new Set<AdventureId>(['rockTower', 'fairyHouse', 'fort', 'dirtArt', 'leafPile', 'snow']);

/** How far away (world units) a family member can be and still get an edge marker. */
const MARKER_RANGE = 1000;

/** What a family member's hands are doing right now: celebrating, waving hello, or their routine. */
function npcGesture(n: Npc, clock: number): { action: PersonAction; actionT?: number; axe?: number; tool?: number } {
  // Arms up: there is a snake.
  if (n.spookT > 0 || n.cheerT > 0) return { action: 'cheer' };
  if (n.waveT > 0) return { action: 'wave' };
  if (n.busyT <= 0 || !n.gesture) return { action: 'none' };
  const k = 1 - n.busyT / n.gestureT;
  switch (n.gesture) {
    case 'toss':
    case 'throw':
      return { action: 'throw', actionT: 1 - k };
    case 'catch':
      return { action: 'point' };
    case 'swing': {
      // Lift the axe up behind the head, then bring it down easy.
      const e = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45;
      return { action: 'none', axe: 0.6 + (-2.1 - 0.6) * e * e * (3 - 2 * e) };
    }
    case 'rake':
      return { action: 'none', tool: Math.sin(clock * 5) };
    case 'water':
    case 'cast':
      // Tip the can, give it a good long pour, tip it back (or lift the rod for a look at the worm, and lower it).
      return { action: 'none', tool: k < 0.2 ? k / 0.2 : k > 0.85 ? (1 - k) / 0.15 : 1 };
    case 'putt':
      // Slow back, smooth through, hold the finish.
      return { action: 'none', tool: k < 0.35 ? -k / 0.35 : Math.min(1, -1 + ((k - 0.35) / 0.2) * 2) };
    case 'point':
      return { action: 'point' };
    case 'wave':
      return { action: 'wave' };
    default:
      return { action: 'none' };
  }
}

/** A skunk, side on: black, a white stripe, and a big tail that goes straight up when it matters. */
export function drawSkunk(ctx: Ctx, x: number, y: number, faceX: number, phase: number, tailUp: boolean, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale((faceX < 0 ? -1 : 1) * 1.3, 1.3);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 3.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  // Legs, scurrying.
  const sw = Math.sin(phase) * 2;
  ctx.fillStyle = '#1d1b1f';
  for (const lx of [-7 + sw, -3 - sw, 5 + sw, 8 - sw]) ctx.fillRect(lx - 1.2, -5, 2.4, 5);
  // Body and stripe.
  ctx.beginPath();
  ctx.ellipse(0, -8, 11, 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#1d1b1f';
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#f6f3ea';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(10, -13);
  ctx.quadraticCurveTo(0, -16, -10, -12);
  ctx.stroke();
  // Tail: trailing behind, or straight up.
  ctx.save();
  ctx.translate(-10, -10);
  ctx.rotate(tailUp ? -1.25 : -0.35);
  ctx.beginPath();
  ctx.ellipse(-8, 0, 10, 5.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#1d1b1f';
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = '#f6f3ea';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-1, -2);
  ctx.lineTo(-14, -2);
  ctx.stroke();
  ctx.restore();
  // Head.
  ctx.beginPath();
  ctx.ellipse(12, -8, 5, 4, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#1d1b1f';
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#f6f3ea';
  ctx.fillRect(11, -12, 4, 1.4);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(13.5, -9, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The spray: a yellow-green cloud that billows and fades. */
function drawStinkCloud(ctx: Ctx, x: number, y: number, t: number): void {
  const k = t / 2.4;
  ctx.save();
  ctx.globalAlpha = 0.55 * (1 - k);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    const r = 8 + k * 26 + (i % 3) * 3;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * k * 20, y + Math.sin(a) * k * 10 - k * 10, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? '#c9d36a' : '#a9c25a';
    ctx.fill();
  }
  ctx.restore();
}

/** Wavy green lines rising off a dog who lost an argument with a skunk. */
export function drawStinkLines(ctx: Ctx, x: number, y: number, clock: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = 0.8 * alpha;
  ctx.strokeStyle = '#8fa83e';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    const rise = (clock * 0.8 + i * 0.33) % 1;
    ctx.beginPath();
    for (let s = 0; s <= 6; s++) {
      const py = y - s * 3 - rise * 8;
      const px = x + i * 8 + Math.sin(s * 1.2 + clock * 4 + i) * 2.2;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** A little garter snake, wiggling along (dx, dy), flicking its tongue. */
function drawSnake(ctx: Ctx, x: number, y: number, dx: number, dy: number, phase: number, clock: number): void {
  const nx = -dy;
  const ny = dx;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= 8; i++) {
    const back = i * 3.4;
    const wig = Math.sin(phase - i * 0.9) * (2 + i * 0.35);
    pts.push({ x: x - dx * back + nx * wig, y: y - dy * back * 0.6 + ny * wig * 0.6 });
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
  };
  path();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 5.6;
  ctx.stroke();
  path();
  ctx.strokeStyle = '#4f7d36';
  ctx.lineWidth = 3.6;
  ctx.stroke();
  path();
  ctx.strokeStyle = '#e8d36a';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Head and tongue.
  ctx.beginPath();
  ctx.ellipse(x + dx * 2, y + dy * 1.2, 3.4, 2.6, Math.atan2(dy * 0.6, dx), 0, Math.PI * 2);
  ctx.fillStyle = '#4f7d36';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
  if (Math.sin(clock * 9) > 0.3) {
    ctx.strokeStyle = '#d9434f';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x + dx * 5, y + dy * 3);
    ctx.lineTo(x + dx * 9, y + dy * 5.4);
    ctx.stroke();
  }
  ctx.restore();
}

/** Two posts and a checkered banner: the scooter race start and finish. */
function drawStartLine(ctx: Ctx, x: number, y: number, clock: number): void {
  const half = 66;
  ctx.save();
  ctx.translate(x, y);
  // Checkered line on the grass.
  for (let i = -9; i < 9; i++)
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? 'rgba(255,255,255,0.85)' : 'rgba(43,42,48,0.75)';
      ctx.fillRect(i * 7.6, -4 + j * 4, 7.6, 4);
    }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.6;
  for (const s of [-1, 1]) {
    ctx.fillStyle = C.wood;
    ctx.fillRect(s * half - 2, -54, 4, 54);
    ctx.strokeRect(s * half - 2, -54, 4, 54);
  }
  // The banner, flapping a little.
  const sag = Math.sin(clock * 2.4) * 1.5;
  ctx.beginPath();
  ctx.moveTo(-half, -54);
  ctx.quadraticCurveTo(0, -48 + sag, half, -54);
  ctx.lineTo(half, -42);
  ctx.quadraticCurveTo(0, -36 + sag, -half, -42);
  ctx.closePath();
  ctx.save();
  ctx.clip();
  for (let i = -12; i < 12; i++)
    for (let j = 0; j < 3; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#fffaf0' : '#2b2a30';
      ctx.fillRect(i * 6, -56 + j * 6 + sag * 0.5, 6, 6);
    }
  ctx.restore();
  ctx.stroke();
  ctx.restore();
}

/** Little flags either side of the next race gate, with its number. */
function drawGateFlags(ctx: Ctx, x: number, y: number, gate: number, clock: number): void {
  ctx.save();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.4;
  for (const s of [-1, 1]) {
    const fx = x + s * (RACE_GATE_R - 6);
    ctx.beginPath();
    ctx.moveTo(fx, y);
    ctx.lineTo(fx, y - 30);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fx, y - 30);
    ctx.lineTo(fx + 12, y - 26 + Math.sin(clock * 4 + s) * 1.5);
    ctx.lineTo(fx, y - 21);
    ctx.closePath();
    ctx.fillStyle = C.gold;
    ctx.fill();
    ctx.stroke();
  }
  ctx.font = '900 13px ui-rounded, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff8e9';
  const label = String((gate % RACE_GATES.length) + 1);
  ctx.strokeText(label, x, y - 18);
  ctx.fillStyle = C.ink;
  ctx.fillText(label, x, y - 18);
  ctx.restore();
}

/** Football (spiral), baseball or soccer ball, with its shadow on the grass. */
function drawSportBall(ctx: Ctx, x: number, y: number, lift: number, sport: Sport, clock: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, sport === 'soccer' ? 5 : 4, 1.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  const by = y - lift - (sport === 'soccer' ? 4.5 : 0);
  ctx.save();
  ctx.translate(x, by);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.1;
  if (sport === 'football') {
    ctx.rotate(-0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.4, 3.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#8a4b2a';
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.lineTo(2, 0);
    for (const lx of [-1, 0, 1]) {
      ctx.moveTo(lx, -0.9);
      ctx.lineTo(lx, 0.9);
    }
    ctx.stroke();
  } else if (sport === 'baseball') {
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#d9434f';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(-2.6, 0, 2, -0.9, 0.9);
    ctx.arc(2.6, 0, 2, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();
  } else {
    ctx.rotate(clock * 6);
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.beginPath();
    ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
    ctx.arc(2.9, 1.6, 0.9, 0, Math.PI * 2);
    ctx.arc(-2.9, 1.6, 0.9, 0, Math.PI * 2);
    ctx.arc(0, -3.2, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Out on the motorcycle or racing: no ring, star or name tag following them about. */
function onOuting(h: Homestead, who: string): boolean {
  const n = h.npcs.find((x) => x.who === who);
  if (!n) return false;
  if (n.outing === 'race') return true;
  return n.outing === 'moto' && !!h.family.moto && h.family.moto.phase !== 'gather';
}

function inBox(p: { x: number; y: number }, v: Box, pad: number): boolean {
  return p.x > v.x0 - pad && p.x < v.x1 + pad && p.y > v.y0 - pad && p.y < v.y1 + pad + 60;
}

export function drawOrnament(ctx: Ctx, o: OrnamentDef, clock: number): void {
  const bob = Math.sin(clock * 2 + o.x) * 1.5;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 2.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  ctx.translate(0, -8 + bob);
  ctx.beginPath();
  ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = o.color;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = '#c9a548';
  ctx.fillRect(-2.5, -9, 5, 3);
  ctx.strokeRect(-2.5, -9, 5, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(-2.2, -2.2, 1.8, 1.2, -0.6, 0, Math.PI * 2);
  ctx.fill();
  // A glint now and then so sharp eyes can spot it.
  const g = (clock * 0.7 + o.y * 0.01) % 1;
  if (g < 0.15) star(ctx, 4, -5, 5 * Math.sin((g / 0.15) * Math.PI), '#ffffff');
  ctx.restore();
}

export function drawPorchTree(ctx: Ctx, x: number, y: number, found: Set<string>, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.ellipse(2, 1, 20, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  ctx.fillStyle = '#9a6b42';
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.5;
  ctx.fillRect(-9, -10, 18, 10);
  ctx.strokeRect(-9, -10, 18, 10);
  for (let i = 0; i < 3; i++) {
    const w = 22 - i * 6;
    const yb = -10 - i * 14;
    ctx.beginPath();
    ctx.moveTo(-w, yb);
    ctx.lineTo(0, yb - 22);
    ctx.lineTo(w, yb);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#3f7a3c' : '#457f3f';
    ctx.fill();
    ctx.stroke();
  }
  const spots: [number, number][] = [[-12, -14], [9, -16], [-4, -24], [12, -12], [-7, -33], [6, -36], [0, -46], [-15, -11]];
  let i = 0;
  for (const o of ORNAMENTS) {
    const [ox, oy] = spots[i++];
    if (!found.has(o.id)) continue;
    ctx.beginPath();
    ctx.arc(ox, oy, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = o.color;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // The star goes on once every ornament is home.
  if (found.size >= ORNAMENTS.length) {
    star(ctx, 0, -58, 7 + Math.sin(clock * 3) * 0.6, C.gold);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

/** Where each present sits at the foot of the porch tree (from the tree's base), and how big. */
const PRESENT_SPOTS: Record<FamilyId, [number, number, number]> = {
  grandpa: [-27, 4, 1.1],
  megan: [-13, 11, 0.95],
  jason: [2, 13, 1.2],
  jay: [16, 10, 1],
  natalie: [28, 4, 0.9],
};

/** The presents under Grandpa's porch tree: one for each of the family, wrapped until its owner opens it. */
export function drawPresents(ctx: Ctx, x: number, y: number, opened: Set<string>): void {
  // Back to front, so the ones nearest the camera sit on top.
  const order = (Object.keys(PRESENT_SPOTS) as FamilyId[]).sort((a, b) => PRESENT_SPOTS[a][1] - PRESENT_SPOTS[b][1]);
  for (const who of order) {
    const [dx, dy, s] = PRESENT_SPOTS[who];
    drawPresent(ctx, x + dx, y + dy, PRESENTS[who].color, opened.has(who), s);
  }
}

/** One present: a wrapped box with a ribbon and bow, or the open box with its tissue paper once it's been opened. */
export function drawPresent(ctx: Ctx, x: number, y: number, color: string, open: boolean, s = 1): void {
  const ribbon = '#fff3d6';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0.5, 0.5, 8.5, 2.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  if (open) {
    // The lid, set down beside the box.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(13, -1.5);
    ctx.lineTo(13.5, 1);
    ctx.lineTo(6.5, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // The inside of the box, and tissue paper spilling out.
    ctx.fillStyle = shade(color, 0.62);
    ctx.fillRect(-6, -10.5, 12, 4);
    ctx.strokeRect(-6, -10.5, 12, 4);
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.moveTo(-5, -8);
    ctx.lineTo(-3.5, -13);
    ctx.lineTo(-1, -9.5);
    ctx.lineTo(1.5, -14);
    ctx.lineTo(3.5, -9.5);
    ctx.lineTo(5.2, -12);
    ctx.lineTo(5, -8);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.lineWidth = 1.4;
  }
  ctx.fillStyle = color;
  ctx.fillRect(-6, -8, 12, 8);
  ctx.strokeRect(-6, -8, 12, 8);
  ctx.fillStyle = ribbon;
  ctx.fillRect(-1.3, -8, 2.6, 8);
  if (!open) {
    ctx.fillStyle = shade(color, 1.08);
    ctx.fillRect(-7, -11, 14, 3.4);
    ctx.strokeRect(-7, -11, 14, 3.4);
    ctx.fillStyle = ribbon;
    ctx.fillRect(-1.3, -11, 2.6, 3.4);
    // The bow.
    ctx.lineWidth = 1;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sx * 2.6, -12.6, 2.6, 1.7, sx * -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, -11.8, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHuntItem(ctx: Ctx, id: string, x: number, y: number, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.ellipse(0, 1, 9, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.3;
  switch (id) {
    case 'keys':
      // A key ring: two keys and the truck's black fob.
      ctx.beginPath();
      ctx.arc(-3, -5, 3.4, 0, Math.PI * 2);
      ctx.strokeStyle = '#c9ced4';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(-1, -4, 9, 2.6, 1);
      ctx.fillStyle = '#d8b54a';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-2, -2, 3.6, 7, 1.4);
      ctx.fillStyle = '#2b2a30';
      ctx.fill();
      ctx.stroke();
      break;
    case 'watch':
      ctx.beginPath();
      ctx.arc(0, -5, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#e8c34a';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -5, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#fffaf0';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(0, -7.5);
      ctx.moveTo(0, -5);
      ctx.lineTo(1.8, -4.5);
      ctx.stroke();
      break;
    case 'harmonica':
      ctx.fillStyle = '#c9ced4';
      ctx.fillRect(-8, -7, 16, 6);
      ctx.strokeRect(-8, -7, 16, 6);
      ctx.fillStyle = C.ink;
      for (let i = -6; i < 7; i += 3) ctx.fillRect(i, -5, 1.4, 2);
      break;
    case 'lure':
      ctx.beginPath();
      ctx.ellipse(0, -5, 7, 3, 0.2, 0, Math.PI * 2);
      ctx.fillStyle = '#f08a24';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(-2, -6, 4, 2);
      ctx.beginPath();
      ctx.arc(8, -3, 2.4, 0, Math.PI);
      ctx.stroke();
      break;
    default:
      // Brass key in a work glove.
      ctx.beginPath();
      ctx.ellipse(0, -4, 9, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c9a26a';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e8c34a';
      ctx.beginPath();
      ctx.arc(6, -8, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(7, -9, 7, 2);
      break;
  }
  const g = (clock * 0.9) % 1;
  if (g < 0.2) star(ctx, 6, -12, 5 * Math.sin((g / 0.2) * Math.PI), '#ffffff');
  ctx.restore();
}

/** A little dirt kicker ramp, its lip facing along `dir` (the way the Loop runs). */
function drawRamp(ctx: Ctx, x: number, y: number, dir: number): void {
  ctx.save();
  ctx.translate(x, y);
  // Seen from above-ish: a packed-dirt wedge with planks, squashed vertically like the ground.
  ctx.scale(1, 0.62);
  ctx.rotate(dir);
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 24, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-22, -18, 40, 36, 5);
  ctx.fillStyle = '#b07a46';
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(60,35,15,0.55)';
  ctx.lineWidth = 1.6;
  for (const px of [-12, -2, 8]) {
    ctx.beginPath();
    ctx.moveTo(px, -16);
    ctx.lineTo(px, 16);
    ctx.stroke();
  }
  // The raised lip.
  ctx.beginPath();
  ctx.moveTo(18, -18);
  ctx.lineTo(18, 18);
  ctx.strokeStyle = '#7a4f28';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
}

/** Chevrons along the next few stretches of the race, drifting the way you're going. */
function drawTrackArrows(ctx: Ctx, pts: { x: number; y: number }[], clock: number, v: Box): void {
  const step = 64;
  let carry = (clock * 60) % step;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    for (let d = carry; d < len; d += step) {
      const x = a.x + Math.cos(ang) * d;
      const y = a.y + Math.sin(ang) * d;
      if (!inBox({ x, y }, v, 20)) continue;
      // Fade the far stretches.
      const fade = i === 0 ? 0.85 : i === 1 ? 0.6 : 0.35;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.7);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-6, -9);
      ctx.lineTo(4, 0);
      ctx.lineTo(-6, 9);
      ctx.strokeStyle = `rgba(255,243,176,${fade})`;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.restore();
    }
    carry = (carry - len) % step;
    if (carry < 0) carry += step;
  }
}

/** A muddy rain puddle with a glint of sky in it. */
function drawPuddle(ctx: Ctx, x: number, y: number, rx: number, ry: number, clock: number, rain = 0): void {
  ctx.save();
  ctx.beginPath();
  traceOutline(ctx, blobPoints(x, y + 1, rx + 5, ry + 4, x));
  ctx.fillStyle = 'rgba(110,80,45,0.4)';
  ctx.fill();
  ctx.beginPath();
  traceOutline(ctx, blobPoints(x, y, rx, ry, x));
  ctx.fillStyle = '#7fa9b8';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.3, y - ry * 0.25, rx * 0.35, ry * 0.25, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(220,240,248,0.6)';
  ctx.fill();
  // A slow ripple.
  const k = (clock * 0.35 + x * 0.01) % 1;
  ctx.beginPath();
  ctx.ellipse(x + rx * 0.2, y + ry * 0.1, rx * 0.2 + k * rx * 0.5, ry * 0.2 + k * ry * 0.5, 0, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k)})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Raindrops landing.
  if (rain > 0.05) {
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const q = (clock * (0.9 + i * 0.13) + i * 0.29 + x * 0.003) % 1;
      const cx = x + (((i * 37 + Math.floor(clock * 0.9 + i * 0.29)) * 13) % 100) / 100 * rx * 1.2 - rx * 0.6;
      const cy = y + (((i * 53 + Math.floor(clock * 0.9 + i * 0.29)) * 7) % 100) / 100 * ry * 1.0 - ry * 0.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 1 + q * 6, 0.5 + q * 2.6, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${rain * 0.7 * (1 - q)})`;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Wood smoke curling up out of a chimney. */
function drawSmoke(ctx: Ctx, x: number, y: number, clock: number): void {
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const k = (clock * 0.22 + i / 5) % 1;
    const px = x + Math.sin(k * 5 + i) * 6 + k * 26;
    const py = y - k * 90;
    ctx.beginPath();
    ctx.arc(px, py, 5 + k * 12, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(235,235,235,${0.5 * (1 - k)})`;
    ctx.fill();
  }
  ctx.restore();
}

/** An old tire on a rope, hanging from the big tree's lowest branch. */
function drawTireSwing(ctx: Ctx, x: number, y: number, a: number): void {
  const len = 70;
  const tx = x + Math.sin(a) * len;
  const ty = y - 12 - Math.cos(a) * 6;
  ctx.save();
  // Shadow on the grass, following the tire.
  ctx.beginPath();
  ctx.ellipse(tx, y + 2, 14, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, y - 12 - len);
  ctx.lineTo(tx, ty - 10);
  ctx.strokeStyle = '#c9b48a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(tx, ty, 12, 9, a * 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = '#33333a';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();
}

const BUTTERFLY = ['#f2c53d', '#f6f0e2', '#f08a24'];
const RABBIT = ['#a68a6d', '#8f7a66', '#b59a7a'];

function drawCritter(ctx: Ctx, c: Critter, x: number, y: number, clock: number): void {
  ctx.save();
  ctx.lineJoin = 'round';
  if (c.kind === 'butterfly') {
    const flap = Math.abs(Math.sin(clock * 14 + c.tint * 2));
    ctx.translate(x, y);
    ctx.scale(1.7, 1.7);
    ctx.translate(-x, -y);
    const by = y - c.z / 1.7;
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 3, 1, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fill();
    ctx.fillStyle = BUTTERFLY[c.tint % 3];
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 0.8;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + s * 3 * flap, by - 1, 3.2 * flap + 0.6, 2.6, s * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = C.ink;
    ctx.fillRect(x - 0.6, by - 3, 1.2, 5);
    ctx.restore();
    return;
  }
  if (c.kind === 'bird') {
    const up = c.z;
    const flying = up > 1 || c.state === 'flee';
    if (up > 2) {
      ctx.beginPath();
      ctx.ellipse(x, y + 1, 4, 1.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fill();
    }
    ctx.translate(x, y - up);
    ctx.scale(c.faceX, 1);
    // A little brown sparrow.
    if (!flying) {
      ctx.beginPath();
      ctx.ellipse(0, 2.5, 4, 1.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.fill();
    }
    const peck = !flying && Math.sin(clock * 3 + c.phase * 7) > 0.7 ? 2 : 0;
    ctx.beginPath();
    ctx.ellipse(0, -3, 4.2, 3, 0, 0, Math.PI * 2);
    ctx.fillStyle = c.tint === 1 ? '#8a6a4a' : '#7a5c40';
    ctx.fill();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(3.4, -5 + peck, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5.4, -5 + peck);
    ctx.lineTo(7.2, -4.4 + peck);
    ctx.lineTo(5.4, -4 + peck);
    ctx.fillStyle = '#e8a33d';
    ctx.fill();
    // Wings: folded, or beating.
    ctx.beginPath();
    if (flying) {
      const w = Math.sin(clock * 30) * 5;
      ctx.moveTo(-1, -4);
      ctx.lineTo(-4, -8 - w);
      ctx.lineTo(2, -5);
    } else {
      ctx.ellipse(-1, -3, 2.6, 1.6, 0.2, 0, Math.PI * 2);
    }
    ctx.fillStyle = '#5d4630';
    ctx.fill();
    ctx.restore();
    return;
  }
  // A cottontail: sits up, or bolts in long hops.
  const run = c.state !== 'idle';
  const hop = run ? Math.abs(Math.sin(clock * 16)) * 6 : 0;
  ctx.globalAlpha = c.state === 'flee' ? Math.max(0, Math.min(1, c.t / 0.5)) : 1;
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 7, 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fill();
  ctx.translate(x, y - hop);
  ctx.scale(c.faceX, 1);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1;
  ctx.fillStyle = RABBIT[c.tint % 3];
  ctx.beginPath();
  ctx.ellipse(-1, -5, run ? 7.5 : 6, run ? 4 : 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(5, run ? -7 : -9, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Ears.
  for (const ex of [3.5, 6]) {
    ctx.beginPath();
    ctx.ellipse(ex, run ? -12 : -15, 1.3, 4, run ? 0.9 : 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // White cotton tail.
  ctx.beginPath();
  ctx.arc(-7, -5, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#fffaf0';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(6.4, run ? -7.6 : -9.6, 0.8, 0, Math.PI * 2);
  ctx.fillStyle = C.ink;
  ctx.fill();
  ctx.restore();
}

/** A tumbleweed: a tangled ball of dry stems, bouncing along on the wind. */
function drawTumbleweed(ctx: Ctx, x: number, y: number, hop: number, spin: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 12 - hop * 0.2, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fill();
  ctx.translate(x, y - 13 - hop);
  ctx.rotate(spin);
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(196,166,112,0.35)';
  ctx.fill();
  ctx.strokeStyle = '#9c7d4e';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
    ctx.quadraticCurveTo(Math.cos(a + 1.6) * 4, Math.sin(a + 1.6) * 4, Math.cos(a + 2.7) * 11, Math.sin(a + 2.7) * 11);
    ctx.stroke();
  }
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1;
  ctx.globalAlpha *= 0.5;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
