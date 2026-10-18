// `wit migrate <path>… [-w]` — rewrite Wit 0.2 syntax as 0.3 (see
// migrate.ts). Directories are searched for `.wit` files. Each file is
// rewritten against the definitions in it and the files it references.
// One file without -w prints the result; -w writes each changed file.

import * as fs from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { closelessNames, lex, WitError } from '@witlang/parser';

import type { CliIo } from './bin.js';
import { migrate, scanDefs, type DefTable } from './migrate.js';

interface Input { file: string; source: string; }

export function runMigrate(args: readonly string[], io: CliIo): number {
  const write = args.includes('-w') || args.includes('--write');
  const paths = args.filter((a) => a !== '-w' && a !== '--write');
  if (paths.length === 0) {
    io.stderr('wit migrate: usage: wit migrate <file|dir>… [-w|--write]\n');
    return 2;
  }
  const files = paths.flatMap(witFiles);
  const inputs = files.map((file) => ({ file, source: fs.readFileSync(file, 'utf8') }));
  let failed = 0;
  for (const input of inputs) {
    const scope = referenceClosure(input.file);
    const closeless = allCloseless(scope);
    const defs = scanDefs(scope.map((i) => i.source), closeless);
    const print = !write && files.length === 1;
    if (!migrateOne(input, { defs, closeless, write, print }, io)) failed += 1;
  }
  return failed > 0 ? 1 : 0;
}

// The file and every file it references, transitively. The prescan reads
// a header and a 0.2 capture list alike, so it doesn't matter whether a
// referenced file has been rewritten already.
function referenceClosure(file: string): Input[] {
  const seen = new Map<string, Input>();
  const visit = (path: string): void => {
    const abs = resolve(path);
    if (seen.has(abs) || !fs.existsSync(abs)) return;
    const source = fs.readFileSync(abs, 'utf8');
    seen.set(abs, { file: abs, source });
    for (const m of source.matchAll(/^[ \t]*reference[ \t]+(\S+)/gm)) visit(join(dirname(abs), m[1]!));
  };
  visit(file);
  return [...seen.values()];
}

interface RunOpts { defs: DefTable; closeless: string[]; write: boolean; print: boolean; }

function migrateOne(input: Input, opts: RunOpts, io: CliIo): boolean {
  try {
    const res = migrate(input.source, input.file, opts);
    for (const w of res.warnings) io.stderr(`${input.file}:${w.line}:${w.col}: warning: ${w.message}\n`);
    const changed = res.output !== input.source.replace(/\r\n?/g, '\n');
    if (opts.print) io.stdout(res.output);
    else if (changed && opts.write) fs.writeFileSync(input.file, res.output);
    else if (changed) io.stdout(`${input.file}: needs migrating\n`);
    return true;
  } catch (err) {
    const at = err instanceof WitError ? `:${err.loc.line}:${err.loc.col}: ${err.code}` : '';
    io.stderr(`${input.file}${at}: ${(err as Error).message}\n`);
    return false;
  }
}

function witFiles(path: string): string[] {
  if (!fs.statSync(path).isDirectory()) return [path];
  return fs.readdirSync(path).sort().flatMap((name) => {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) return [];
    const abs = join(path, name);
    if (fs.statSync(abs).isDirectory()) return witFiles(abs);
    return name.endsWith('.wit') ? [abs] : [];
  });
}

// Definitions without a body slot, from every file: their uses take no
// close, which decides how the files lex.
function allCloseless(inputs: readonly Input[]): string[] {
  const names = new Set<string>();
  for (const { source } of inputs) {
    try {
      for (const n of closelessNames(lex(source))) names.add(n);
    } catch {
      // A file that does not lex contributes no names.
    }
  }
  return [...names];
}
