import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Tests import the `@witlang/*` packages from source, so an edit is picked
// up without a rebuild (and watch mode works). The global setup still runs
// an incremental `tsc --build` for the few tests that spawn the built CLI.
const src = (pkg: string): string =>
  fileURLToPath(new URL(`./packages/${pkg}/src/index.ts`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@witlang/parser': src('parser'),
      '@witlang/runtime': src('runtime'),
      '@witlang/render-html': src('render-html'),
      '@witlang/render-markdown': src('render-markdown'),
    },
  },
  test: {
    globalSetup: ['tests/runner/build-setup.ts'],
    include: [
      'tests/fixtures/**/*.test.ts',
      'tests/integration/**/*.test.ts',
      'tests/errors/**/*.test.ts',
      'tests/runner/**/*.test.ts',
      'packages/**/*.test.ts',
    ],
  },
});
