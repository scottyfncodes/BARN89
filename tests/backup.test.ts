import { describe, expect, it } from 'vitest';
import { MAX_STARS } from '../src/content/activities';
import { PIECES } from '../src/content/blueStar';
import { SPECIES_COUNT } from '../src/content/wildlife';
import { BACKUP_VERSION, crc32Hex, decodeBackup, encodeBackup } from '../src/core/backup';
import { freshSave, normalize, type SaveData } from '../src/core/save';

const XMAS = new Date(2026, 11, 25, 9, 0);

function played(): SaveData {
  const s = freshSave();
  s.explorer = 'grandpa';
  s.stars = { 'kitten-1': 3, 'mower-1': 2, 'woodpile-1': 1 };
  s.best = { 'kitten-1': 1830 };
  s.ornaments = ['orn-barn', 'orn-coop', 'orn-pond'];
  s.wildlife = ['roadrunner', 'heron'];
  s.restored = { cabinet: { parts: PIECES[0].parts.map(() => '#3d7fd6'), star: [0.5, 0.4] } };
  // Names can be anything a family types, accents included.
  s.names = { pip: 'José' };
  s.presents = ['grandpa'];
  s.seen = ['gift', 'welcome'];
  s.keepsakes = { made: { fort: 2 }, art: true, finds: ['feather'] };
  return s;
}

/** Wraps a payload object the way the game does, for codes the encoder wouldn't write today. */
function wrap(body: unknown, version = BACKUP_VERSION): string {
  const bytes = new TextEncoder().encode(JSON.stringify(body));
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `B89.${version}.${b64}.${crc32Hex(b64)}`;
}

describe('backup codes', () => {
  it('round-trip a played save exactly', () => {
    const save = played();
    const code = encodeBackup(save, XMAS);
    expect(code).toMatch(/^B89\.1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/);
    const back = decodeBackup(code);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.save).toEqual(normalize(save));
    expect(back.at).toBe('2026-12-25');
    expect(back.summary).toEqual({
      stars: 6,
      maxStars: MAX_STARS,
      ornaments: 3,
      maxOrnaments: 8,
      wildlife: 2,
      maxWildlife: SPECIES_COUNT,
      restored: 1,
      maxRestored: PIECES.length,
    });
  });

  it('leave out what is still at its fresh-start value, so codes stay short', () => {
    expect(encodeBackup(freshSave(), XMAS).length).toBeLessThan(80);
    const back = decodeBackup(encodeBackup(freshSave(), XMAS));
    expect(back.ok && back.save).toEqual(freshSave());
  });

  it('survive the way people paste: spaces, line breaks, quotes', () => {
    const code = encodeBackup(played(), XMAS);
    const messy = `  "${code.slice(0, 30)}\n${code.slice(30, 61)} ${code.slice(61)}"\n`;
    expect(decodeBackup(messy).ok).toBe(true);
  });

  it('refuse a code with a wrong checksum or a missing piece', () => {
    const code = encodeBackup(played(), XMAS);
    const [p, v, payload, sum] = code.split('.');
    const flipped = payload.slice(0, 10) + (payload[10] === 'A' ? 'B' : 'A') + payload.slice(11);
    expect(decodeBackup(`${p}.${v}.${flipped}.${sum}`)).toEqual({ ok: false, problem: 'damaged' });
    expect(decodeBackup(`${p}.${v}.${payload}.00000000`)).toEqual({ ok: false, problem: 'damaged' });
    expect(decodeBackup(code.slice(0, -12))).toEqual({ ok: false, problem: 'damaged' });
    // Checksum fine, contents not a save.
    expect(decodeBackup(wrap('just a string'))).toEqual({ ok: false, problem: 'damaged' });
  });

  it('say plainly when it is not a code at all, or nothing was pasted', () => {
    expect(decodeBackup('')).toEqual({ ok: false, problem: 'empty' });
    expect(decodeBackup('   \n')).toEqual({ ok: false, problem: 'empty' });
    expect(decodeBackup('Merry Christmas from Barn 89')).toEqual({ ok: false, problem: 'notACode' });
    expect(decodeBackup('B89.x.abc.12345678')).toEqual({ ok: false, problem: 'notACode' });
  });

  it('know a code from a newer Barn 89 when they see one', () => {
    expect(decodeBackup(wrap({ at: '2027-06-01', s: {} }, BACKUP_VERSION + 1))).toEqual({ ok: false, problem: 'newer' });
  });

  it('bring an older save forward into today\'s shape', () => {
    // A save from before the treehouse, the creek treasures, the kids' keepsakes and the bikes,
    // when Grandpa's hunt still sent you after his reading glasses.
    const old = {
      v: 1,
      explorer: 'jay',
      stars: { 'mower-1': 3, 'mower-2': 1 },
      ornaments: ['orn-barn'],
      hunt: { found: ['glasses', 'hat'], done: false },
      cosmetics: { hat: 'cowboy', mower: 'gold', ride: true },
      seen: ['gift'],
    };
    const back = decodeBackup(wrap({ at: '2026-11-02', s: old }));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.at).toBe('2026-11-02');
    expect(back.save.explorer).toBe('jay');
    expect(back.save.hunt.found).toEqual(['keys', 'hat']);
    expect(back.save.cosmetics.mower).toBe('gold');
    expect(back.save.cosmetics.bikes).toEqual([]);
    expect(back.save.treehouse).toEqual(freshSave().treehouse);
    expect(back.save.keepsakes).toEqual(freshSave().keepsakes);
    expect(back.summary.stars).toBe(4);
    // A code with no date on it still restores.
    const undated = decodeBackup(wrap({ s: old }));
    expect(undated.ok && undated.at).toBe(null);
  });
});
