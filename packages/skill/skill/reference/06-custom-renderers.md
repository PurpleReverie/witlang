# Custom renderers — extending Wit to new targets

A renderer is a recursive walk over an `ExpandedDocument`. The two
shipped ones, `@witlang/render-html` and `@witlang/render-markdown`, are
the reference implementations to mirror.

## The pipeline

```text
source → scanNames → parse → loadExternalData → resolve → expand → your render
         └──── @witlang/parser / @witlang/runtime ─────────────┘
```

```ts
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parse } from '@witlang/parser';
import { scanNames, resolve, expand, type ExpandedDocument } from '@witlang/runtime';

const rootPath = path.resolve('doc.wit');
const source = fs.readFileSync(rootPath, 'utf8');

// Names defined anywhere in the reference graph: which uses are closeless,
// and which `(name … name)` forms open.
const { closeless, defined: names } = scanNames(rootPath, source);
const doc = parse(source, rootPath, { closeless, names });
const expanded: ExpandedDocument = expand(resolve(doc, { rootPath, closeless, names }));

const out = render(expanded);
```

`scanNames` and `resolve` read referenced files with a default
`fs`-based reader; pass `fileReader: (absPath) => string` to `resolve`
(and as the third argument of `scanNames`) for a virtual filesystem.
For `@load` data, run `loadExternalData(doc, source)` before `resolve`
and pass `prepare: (d) => loadExternalData(d, source)`.

## Runtime exports

```ts
import {
  resolve, expand, scanNames, scanCloseless, loadExternalData, toDataValue,
  RuntimeError, ResolverError, ExpanderError, RuntimeErrorCode,
  CORE_VOCAB_NAMES, RESERVED_OPAQUE, isCoreVocabName, isReservedNodeName,
  templateNames, templatesDir,
} from '@witlang/runtime';
import type {
  ResolvedDocument, ExpandedDocument, ResolveOptions, FileReader,
  DataLoader, DataLoadRequest, DataSource, RuntimeErrorCodeName,
} from '@witlang/runtime';
```

- `CORE_VOCAB_NAMES` — the 52 core names (`h1`…`h6`, `em`, `ul`, `a`,
  `table`, …). `isCoreVocabName(n)` tests them; `isReservedNodeName(n)`
  also accepts `node`.
- `RESERVED_OPAQUE` — the string `'node'`, the opaque container
  ([`08-custom-nodes.md`](./08-custom-nodes.md)).

## What the expanded tree contains

After `expand`, definitions are inlined, statements evaluated, loops
unrolled, parameters substituted and scripts run. You handle:

| Kind | Handle |
|---|---|
| `paragraph` | `children: Inline[]` |
| `text` | `value` |
| `italic`, `bold` | `children: Inline[]` |
| `nodeUse` | core names and `node`; see below |
| `record`, `collection` | a definition whose value is data, used as content |
| `comment` | usually drop |

Gone after expansion — treat a survivor as an error: `nodeDef`,
`dataDef`, `reference`, `interpolation`, `bodySlot`, `ifStatement`,
`eachStatement`, `scriptBlock`, `scriptCall`.

A use of your own definition never reaches the renderer: `@sig` arrives
as its body's paragraphs and text.

## `NodeUse`

```ts
interface NodeUse {
  kind: 'nodeUse';
  name: string;                    // 'h2', 'a', 'node', …
  access?: string[];               // @x.a.b → ['a', 'b']; on a survivor, an unresolved data path
  params: Param[];
  paramsSource: 'parens' | 'none';
  body: (Block | Inline)[] | null; // null when closeless (@hr, @img(src: a.png))
  inline: boolean;                 // inside a paragraph vs. a block of its own
  closeStyle: 'named' | 'parens' | 'bare';  // 'named' when closed, 'bare' when closeless
  raw?: boolean;                   // @@name … name@@ — body is one verbatim text node
  frozen?: boolean;                // @@@name … name@@@ — nothing expanded inside
  loc: Loc;
}
```

- Guard `use.body ?? []`.
- `raw` / `frozen`: emit the text unescaped only for trusted raw-text
  elements (`@@style`, `@@script`); escape everything else.
- A surviving `access` is an unresolved `@x.field`; show it (the HTML
  renderer emits a `wit-unresolved` span) rather than dropping it.

### `Param`

```ts
interface Param {
  name: string | null;      // null for a positional value
  value: string;            // the raw text
  typedValue?: DataValue;   // set when the value is data: [ … ], { … }, a number, boolean, null
  loc: Loc;
}

const param = (u: NodeUse, k: string) => u.params.find(p => p.name === k)?.value;
```

Read `typedValue` for structured parameters
(`@table(rows: @sites)`, `@node(type: chart, rows: [ … ])`) instead of
re-parsing `value`.

## Other shapes

