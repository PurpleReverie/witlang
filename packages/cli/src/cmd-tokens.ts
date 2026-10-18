// `wit tokens <file> | -e <source>` — print the token stream, one token
// per line: `line:col  kind  {payload}  "source text"`. With `--parser`,
// print the stream the parser walks (stray markers demoted to prose)
// instead of the raw lexer output. A debugging aid for "why did this
// prose turn into structure?".

import * as fs from 'node:fs';
import { lex, parserTokens, WitError, type Token } from '@witlang/parser';
import type { CliIo } from './bin.js';

interface TokensArgs {
  source: string;
  label: string;
  parser: boolean;
}

export function runTokens(args: readonly string[], io: CliIo): number {
  const parsed = parseArgs(args, io);
  if (parsed === null) return 2;
  try {
    const tokens = parsed.parser
      ? parserTokens(parsed.source, parsed.label)
      : lex(parsed.source, parsed.label);
    io.stdout(tokens.map((t) => formatToken(t, parsed.source)).join('\n') + '\n');
    return 0;
  } catch (err) {
    io.stderr(formatError(err, parsed.label));
    return 1;
  }
}

function parseArgs(args: readonly string[], io: CliIo): TokensArgs | null {
  const parser = args.includes('--parser');
  const rest = args.filter((a) => a !== '--parser');
  if (rest[0] === '-e' && rest[1] !== undefined) {
    return { source: rest[1].replace(/\\n/g, '\n'), label: '<-e>', parser };
  }
  if (rest[0] === undefined || rest[0].startsWith('-') || rest.length > 1) {
    io.stderr('wit tokens: usage: wit tokens [--parser] <file> | -e <source>\n');
    return null;
  }
  const source = readOrNull(rest[0], io);
  return source === null ? null : { source, label: rest[0], parser };
}

function readOrNull(file: string, io: CliIo): string | null {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    io.stderr(`wit tokens: cannot read ${file}: ${(err as Error).message}\n`);
    return null;
  }
}

function formatToken(tok: Token, source: string): string {
  const { loc, kind, ...payload } = tok;
  const pos = `${loc.line}:${loc.col}`.padEnd(8);
  const extra = Object.keys(payload).length > 0 ? JSON.stringify(payload) : '';
  const text = source.replace(/\r\n?/g, '\n').slice(loc.offset, loc.offset + loc.length);
  return `${pos}${kind.padEnd(20)} ${extra.padEnd(24)} ${JSON.stringify(text)}`;
}

function formatError(err: unknown, label: string): string {
  if (err instanceof WitError) {
    return `${label}:${err.loc.line}:${err.loc.col}: ${err.code}: ${err.message}\n`;
  }
  return `wit tokens: ${(err as Error).message ?? String(err)}\n`;
}
