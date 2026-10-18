# Derived content recipes — ready-made `<% %>` scripts

Each recipe builds as written. The `lh` surface is in
[`05-scripts-lh-bridge.md`](./05-scripts-lh-bridge.md). Two rules apply
to all of them:

- `lh.query` matches the AST **kind** (`'nodeUse'`); filter on `n.name`
  and `n.params`.
- Put the script **before** the nodes it changes.

Helpers used below:

```js
const param = (n, k) => n.params.find(p => p.name === k)?.value;
const text = (n) => n.kind === 'text' ? n.value
  : (n.children ?? n.body ?? []).map(text).join('');
```

## Word count and reading time

```wit
<%
const words = lh.prose().wordCount();
const minutes = Math.max(1, Math.ceil(words / 200));
lh.inject('reading', `(p ${words} words · about ${minutes} min p)`);
%>

@aside(id: reading)

For eleven days the lamp had burned untended.
```

## Sort records, then render

Sorting the data is simpler than sorting rendered nodes.

```wit
#findings: [
  { claim: Looking is never neutral, strength: moderate }
  { claim: Perception is neutral, strength: contested }
  { claim: Attention precedes perception, strength: strong }
] !!

<%
const order = { strong: 0, moderate: 1, contested: 2 };
const sorted = [...lh.data.findings].sort((a, b) => order[a.strength] - order[b.strength]);
const items = sorted.map(f => `(li ${f.claim} — (em ${f.strength} em) li)`).join('\n');
lh.inject('findings', `@ol\n${items}\nol@`);
%>

@section(id: findings)
```

## Group records

```wit
#tasks: [
  { title: Trim wick, status: done, owner: Aldous }
  { title: Replace lens, status: todo, owner: Mara }
  { title: Inspect bell, status: done, owner: Aldous }
] !!

<%
const groups = {};
for (const t of lh.data.tasks) (groups[t.owner] ??= []).push(t);
const out = Object.entries(groups).map(([owner, ts]) =>
  `(h3 ${owner} h3)\n@ul\n${ts.map(t => `(li ${t.title} [${t.status}] li)`).join('\n')}\nul@`);
lh.inject('by-owner', out.join('\n\n'));
%>

@section(id: by-owner)
```

## Not scripts any more

A table of contents, section and figure numbers, cross-references,
footnotes and citations are built in: `@contents`, `#wit_number_headings`,
`@ref(id)`, `(fn … fn)`, `@cite(id)`, `@bibliography` — see
[`13-glossary-and-cross-references.md`](./13-glossary-and-cross-references.md)
and [`04-citations.md`](./04-citations.md). Scripts run before them, so a
script sees `@ref` and `@cite` uses, not their numbers.

## See also

- [`05-scripts-lh-bridge.md`](./05-scripts-lh-bridge.md) — the `lh` surface.
- [`03-data-records-iteration.md`](./03-data-records-iteration.md) — declarative alternatives to most of these recipes.
- [`08-custom-nodes.md`](./08-custom-nodes.md) — opaque nodes scripts can find by their `type` parameter.
- [`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md) — citation styles and footnotes.
- [`12-faceted-content.md`](./12-faceted-content.md) — one source, several outputs.
