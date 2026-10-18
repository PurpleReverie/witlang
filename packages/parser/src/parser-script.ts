// Script-block + @scriptCall parsing.
//
// parseScriptBlock(cursor, inline)
//   - cursor must point at a `scriptOpen` token. Consumes the
//     ScriptOpen + optional ScriptBlockContent + ScriptClose triple
//     and returns a ScriptBlock AST node.
//   - The `inline` flag is set by the caller based on context:
//       block-level driver  → inline = false
//       inline-level parser → inline = true
//
// parseScriptCall(cursor)
//   - Called by parser-nodes when it sees `@scriptCall(...)`.
//   - Cursor points at the NodeOpen for `scriptCall`. The first arg is
//     a bare-word function identifier (StringValue-like). Additional
//     comma-separated args are captured as raw strings.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

import type { ScriptBlock, ScriptCall } from './ast.js';
import type { Loc } from './loc.js';
import type { TokenCursor } from './parser-cursor.js';
import type {
  NodeOpen,
  ParenArgs,
  ScriptBlockContent,
  ScriptClose,
  ScriptOpen,
} from './tokens.js';

export function parseScriptBlock(
  cursor: TokenCursor,
  inline: boolean,
): ScriptBlock {
  const open = cursor.advance() as ScriptOpen;
  const content = consumeContent(cursor);
  const close = consumeClose(cursor, open.loc);
  return {
    kind: 'scriptBlock',
    content,
    inline,
    loc: spanLoc(open.loc, close),
  };
}

function consumeContent(cursor: TokenCursor): string {
  const tok = cursor.current();
  if (tok.kind !== 'scriptBlockContent') return '';
  cursor.advance();
  return (tok as ScriptBlockContent).text;
}

function consumeClose(cursor: TokenCursor, fallback: Loc): Loc {
  const tok = cursor.current();
  if (tok.kind === 'scriptClose') {
    cursor.advance();
    return (tok as ScriptClose).loc;
  }
  return fallback;
}

// ---------------------------------------------------------------------------
// @scriptCall(...) parsing.
// ---------------------------------------------------------------------------

// Returns true if the cursor sits at `nodeOpen` with name === 'scriptCall'
// followed by its `(…)` args (the call form). Bare `@scriptCall` references
// without parens fall through to the regular NodeUse path.
export function isScriptCallStart(cursor: TokenCursor): boolean {
  const tok = cursor.current();
  if (tok.kind !== 'nodeOpen' || tok.name !== 'scriptCall') return false;
  return cursor.peek(1).kind === 'parenArgs';
}

export function parseScriptCall(cursor: TokenCursor): ScriptCall {
  const open = cursor.advance() as NodeOpen;
  const argsTok = cursor.advance() as ParenArgs;
  const args = splitScriptArgs(argsTok.raw);
  const fnName = args.length > 0 ? args[0]! : '';
  return {
    kind: 'scriptCall',
    fnName,
    args: args.slice(1),
    loc: spanLoc(open.loc, argsTok.loc),
  };
}

// JavaScript-like arguments: split on top-level commas, keeping commas
// inside quotes and brackets.
function splitScriptArgs(raw: string): string[] {
  const out: string[] = [];
  let buf = '';
  let quote: string | null = null;
  let depth = 0;
  for (const c of raw) {
    if (quote !== null) { if (c === quote) quote = null; }
    else if (c === '"' || c === "'") quote = c;
    else if ('([{'.includes(c)) depth += 1;
    else if (')]}'.includes(c)) depth -= 1;
    else if (c === ',' && depth === 0) { out.push(buf.trim()); buf = ''; continue; }
    buf += c;
  }
  if (buf.trim() !== '') out.push(buf.trim());
  return out;
}

function spanLoc(start: Loc, end: Loc): Loc {
  return {
    file: start.file,
    line: start.line,
    col: start.col,
    offset: start.offset,
    length: end.offset + end.length - start.offset,
  };
}
