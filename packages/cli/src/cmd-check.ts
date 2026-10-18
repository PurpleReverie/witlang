// `wit check <file>… [--sources f] [--env f] [--allow-exec] [--template t]` — run each
// file through the same pipeline as `wit build` (parse, load, resolve,
// expand) without rendering, and report the first error per file.
// Exits 0 when every file is clean, 1 if any failed, 2 on usage errors.

import * as fs from 'node:fs';
import type { CliIo } from './bin.js';
import { compile, formatStageError, formatWarnings, type DataOptions } from './pipeline.js';
import { templateList, templateName, withTemplate } from './template.js';

interface CheckArgs extends DataOptions {
  files: string[];
  template?: string;
}

export function runCheck(args: readonly string[], io: CliIo): number {
  const parsed = parseArgs(args, io);
  if (parsed === null) return 2;
  let failed = false;
  for (const file of parsed.files) {
    if (!checkOne(file, parsed, io)) failed = true;
  }
  return failed ? 1 : 0;
}

function parseArgs(args: readonly string[], io: CliIo): CheckArgs | null {
  const out: CheckArgs = { files: [], sourcesPath: undefined, envPath: undefined, allowExec: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--allow-exec') { out.allowExec = true; continue; }
    if (a === '--template') {
      if (!setTemplate(out, args[++i], io)) return null;
      continue;
    }
    if (a === '--sources' || a === '--env') {
      const v = args[++i];
      if (v === undefined) return usage(io, `${a} requires a path`);
      if (a === '--sources') out.sourcesPath = v; else out.envPath = v;
      continue;
    }
    if (a.startsWith('-')) return usage(io, `unknown option ${a}`);
    out.files.push(a);
  }
  return out.files.length === 0 ? usage(io, 'missing <file> argument') : out;
}

function setTemplate(out: CheckArgs, value: string | undefined, io: CliIo): boolean {
  const name = templateName(value);
  if (name === null) return usage(io, `--template takes one of ${templateList()}`) ?? false;
  out.template = name;
  return true;
}

function usage(io: CliIo, problem: string): null {
  io.stderr(`wit check: ${problem}\nusage: wit check <file>… [--sources f] [--env f] [--allow-exec] [--template t]\n`);
  return null;
}

function checkOne(file: string, data: CheckArgs, io: CliIo): boolean {
  let source: string;
  try {
    source = fs.readFileSync(file, 'utf8');
  } catch (err) {
    io.stderr(`wit check: cannot read ${file}: ${(err as Error).message}\n`);
    return false;
  }
  try {
    const expanded = compile(file, withTemplate(source, data.template), data);
    io.stderr(formatWarnings(expanded.warnings, file));
    io.stdout(`ok: ${file}\n`);
    return true;
  } catch (err) {
    io.stderr(formatStageError(err, file, 'check'));
    return false;
  }
}
