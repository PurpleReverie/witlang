// Builds a NodeUse from a `rawNode` token (`@@name ... name@@`). The literal
// body becomes a single verbatim Text child and `raw: true` flags it so
// resolve / expand treat the body as opaque (no interpolation, no re-parse)
// and renderers know to emit it as-is.

import type { NodeUse, Param, Text } from './ast.js';
import type { Loc } from './loc.js';
import type { TokenCursor } from './parser-cursor.js';
import type { RawNode } from './tokens.js';

export function parseRawNodeUse(cursor: TokenCursor): NodeUse {
  const tok = cursor.advance() as RawNode;
  const text: Text = { kind: 'text', value: tok.text, loc: tok.loc };
  const params = parseRawParams(tok.params, tok.loc);
  return {
    kind: 'nodeUse',
    name: tok.name,
    access: [],
    params,
    paramsSource: params.length > 0 ? 'parens' : 'none',
    body: tok.text.length > 0 ? [text] : [],
    inline: tok.inline,
    closeStyle: 'named',
    raw: true,
    frozen: tok.frozen,
    loc: tok.loc,
  };
}

// Parse glued `(key value)` group(s) on a raw node into params. Each group is
// one param; the first space splits name from value (a value-only group is
// positional). Enough for metadata like `(engine asciimath)`.
// Parse glued `(key: value, …)` group(s) on a raw node into params —
// metadata like `(engine: graphviz)`. A slot without `:` is positional;
// the 0.2 space form `(engine graphviz)` is still read until removal.
function parseRawParams(src: string | undefined, loc: Loc): Param[] {
  if (src === undefined || src === '') return [];
  const out: Param[] = [];
  const re = /\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    for (const slot of m[1]!.split(',')) {
      const p = rawSlotToParam(slot.trim(), loc);
      if (p !== null) out.push(p);
    }
  }
  return out;
}

function rawSlotToParam(slot: string, loc: Loc): Param | null {
  if (slot === '') return null;
  const colon = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(slot);
  if (colon) return { name: colon[1]!, value: colon[2]!.trim(), loc };
  const sp = slot.indexOf(' ');
  if (sp === -1) return { name: null, value: slot, loc };
  return { name: slot.slice(0, sp), value: slot.slice(sp + 1).trim(), loc };
}
