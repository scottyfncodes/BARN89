import { ACTIVITIES, type GameId } from '../content/activities';
import { FAMILY, type FamilyId } from '../content/cast';
import { C } from '../render/palette';
import { drawPerson } from '../render/people';
import { traceOutline, tracePath } from '../render/terrain';
import type { RanchMap } from '../world/mapTypes';
import { areaOutline } from '../world/organic';
import { CHICKEN_RUN } from '../world/ranch';

/** Place names on the map, in world units. */
export const MAP_LABELS: { text: string; x: number; y: number }[] = [
  { text: 'Main House', x: 760, y: 640 },
  { text: "Grandpa's", x: 1760, y: 380 },
  { text: 'Front Lawn', x: 1180, y: 300 },
  { text: 'Barn 89', x: 1600, y: 2380 },
  { text: 'Stable', x: 1680, y: 2050 },
  { text: 'Arena', x: 1720, y: 1740 },
  // On the west side of the round pen, clear of the barrel-racing marker at the arena gate.
  { text: 'Donkeys', x: 1060, y: 1790 },
  { text: 'Corral', x: 1300, y: 2700 },
  // East of the run: Jay's hide-and-seek spot is on its north-west side and Mom feeds the hens to the south-east.
  { text: 'Chickens', x: CHICKEN_RUN.x + 300, y: CHICKEN_RUN.y - 80 },
  { text: 'Woodshed', x: 505, y: 1120 },
  { text: 'Creek', x: 420, y: 2500 },
];

