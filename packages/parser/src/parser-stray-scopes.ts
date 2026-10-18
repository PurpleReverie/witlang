// Stray pass: node uses and definitions — open scopes, their closers,
// and `!!`. See parser-stray.ts.

import {
  demote, findScope, hasCloserAfter, keep,
  type Scope, type StrayState,
} from './parser-stray-state.js';

export function onNodeOpen(st: StrayState, i: number, name: string): number {
  st.scopes.push({
    type: 'node', name, line: st.tokens[i].loc.line,
    closable: hasCloserAfter(st, `node:${name}`, i), singleLine: false,
  });
  return keep(st, i);
}

export function onAdditive(st: StrayState, i: number): number {
  const next = st.tokens[i + 1];
  if (next?.kind === 'hashOpen' && isDefHeader(st, i + 1)) return keep(st, i);
  return demote(st, i, next?.kind === 'hashOpen' ? i + 1 : i);
}

export function onHashOpen(st: StrayState, i: number): number {
  const tok = st.tokens[i];
  if (tok.kind !== 'hashOpen' || !isDefHeader(st, i)) return demote(st, i, i);
  st.scopes.push({
    type: 'def', name: tok.name, line: tok.loc.line,
    closable: hasCloserAfter(st, `def:${tok.name}`, i),
    singleLine: isSingleLineHeader(st, i),
  });
  return keep(st, i);
}

// `#name` opens a definition when it is closed later (`name#`), or is
// followed by `:`, a capture list, or the end of its line. Otherwise it is
// prose — a hashtag such as "#MeToo".
function isDefHeader(st: StrayState, i: number): boolean {
  const tok = st.tokens[i];
  if (tok.kind === 'hashOpen' && hasCloserAfter(st, `def:${tok.name}`, i)) return true;
  const next = st.tokens[i + 1];
  if (next === undefined || next.kind !== 'textRun') return true;
  if (/^[ \t]*\n/.test(next.value) || next.value.startsWith(':')) return true;
  return /^[ \t]*$/.test(next.value) && st.tokens[i + 2]?.kind === 'captureOpen';
}

function isSingleLineHeader(st: StrayState, i: number): boolean {
  const next = st.tokens[i + 1];
  return next?.kind === 'textRun' && /^:(?![ \t]*\n)/.test(next.value);
}

export function insideDef(st: StrayState): boolean {
  return st.scopes.some((s) => s.type === 'def');
}

// `name@` / `name#` close the nearest open scope of that name; with none
// open they are prose — an email address, "C#", a URL fragment.
export function onClose(st: StrayState, i: number, type: Scope['type'], name: string): number {
  const at = findScope(st, (s) => s.type === type && s.name === name);
  if (at >= 0) {
    st.scopes.length = at;
    return keep(st, i);
  }
  return looksLikeTypoClose(st, i, type) ? keep(st, i) : demote(st, i, i);
}

// Inside an open node, a free-standing `wrong@` is a mistyped closer —
// keep it so the parser reports E_MISMATCHED_CLOSE. Glued to more text
// (`jane@uni.edu`) it is prose.
function looksLikeTypoClose(st: StrayState, i: number, type: Scope['type']): boolean {
  if (type !== 'node' || !st.scopes.some((s) => s.type === 'node')) return false;
  const loc = st.tokens[i].loc;
  const after = st.source.charAt(loc.offset + loc.length);
  return after === '' || /\s/.test(after);
}

// `!!` closes value blocks only: the innermost definition without its own
// `name#` closer, or a `@name(…):` value-block use. It never closes an
// ordinary node use — elsewhere it is two exclamation marks. A scope with
// its own closer stops the search.
export function onBangBang(st: StrayState, i: number): number {
  const line = st.tokens[i].loc.line;
  for (let k = st.scopes.length - 1; k >= 0; k -= 1) {
    const s = st.scopes[k];
    if (s.type === 'node') {
      if (s.valueBlock) return closeScope(st, i, k);
      // A node opened on this line can't be closed by `!!`, and its closer
      // may belong to a later use (`+#bib: @cite(…) !!`): look past it.
      if (s.closable && s.line !== line) break;
      continue;
    }
    if (s.closable) break;
    return closeScope(st, i, k);
  }
  return demote(st, i, i);
}

function closeScope(st: StrayState, i: number, k: number): number {
  st.scopes.length = k;
  return keep(st, i);
}

export function endSingleLineDefs(st: StrayState): void {
  st.scopes = st.scopes.filter((s) => !(s.type === 'def' && s.singleLine));
}
