import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { bundledTemplate, templatesDir } from './template-paths.js';
import { computeAbsPath } from './resolver-files.js';

describe('bundled templates', () => {
  it('maps wit/<name> into the shipped templates folder', () => {
    expect(bundledTemplate('wit/paper')).toBe(join(templatesDir(), 'paper.wit'));
    expect(computeAbsPath('/p/main.wit', 'wit/paper')).toMatch(/templates\/paper\.wit$/);
  });

  it('leaves ordinary paths alone', () => {
    expect(bundledTemplate('./wit/paper')).toBeNull();
  });

});
