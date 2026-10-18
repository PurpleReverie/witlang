import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { bundledFormat, formatsDir } from './format-paths.js';
import { computeAbsPath } from './resolver-files.js';

describe('bundled formats', () => {
  it('maps wit/<name> into the shipped formats folder', () => {
    expect(bundledFormat('wit/paper')).toBe(join(formatsDir(), 'paper.wit'));
    expect(computeAbsPath('/p/main.wit', 'wit/paper')).toMatch(/formats\/paper\.wit$/);
  });

  it('leaves ordinary paths alone', () => {
    expect(bundledFormat('./wit/paper')).toBeNull();
  });

});
