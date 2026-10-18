# Glossary, terms, and cross-references

Define each target once — a term, figure, equation, section — and refer
to it by `id`. Numbering and links come from data or a renderer pass.
Builds on [`08-custom-nodes.md`](./08-custom-nodes.md) and
[`09-self-organising-documents.md`](./09-self-organising-documents.md).

## One shape for every reference

Wrap the opaque node in a definition so prose stays readable and the
AST still carries a `type` for the renderer:

```wit
#ref(kind, target): @node(type: ::kind::, target: ::target::) !!
#term(target): @node(type: term, target: ::target::) ::body:: node@ !!

As @ref(figref, fresnel) shows, the (term(target: keeper) keeper term)
trimmed the wick.
```

Vary `type` for the kind (`figref`, `eqref`, `sectionref`, `term`), keep
`target` as the handle. One definition per kind, not one ad-hoc name per
reference.

## Glossary

```wit
#glossary: [
  { id: fresnel, term: Fresnel lens, def: A compact lens of concentric annular prisms, invented by Augustin-Jean Fresnel in 1819. }
  { id: keeper, term: keeper, def: The lighthouse maintainer on duty. }
  { id: second_order, term: second-order, def: A lens class by focal length, typical of harbour lights. }
] !!

#term(target): @node(type: term, target: ::target::) ::body:: node@ !!

The (term(target: keeper) keeper term) trimmed the wick of the
(term(target: fresnel) Fresnel term) lens.

(h2 Glossary h2)

@dl
(each @glossary as g)
(dt @g.term dt)
(dd @g.def dd)
(end)
dl@
```

The body is the surface text, which may differ from the defined term. A
renderer looks `target` up in `glossary` and emits a tooltip
(`<abbr title=…>`), a link, or a marginal note:

```ts
function renderTerm(node: NodeUse, glossary: Entry[]): string {
  const target = node.params.find((p) => p.name === 'target')?.value;
  const entry = glossary.find((g) => g.id === target);
  if (!entry) return renderChildren(node);
  return `<abbr class="term" title="${escape(entry.def)}">${renderChildren(node)}</abbr>`;
}
```

## Figures with numbering

Figures come from data; prose points at them by id.

```wit
#figures: [
  { id: dunmore, src: plates/dunmore.jpg, caption: Dunmore Head from the cove }
  { id: fresnel, src: plates/fresnel.jpg, caption: Second-order Fresnel lens }
] !!

#ref(kind, target): @node(type: ::kind::, target: ::target::) !!

(each @figures as f)
@figure(id: @f.id)
@img(src: @f.src, alt: @f.caption)
(figcaption @f.caption figcaption)
figure@
(end)

As @ref(figref, fresnel) shows, the lens collimates light.
```

Loop positions count from 0, so numbering belongs to the renderer: a pass
numbers figures in document order and rewrites each `figref`:

```ts
const numbers = new Map<string, number>();
figuresInOrder(expanded).forEach((f, i) => numbers.set(f.id, i + 1));
const label = (target: string) => `Fig.&nbsp;${numbers.get(target) ?? '?'}`;
```

Reorder `#figures` and every reference renumbers.

## Equations

Same shape. `@@mathblock` holds AsciiMath:

```wit
#ref(kind, target): @node(type: ::kind::, target: ::target::) !!

@div(id: eq_labour)
@@mathblock L = alpha * A mathblock@@
div@

By equation @ref(eqref, eq_labour), labour is proportional to attention.
```

## Sections

```wit
#sections: [
  { id: intro, title: Introduction }
  { id: findings, title: Findings }
] !!

#ref(kind, target): @node(type: ::kind::, target: ::target::) !!

(each @sections as s)
@section(id: @s.id)
(h2 @s.title h2)
section@
(end)

I return to this in @ref(sectionref, findings).
```

The renderer rewrites `sectionref` to `§2 (Findings)` or a link to
`#findings`.

## The common contract

Every target: defined once in a collection, a unique `id`, a human
label, referenced as `@ref(kind, id)`, numbered at render time. The
renderer walks the expanded tree in order, keeps a counter per kind,
looks `target` up in the data, and emits the right surface per format
(link in HTML, footnote in print, plain text elsewhere). No parser
support is needed.

## Backrefs

A bibliography entry can list every section citing it — see
[`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md#bibliography-backrefs).

## See also

- [`08-custom-nodes.md`](./08-custom-nodes.md) — the `@node(type: x)` extension point.
- [`09-self-organising-documents.md`](./09-self-organising-documents.md) — data-driven TOCs and sidebars.
- [`11-derived-content-recipes.md`](./11-derived-content-recipes.md) — cross-ref scripts.
- [`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md) — footnotes, ibid, backrefs.