```ts
interface Loc { file: string; line: number; col: number; offset: number; length: number }

type DataValue = StringValue | NumberValue | BooleanValue | NullValue | Record | Collection;
interface NumberValue { kind: 'numberValue'; value: number; raw?: string }  // raw: as written ("0.050")
interface Record     { kind: 'record'; fields: { key: string; value: DataValue }[] }
interface Collection { kind: 'collection'; items: DataValue[] }

// Pre-expansion only:
interface NodeDef {
  kind: 'nodeDef'; name: string;
  header?: { name: string; literal: boolean }[];   // #cite(author, literal url)
  captures: string[];                              // parameter names the body uses
  shape: 'block' | 'single-line' | 'value-block';
  body: (Block | Inline | Record | Collection)[];
  additive: boolean;                               // +#name
}
interface BodySlot { kind: 'bodySlot' }            // ::body::
interface Interpolation { kind: 'interpolation'; name: string }   // ::name::
```

Every type is exported from `@witlang/parser` (source:
`packages/parser/src/ast.ts`).

## A concrete parse

```wit
#author: { name: Mara Finch, role: lead } !!

#tag(label)
@mark ::label:: ::body:: mark@
tag#

The keeper trimmed the wick _slowly_, then noted @tag(label: log) good lamp tag@.

(if @author.role is lead)
@h2 Lead author h2@
(end)
```

`wit parse` (locs elided):

```json
{ "kind": "document", "children": [
  { "kind": "dataDef", "name": "author", "value": { "kind": "record", "fields": [
    { "key": "name", "value": { "kind": "stringValue", "value": "Mara Finch" } },
    { "key": "role", "value": { "kind": "stringValue", "value": "lead" } } ] } },
  { "kind": "nodeDef", "name": "tag", "header": [{ "name": "label", "literal": false }],
    "captures": ["label"], "shape": "block", "additive": false, "body": [
    { "kind": "nodeUse", "name": "mark", "params": [], "paramsSource": "none",
      "inline": false, "closeStyle": "named", "body": [{ "kind": "paragraph", "children": [
        { "kind": "text", "value": " " }, { "kind": "interpolation", "name": "label" },
        { "kind": "text", "value": " " }, { "kind": "bodySlot" }, { "kind": "text", "value": " " } ] }] }] },
  { "kind": "paragraph", "children": [
    { "kind": "text", "value": "The keeper trimmed the wick " },
    { "kind": "italic", "children": [{ "kind": "text", "value": "slowly" }] },
    { "kind": "text", "value": ", then noted " },
    { "kind": "nodeUse", "name": "tag", "params": [{ "name": "label", "value": "log" }],
      "paramsSource": "parens", "argsRaw": "label: log", "inline": true, "closeStyle": "named",
      "body": [{ "kind": "text", "value": " good lamp " }] },
    { "kind": "text", "value": "." } ] },
  { "kind": "ifStatement", "cond": { "kind": "comparisonCondition",
      "left": { "segments": ["author", "role"] }, "op": "is",
      "right": { "kind": "stringValue", "value": "lead" } },
    "then": [{ "kind": "nodeUse", "name": "h2", "params": [], "paramsSource": "none",
      "inline": false, "closeStyle": "named",
      "body": [{ "kind": "paragraph", "children": [{ "kind": "text", "value": " Lead author " }] }] }] } ] }
```

After `expand`: the `dataDef` and `nodeDef` are gone, `@tag` is a
`mark` node with body `log good lamp`, and the `ifStatement` is
replaced by its `h2`. HTML:
`<p>The keeper trimmed the wick <em>slowly</em>, then noted <mark>log good lamp</mark>.</p><h2>Lead author</h2>`.

## A minimal walker

```ts
import { RESERVED_OPAQUE, isCoreVocabName, type ExpandedDocument } from '@witlang/runtime';

function render(doc: ExpandedDocument): string {
  return doc.children.map(walk).join('');
}

function walk(node: any): string {
  switch (node.kind) {
    case 'paragraph': return node.children.map(walk).join('') + '\n\n';
    case 'text':      return node.value;
    case 'italic':    return '*' + node.children.map(walk).join('') + '*';
    case 'bold':      return '**' + node.children.map(walk).join('') + '**';
    case 'nodeUse':   return renderUse(node);
    case 'comment':   return '';
    default:          throw new Error(`unexpected ${node.kind} after expand`);
  }
}

function renderUse(use: any): string {
  const body = (use.body ?? []).map(walk).join('');
  if (use.name === RESERVED_OPAQUE) return renderOpaque(use, body);  // dispatch on type
  if (isCoreVocabName(use.name)) return renderCore(use, body);      // your element table
  return body;                                                      // e.g. an unresolved @x.y
}
```

## Errors

`resolve` throws `ResolverError` (missing file, cycle, duplicate
definition); `expand` throws `ExpanderError` (unknown parameter, not
iterable, script error). Both extend `RuntimeError`, with `code`
(a `RuntimeErrorCode`), `message` and `loc`. Parse errors are
`WitError` from `@witlang/parser`, same fields.

## See also

- [`08-custom-nodes.md`](./08-custom-nodes.md) — opaque-node types and wrapper definitions.
- [`05-scripts-lh-bridge.md`](./05-scripts-lh-bridge.md) — scripts run inside `expand`, on the same tree.
- [`07-gotchas.md`](./07-gotchas.md) — parser edge cases that shape the tree.