export interface MapHit {
  id: GameId;
  x: number;
  y: number;
  r: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Steps a place name aside until nobody's face, and no other name, is on top of it: the nearest
 * clear spot, or the least covered one if there isn't any. Boxes are centred on x, y.
 */
export function clearSpot(name: Rect, taken: readonly Rect[], mapW: number, mapH: number): Rect {
  const edge = 5;
  let best = name;
  let least = Infinity;
  for (const d of [0, 8, 14, 20, 26, 32]) {
    for (let i = 0; i < (d ? 12 : 1); i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = Math.min(mapW - edge - name.w / 2, Math.max(edge + name.w / 2, name.x + Math.cos(a) * d));
      const y = Math.min(mapH - edge - name.h / 2, Math.max(edge + name.h / 2, name.y + Math.sin(a) * d));
      let covered = 0;
      for (const t of taken) covered += Math.max(0, (name.w + t.w) / 2 - Math.abs(x - t.x)) * Math.max(0, (name.h + t.h) / 2 - Math.abs(y - t.y));
      if (covered < least - 0.5) {
        least = covered;
        best = { ...name, x, y };
      }
    }
    if (least === 0) break;
  }
  return best;
}

/** Paints the storybook map of the homestead; returns tap targets in CSS px. */
export function paintMap(
  canvas: HTMLCanvasElement,
  map: RanchMap,
  me: { x: number; y: number; who: FamilyId },
  maxW: number,
  maxH: number,
  /** Where each activity's person is right now (defaults to their usual spot). */
  where: (id: GameId) => { x: number; y: number } = (id) => ACTIVITIES.find((a) => a.id === id)!.station,
  /** Activities to leave off the map (still locked). */
  hide: (id: GameId) => boolean = () => false,
): MapHit[] {
  const aspect = map.width / map.height;
  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  w = Math.floor(w);
  h = Math.floor(h);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d')!;
  const s = w / map.width;
  ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = '#93c75e';
  ctx.fillRect(0, 0, map.width, map.height);
  const areaColor: Record<string, string> = {
    woods: '#6a9e45',
    lawn: '#a6d66d',
    meadow: '#9fd068',
    sand: '#ecd69f',
    dirt: '#d2ac74',
    clay: '#cf7f52',
    asphalt: '#6f7378',
    water: '#5fb6d6',
    garden: '#c9a46a',
  };
  for (const a of map.areas) {
    ctx.fillStyle = areaColor[a.kind] ?? '#93c75e';
    ctx.beginPath();
    // Natural ground wanders; the arena, the lawns and the road were laid out.
    const wild = a.kind === 'woods' || a.kind === 'meadow' || a.kind === 'clay';
    traceOutline(ctx, areaOutline(a, 0, wild ? 30 : 0, 1200));
    ctx.fill();
  }
  for (const r of map.roads) {
    ctx.strokeStyle = r.kind === 'creek' ? '#7fb3c4' : r.kind === 'footpath' ? '#dcc492' : '#e2c995';
    ctx.lineWidth = r.kind === 'creek' ? r.width * 0.6 : r.width * 1.1;
    ctx.beginPath();
    tracePath(ctx, r.points, r.loop);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(47,90,38,0.75)';
  for (const t of map.trees) {
    ctx.beginPath();
    ctx.arc(t.x, t.y - t.r * 0.5, t.r * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(110,74,45,0.7)';
  ctx.lineWidth = 6;
  for (const f of map.fences) {
    ctx.beginPath();
    f.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  for (const p of map.pens) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const b of map.buildings) {
    ctx.fillStyle = b.style === 'barn' || b.id === 'stable' ? C.barnRed : b.roof;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y - b.wall * 0.3, b.w, b.h + b.wall * 0.3, 10);
    ctx.fill();
    ctx.stroke();
  }
  // Everyone's portrait: smaller faces on a smaller map, so neighbours don't hide each other.
  const face = Math.min(19, Math.max(13, w * 0.06));
  const myFace = face * 0.84;
  const people = ACTIVITIES.filter((a) => !hide(a.id)).map((a) => ({ a, ...where(a.id) }));
  const youY = me.y - (myFace + 10) / s;

  // Place names, clear of the faces (and of "You").
  const taken: Rect[] = people.map((p) => ({ x: p.x * s, y: p.y * s, w: face * 2, h: face * 2 }));
  taken.push({ x: me.x * s, y: me.y * s, w: myFace * 2, h: myFace * 2 }, { x: me.x * s, y: youY * s, w: 30, h: 15 });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(12 / s)}px ui-rounded, system-ui, sans-serif`;
  for (const l of MAP_LABELS) {
    ctx.lineWidth = 5 / s;
    ctx.strokeStyle = 'rgba(255,248,233,0.95)';
    const at = clearSpot({ x: l.x * s, y: l.y * s, w: ctx.measureText(l.text).width * s + 4, h: 15 }, taken, w, h);
    taken.push(at);
    ctx.strokeText(l.text, at.x / s, at.y / s);
    ctx.fillStyle = C.ink;
    ctx.fillText(l.text, at.x / s, at.y / s);
  }

  // Activity markers with portraits.
  const hits: MapHit[] = [];
  for (const { a, x, y } of people) {
    portraitDisc(ctx, x, y, face / s, a.who, '#fff8e9', C.ink, 3 / s);
    hits.push({ id: a.id, x: x * s, y: y * s, r: 30 });
  }
  // You are here: your own face, ringed in barn red.
  portraitDisc(ctx, me.x, me.y, myFace / s, me.who, '#f2dfb8', C.barnRed, 4 / s);
  ctx.font = `900 ${Math.round(13 / s)}px ui-rounded, system-ui, sans-serif`;
  ctx.lineWidth = 5 / s;
  ctx.strokeStyle = C.ink;
  ctx.strokeText('You', me.x, youY);
  ctx.fillStyle = '#fff8e9';
  ctx.fillText('You', me.x, youY);
  // Frame.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
  return hits;
}

/** A round head-and-shoulders portrait, framed like the cards' portraits (paintPortrait). */
function portraitDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  who: FamilyId,
  fill: string,
  ring: string,
  ringW: number,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const L = FAMILY[who].look;
  const k = (r * 2) / 46 / L.scale;
  ctx.translate(x - 2 * k, y + 40 * k * L.scale);
  ctx.scale(k, k);
  drawPerson(ctx, L, { x: 0, y: 0, faceX: 1, speed01: 0, walkPhase: 0, clock: 0.4, ghost: true });
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = ringW;
  ctx.strokeStyle = ring;
  ctx.stroke();
}
