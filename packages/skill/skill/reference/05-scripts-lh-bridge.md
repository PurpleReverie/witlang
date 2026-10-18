# Script bridge — `<% %>` and the `lh` API

`<% … %>` runs plain JavaScript against the expanded document through a
bridge object, `lh`. Most documents need none: conditionals, loops and
definitions cover what scripts are usually reached for.

## When scripts run

Inside `expand()`, after definitions, `(if …)` and `(each …)` are expanded,
in document order. Later scripts see earlier scripts' changes. Renderers
never see script nodes.

## Two forms

**Inline** — `<% expr %>` inside a line of prose. Its value is inserted.

```wit
#paper: { words: 4200 } !!

The paper has <% lh.data.paper.words %> words.
```

**Block** — `<% … %>` standing as its own paragraph. Runs for side
effects and inserts nothing. Top-level `function NAME() {}` declarations
are kept, so `@scriptCall(NAME, …)` can call them later.

```wit
<%
function shout(s) { return s.toUpperCase(); }
%>

The bell says @scriptCall(shout, ring).
```

`@scriptCall` arguments are raw source tokens, not JS values:
`@scriptCall(f, "x")` passes `"x"` with its quotes.

A one-line `<% … %>` followed directly by a prose line joins that
paragraph and becomes inline — a function declared there is not kept.
Leave a blank line after it.

## The `lh` surface

| Call | Does |
|---|---|
| `lh.data.<name>` | Read-only view of `#name:` data. Strings, numbers, booleans and `null` come back as JS values; records as objects with loose keys (`lh.data.paper.word_target` reaches `word target`); collections as arrays. Unknown name → `undefined`. |
| `lh.query(kind)` | Every node whose **AST kind** is `kind` (`'nodeUse'`, `'paragraph'`, `'text'` …), as raw nodes. Not by node name: filter `n.name` yourself. |
| `lh.node(id)` | The first `nodeUse` with an `id` parameter equal to `id`. |
| `lh.inject(id, source)` | Parse and expand Wit `source`; it becomes the body of the node whose `id` parameter matches. |
| `lh.sort(kind, cmp)` | Reorder every node of `kind` within its parent. `cmp` gets raw nodes. |
| `lh.set(name, value)` | Write an overlay: later scripts read it as `lh.data.<name>` (top-level names only; a dotted path is stored as one key). The document's own `@name` references are not affected. |
| `lh.prose()` | `{ text, wordCount() }` over the document's prose (raw bodies such as `@@style` excluded). |

A raw `nodeUse` has `name`, `params` (an array of `{ name, value }`),
`body` (`null` when closeless) and `inline`. Read a parameter with:

```js
const param = (n, k) => n.params.find(p => p.name === k)?.value;
```

## Query, then inject

```wit
#findings: [
  { claim: Attention precedes perception, supported: true }
  { claim: Looking is never neutral, supported: true }
  { claim: Perception is neutral, supported: false }
] !!

<%
const all = lh.data.findings;
const ok = all.filter(f => f.supported === true).length;
const words = lh.prose().wordCount();
lh.inject('stats', `(p ${ok} of ${all.length} findings supported; ${words} words. p)`);
%>

@div(id: stats)

The survey ran for three weeks.
```

The target is any node with an `id` parameter — here a closeless
`@div(id: stats)`. Core containers (`div`, `section`, `aside`, `nav` …)
all accept `id`.

Put a script that injects or sorts **before** the nodes it changes;
changes to nodes earlier in the same container are lost.

## Sort

```wit
<%
const weight = (n) => Number(n.params.find(p => p.name === 'weight')?.value ?? 0);
lh.sort('nodeUse', (a, b) => weight(a) - weight(b));
%>

@node(weight: 2) The second finding. node@
@node(weight: 1) The first finding. node@
```

`lh.sort` reorders *every* `nodeUse` sibling group, so give the
comparator a neutral value for nodes it doesn't care about. Sorting the
data and injecting the result is usually simpler — see
[`11-derived-content-recipes.md`](./11-derived-content-recipes.md).

## Errors and trust

A throwing script, or `@scriptCall` of an unknown function, raises
`E_SCRIPT_ERROR` at the block or call. Scripts run via `new Function`
with no sandbox: they can reach anything the host process can. Never
build untrusted documents with scripts enabled.

## Prefer the declarative form

| Need | Use instead of a script |
|---|---|
| Show or hide content | `(if @x is y)` … `(else)` … `(end)` |
| Repeat per item | `(each @list as item)` … `(end)` |
| Reusable markup | a definition with a header and `::name::` |
| Collect entries across files | `+#name: … !!` |

See [`03-data-records-iteration.md`](./03-data-records-iteration.md) and
[`02-defs-and-captures.md`](./02-defs-and-captures.md).

## See also

- [`11-derived-content-recipes.md`](./11-derived-content-recipes.md) — ready-made scripts.
- [`03-data-records-iteration.md`](./03-data-records-iteration.md) — the declarative alternatives.
- [`06-custom-renderers.md`](./06-custom-renderers.md) — the raw node shapes scripts walk.
