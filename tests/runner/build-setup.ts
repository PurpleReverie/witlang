// Vitest global setup: bring `packages/*/dist` up to date before the run.
//
// Most tests import the packages from source (see vitest.config.ts), but
// feature-tour.test.ts spawns the built `wit` binary. `tsc --build` is
// incremental, so this costs well under a second when nothing changed.

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export default function setup(): void {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  execFileSync('npx', ['tsc', '--build'], { cwd: root, stdio: 'inherit' });
}
