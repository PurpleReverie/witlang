// Stray-token demotion — keep ordinary prose verbatim.
//
// The lexer recognises structural markers anywhere (`name@`, `C#`, `!!`,
// `...`, `(if`, `|`, `||`), so prose such as an email address, "C#",
// "Wow!!", an elided quotation or "(if any)" arrives as structure. A marker
// that no open construct can use is demoted here, before parsing, to a
// textRun holding its exact source text. Without this pass the parser
// dropped such tokens and split the paragraph around them.

import type { TextRun, Token } from './tokens.js';
import { closelessNames } from './parser-closeless.js';
import { keep, demote, type StrayState } from './parser-stray-state.js';
import {
  endParagraphScopes, insideDef, onAdditive, onBangBang, onClose, onHashOpen, onNodeOpen,
} from './parser-stray-scopes.js';
import {
  isCaptureList, isPipeParam, onDelimited, onParenClose, onStatementOpen,
} from './parser-stray-delims.js';

export function demoteStrayTokens(
  tokens: Token[], source: string, extraCloseless: Iterable<string> = [],
): Token[] {
  const st = initialState(tokens, source, closelessNames(tokens, extraCloseless));
  let i = 0;
  while (i < tokens.length) i = step(st, i);
  return mergeTextRuns(st.out);
}

function initialState(
  tokens: Token[], source: string, closeless: ReadonlySet<string>,
): StrayState {
  return {
    tokens, source, out: [], scopes: [], closeless,
    statements: 0, parens: 0, closers: indexClosers(tokens),
  };
}

function indexClosers(tokens: Token[]): Map<string, number[]> {
  const map = new Map<string, number[]>();
  tokens.forEach((t, i) => {
    const key = closerKey(t);
    if (key !== null) map.set(key, [...(map.get(key) ?? []), i]);
  });
  return map;
}

function closerKey(t: Token): string | null {
  if (t.kind === 'nodeClose' && t.name !== null) return `node:${t.name}`;
  if (t.kind === 'hashClose') return `def:${t.name}`;
  return null;
}

// Each handler returns the index of the next token to examine.
function step(st: StrayState, i: number): number {
  const tok = st.tokens[i];
  switch (tok.kind) {
    case 'nodeOpen': return onNodeOpen(st, i, tok.name);
    case 'nodeClose': return tok.name === null ? keep(st, i) : onClose(st, i, 'node', tok.name);
    case 'additivePrefix': return onAdditive(st, i);
    case 'hashOpen': return onHashOpen(st, i);
    case 'hashClose': return onClose(st, i, 'def', tok.name);
    case 'bangBang': return onBangBang(st, i);
    case 'bodySlotMarker': return insideDef(st) ? keep(st, i) : demote(st, i, i);
    case 'paragraphBreak': endParagraphScopes(st); return keep(st, i);
    case 'parenStatementOpen': return onStatementOpen(st, i);
    case 'parenOpen': st.parens += 1; return keep(st, i);
    case 'parenClose': return onParenClose(st, i);
    case 'pipeOpen': return onDelimited(st, i, 'pipeClose', isPipeParam(st, i));
    case 'captureOpen': return onDelimited(st, i, 'captureClose', isCaptureList(st));
    default: return keep(st, i);
  }
}

// ---------------------------------------------------------------------------
// Merge adjacent textRuns left behind by demotion.
// ---------------------------------------------------------------------------

function mergeTextRuns(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const tok of tokens) {
    const prev = out[out.length - 1];
    if (tok.kind === 'textRun' && prev?.kind === 'textRun' && touches(prev, tok)) {
      out[out.length - 1] = joinRuns(prev, tok);
    } else {
      out.push(tok);
    }
  }
  return out;
}

function touches(a: Token, b: Token): boolean {
  return a.loc.offset + a.loc.length === b.loc.offset;
}

function joinRuns(a: TextRun, b: TextRun): TextRun {
  return {
    kind: 'textRun',
    value: a.value + b.value,
    loc: { ...a.loc, length: b.loc.offset + b.loc.length - a.loc.offset },
  };
}
