#!/usr/bin/env node
// CLI entry. Dispatches subcommands by switching on argv[2] — no
// dependency on a CLI library (DS-18: zero runtime deps in @witlang/cli).
//
// Usage:
//   wit parse <file>            Parse a .wit file, print AST as JSON.
//   wit check <file>…           Dry-run build (parse, load, resolve, expand);
//                               report errors (exit 1).
//   wit fmt <file> [-w]         Re-indent to match structural nesting; -w
//                               writes in place. Prose is preserved; raw
//                               @@ bodies and values are left untouched.
//   wit build <file> [-o out]   Render to stdout or file. Format inferred
//                               from -o extension (.html/.md/.pdf), or set
//                               with --format html|md|pdf. HTML is a
//                               self-contained styled document by default;
//                               --raw drops the theme for a reset-only page
//                               you style yourself; --fragment emits the
//                               bare <article> for embedding. PDF paginates
//                               the document with a headless system Chrome.
//   wit tokens [--parser] <file> | -e <source>
//                               Print the token stream (debugging aid).
//   wit migrate <file|dir>… [-w]
//                               Rewrite Wit 0.2 syntax as 0.3.
//   wit --version | --help

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runParse } from './cmd-parse.js';
import { runCheck } from './cmd-check.js';
import { runBuild } from './cmd-build.js';
import { runFmt } from './cmd-fmt.js';
import { runTour } from './cmd-tour.js';
import { runTokens } from './cmd-tokens.js';
import { runMigrate } from './cmd-migrate.js';

export const VERSION = '0.3.0';

export const HELP_TEXT = [
  'wit v' + VERSION,
  '',
  'Usage:',
  '  wit parse <file>',
  '  wit check <file>… [--template name] [--sources wit.sources.json --allow-exec] [--env .env]',
  '  wit fmt <file> [-w|--write | --check]',
  '  wit build <file> [-o out.html|out.md|out.pdf] [--format html|md|pdf] [--raw | --fragment]',
  '                    [--template paper|thesis|report|letter|article|book|manuscript|document]',
  '                    [--paper a4|a5|letter|legal]',
  '                    [--sources wit.sources.json --allow-exec] [--env .env]',
  '  wit tour <file>',
  '  wit tokens [--parser] <file> | -e <source>',
  '  wit migrate <file|dir>… [-w|--write]',
  '  wit --version | --help',
].join('\n');

export interface CliIo {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
}

export async function runCli(argv: readonly string[], io: CliIo): Promise<number> {
  const cmd = argv[0];
  if (cmd === undefined || cmd === '--help' || cmd === '-h') {
    io.stdout(HELP_TEXT + '\n');
    return 0;
  }
  if (cmd === '--version' || cmd === '-v') {
    io.stdout(VERSION + '\n');
    return 0;
  }
  return await dispatch(cmd, argv.slice(1), io);
}

async function dispatch(cmd: string, rest: readonly string[], io: CliIo): Promise<number> {
  if (cmd === 'parse') return runParse(rest, io);
  if (cmd === 'check') return runCheck(rest, io);
  if (cmd === 'fmt') return runFmt(rest, io);
  if (cmd === 'build') return runBuild(rest, io);
  if (cmd === 'tour') return runTour(rest, io);
  if (cmd === 'tokens') return runTokens(rest, io);
  if (cmd === 'migrate') return runMigrate(rest, io);
  io.stderr(`wit: unknown command "${cmd}"\n${HELP_TEXT}\n`);
  return 2;
}

// Direct invocation guard — only run main when this module is the entry point.
// Resolve symlinks on both sides so `node_modules/.bin/wit` (a symlink into
// the real package) still detects as the entry point.
const isMain = (() => {
  const entryArg = process.argv[1];
  if (!entryArg) return false;
  try {
    return fileURLToPath(import.meta.url) === realpathSync(entryArg);
  } catch {
    return false;
  }
})();
if (isMain) {
  // `wit build x.wit | head` closes the pipe early; that is not an error.
  process.stdout.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EPIPE') process.exit(0);
    throw err;
  });
  const io: CliIo = {
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
  };
  // Set exitCode instead of calling process.exit immediately: with a
  // piped stdout (the usual harness setup) `process.stdout.write`
  // returns false under backpressure and `process.exit` will then
  // truncate pending data. Setting exitCode lets the event loop drain
  // the streams before exiting naturally.
  runCli(process.argv.slice(2), io).then((code) => {
    process.exitCode = code;
  }, (err: unknown) => {
    io.stderr(`wit: fatal: ${(err as Error).message ?? String(err)}\n`);
    process.exitCode = 1;
  });
}
