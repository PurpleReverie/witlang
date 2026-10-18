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

## Table of contents from headings

```wit
<%
const text = (n) => n.kind === 'text' ? n.value : (n.children ?? n.body ?? []).map(text).join('');
const param = (n, k) => n.params.find(p => p.name === k)?.value;
const heads = lh.query('nodeUse').filter(n => n.name === 'h2' && param(n, 'id'));
const items = heads.map(h => `(li (a(href: #${param(h, 'id')}) ${text(h).trim()} a) li)`);
lh.inject('toc', `@ul\n${items.join('\n')}\nul@`);
%>

@nav(id: toc)

@h2(id: site) The site h2@
@h2(id: lens) The lens h2@
```

A TOC can also be fully declarative: keep the sections in a collection
and loop over it twice — see
[`09-self-organising-documents.md`](./09-self-organising-documents.md).

## Numbered figure references

Each `@a(href: #fig_…)` with no body becomes "Fig. N", numbered in
document order.

```wit
<%
const param = (n, k) => n.params.find(p => p.name === k)?.value;
const uses = lh.query('nodeUse');
const figs = uses.filter(n => n.name === 'figure' && param(n, 'id'));
const num = Object.fromEntries(figs.map((f, i) => [param(f, 'id'), i + 1]));
for (const a of uses.filter(n => n.name === 'a' && (param(n, 'href') ?? '').startsWith('#fig'))) {
  const n = num[param(a, 'href').slice(1)];
  a.body = [{ kind: 'text', value: n ? `Fig. ${n}` : 'Fig. ?', loc: a.loc }];
}
%>

As @a(href: #fig_lens) shows, the lens is large.

@figure(id: fig_head)
@img(src: head.jpg, alt: Dunmore Head)
figure@

@figure(id: fig_lens)
@img(src: lens.jpg, alt: The lens)
figure@
```

Writing `a.body` directly works for any number of references; `lh.inject`
only reaches the first node with a given `id`.

## See also

- [`05-scripts-lh-bridge.md`](./05-scripts-lh-bridge.md) — the `lh` surface.
- [`03-data-records-iteration.md`](./03-data-records-iteration.md) — declarative alternatives to most of these recipes.
- [`08-custom-nodes.md`](./08-custom-nodes.md) — opaque nodes scripts can find by their `type` parameter.
- [`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md) — citation and footnote numbering.
- [`12-faceted-content.md`](./12-faceted-content.md) — one source, several outputs.
