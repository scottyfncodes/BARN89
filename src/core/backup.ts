import { MAX_STARS, ORNAMENT_COUNT, totalStars } from '../content/activities';
import { PIECES } from '../content/blueStar';
import { SPECIES_COUNT } from '../content/wildlife';
import { freshSave, normalize, type SaveData } from './save';

/**
 * Backup codes: the whole save as one line of text that can be pasted into a note or a message
 * and pasted back on another phone, or into the Home Screen copy of the game.
 *
 *   B89.1.<payload>.<checksum>
 *
 * The payload is base64url of UTF-8 JSON, `{ at, s }`, where `s` is the save with every field
 * still at its fresh-start value left out (restoring fills them back in). The checksum is CRC-32
 * of the payload, so a code that lost a few characters on the way is caught before it replaces
 * anything. The `1` is the code format; a code from a newer Barn 89 says so instead of guessing.
 */
const PREFIX = 'B89';
export const BACKUP_VERSION = 1;

export interface BackupSummary {
  stars: number;
  maxStars: number;
  ornaments: number;
  maxOrnaments: number;
  wildlife: number;
  maxWildlife: number;
  restored: number;
  maxRestored: number;
}

export type BackupProblem = 'empty' | 'notACode' | 'damaged' | 'newer';

export type Decoded = { ok: true; save: SaveData; at: string | null; summary: BackupSummary } | { ok: false; problem: BackupProblem };

export function summarize(s: SaveData): BackupSummary {
  return {
    stars: totalStars(s),
    maxStars: MAX_STARS,
    ornaments: s.ornaments.length,
    maxOrnaments: ORNAMENT_COUNT,
    wildlife: s.wildlife.length,
    maxWildlife: SPECIES_COUNT,
    restored: Object.keys(s.restored).length,
    maxRestored: PIECES.length,
  };
}

/** `now` as a plain local date ("2026-12-21"), for "Backed up on ...". */
function day(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function encodeBackup(save: SaveData, now = new Date()): string {
  const base = freshSave() as unknown as Record<string, unknown>;
  const s: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(save)) if (k === 'v' || JSON.stringify(v) !== JSON.stringify(base[k])) s[k] = v;
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify({ at: day(now), s })));
  return `${PREFIX}.${BACKUP_VERSION}.${payload}.${crc32Hex(payload)}`;
}

export function decodeBackup(text: string): Decoded {
  // Pasting picks up all sorts: spaces, line breaks, quotes, the odd invisible character.
  const code = text.replace(/[\s"'`\u200b-\u200d\ufeff]/g, '');
  if (!code) return { ok: false, problem: 'empty' };
  const parts = code.split('.');
  if (parts[0].toUpperCase() !== PREFIX || !/^\d+$/.test(parts[1] ?? '')) return { ok: false, problem: 'notACode' };
  if (Number(parts[1]) > BACKUP_VERSION) return { ok: false, problem: 'newer' };
  // It is one of ours, but a piece went missing on the way (usually the end, when copying by hand).
  if (parts.length !== 4) return { ok: false, problem: 'damaged' };
  const [, , payload, sum] = parts;
  if (!/^[A-Za-z0-9_-]+$/.test(payload) || sum.toLowerCase() !== crc32Hex(payload)) return { ok: false, problem: 'damaged' };
  let body: { at?: unknown; s?: unknown };
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(fromBase64Url(payload)));
  } catch {
    return { ok: false, problem: 'damaged' };
  }
  if (!body || typeof body !== 'object' || !body.s || typeof body.s !== 'object') return { ok: false, problem: 'damaged' };
  // Whatever the save looked like when it was backed up, it comes back in today's shape.
  const save = normalize(body.s);
  const at = typeof body.at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.at) ? body.at : null;
  return { ok: true, save, at, summary: summarize(save) };
}

/* ---------------------------------------------------------------------------------------- */

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let table: Uint32Array | null = null;
export function crc32Hex(s: string): string {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < s.length; i++) crc = table[(crc ^ s.charCodeAt(i)) & 0xff] ^ (crc >>> 8);
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}
