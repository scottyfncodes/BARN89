// Builds dist/sw.js from the hand-written src/sw.js: fills in the list of files to keep for
// offline play (the built app shell, JS, CSS and everything in public/) and a version that
// changes whenever any of them does. Production builds only; `vite dev` never sees a worker.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function serviceWorker() {
  let publicDir = 'public';
  return {
    name: 'barn89-service-worker',
    apply: 'build',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const built = Object.keys(bundle)
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort();
      for (const f of built) {
        const out = bundle[f];
        hash.update(f);
        hash.update(out.type === 'chunk' ? out.code : out.source);
      }
      const extra = readdirSync(publicDir)
        .filter((f) => !f.startsWith('.'))
        .sort();
      for (const f of extra) {
        hash.update(f);
        hash.update(readFileSync(join(publicDir, f)));
      }
      // The page is kept under its folder's address ('./'), which is how it is opened.
      const files = ['./', ...built.filter((f) => f !== 'index.html'), ...extra];
      const template = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8');
      hash.update(template);
      const fill = (src, slot, value) => {
        if (src.split(slot).length !== 2) throw new Error(`src/sw.js needs ${slot} exactly once`);
        return src.replace(slot, value);
      };
      const version = JSON.stringify(hash.digest('hex').slice(0, 12));
      const source = fill(fill(template, "'__BARN89_VERSION__'", version), "['__BARN89_FILES__']", JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
