// Vitest global setup: bring `packages/*/dist` up to date before the run.
//
// Most tests import the packages from source (see vitest.config.ts), but
// feature-tour.test.ts spawns the built `wit` binary. `tsc --build` is
// incremental, so this costs well under a second when nothing changed.
//
// It also refuses to run when compiled `.js` sits inside a `src/` folder.
// A relative import like `./cmd-check.js` resolves to that file before the
// `.ts`, so the tests would silently exercise stale code.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export default function setup(): void {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  assertNoBuildOutputInSrc(root);
  execFileSync('npx', ['tsc', '--build'], { cwd: root, stdio: 'inherit' });
}

function assertNoBuildOutputInSrc(root: string): void {
  const stray = readdirSync(join(root, 'packages')).flatMap((pkg) => {
    const src = join(root, 'packages', pkg, 'src');
    if (!existsSync(src)) return [];
    return readdirSync(src, { recursive: true })
      .map(String)
      .filter((f) => f.endsWith('.js'))
      .map((f) => join('packages', pkg, 'src', f));
  });
  if (stray.length > 0) {
    throw new Error(
      `compiled .js inside src/ would shadow the .ts sources in tests — delete it:\n  ${stray.join('\n  ')}`,
    );
  }
}
