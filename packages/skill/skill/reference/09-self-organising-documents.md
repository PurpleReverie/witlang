# Self-organising documents — data drives content

Write the structure once as data; render every view — contents, body,
sidebars, cross-references — from it. Reorder a record and every view
follows.

## Pattern 1 — contents and body from one collection

```wit
#chapters: [
  { number: I, title: The Lamp, id: lamp }
  { number: II, title: The Voice, id: voice }
] !!

#toc_row(number, title)
(li ::number:: — ::title:: li)
toc_row#

#chapter(number, title, id)
@section(id: ::id::)
(h2 ::number:: — ::title:: h2)
::body::
section@
chapter#

(h2 Contents h2)

@ul
(each @chapters as ch)
@toc_row(@ch.number, @ch.title)
(end)
ul@

(each @chapters as ch)
@chapter(@ch.number, @ch.title, @ch.id)
Body for chapter @ch.number.
chapter@
(end)
```

Add a record: a contents row and a section appear. Inside a loop read
fields with `@ch.title`; `::title::` exists only inside a definition.

For real chapter bodies, give each chapter its own file and definition
(see [`10-document-assembly.md`](./10-document-assembly.md)), or let
each chapter register its contents row with `+#toc: … !!`.

## Pattern 2 — inline lists with separators

```wit
#chapters: [ { title: The Lamp }, { title: The Voice }, { title: The Relief } ] !!

In this book: (each @chapters as ch)@ch.title(if @ch.last).(else), (end)(end)
```

Renders: `In this book: The Lamp, The Voice, The Relief.`

## Pattern 3 — figures and glossary

A `#figures` or `#glossary` collection plus `@node(type: figref, …)` /
`term` references; a renderer numbers and links them. Full pattern in
[`13-glossary-and-cross-references.md`](./13-glossary-and-cross-references.md).

## Pattern 4 — "see also" sidebars

Each section lists related ids; the sidebar renders from that field.

```wit
#sections: [
  { id: attention, title: On Attention, related: [ generosity, perception ] }
  { id: generosity, title: On Generosity, related: [ attention ] }
  { id: perception, title: On Perception, related: [ attention ] }
] !!

(each @sections as s)
@section(id: @s.id)
(h2 @s.title h2)

@aside
See also: (each @s.related as r)@r(if @r.last)(else), (end)(end)
aside@
section@
(end)
```

Edit one record's `related` and its sidebar changes.

## Pattern 5 — derived content

Counts, sorting, "Fig. 3", backrefs: store the number in the data, or
compute it with a `<% %>` script — see
[`11-derived-content-recipes.md`](./11-derived-content-recipes.md).

```wit
#chapters: [ { title: The Lamp, pages: 14 }, { title: The Voice, pages: 22 } ] !!

@section
The book runs to <% lh.data.chapters.reduce((n, c) => n + c.pages, 0) %> pages.
section@
```

## Pitfalls

- Hand-writing a chapter or figure number in prose — it drifts. Read it
  from data.
- `@ch.index` counts from 0; for 1-based numbers use `@ol` or a field.

## See also

- [`03-data-records-iteration.md`](./03-data-records-iteration.md) — records, collections, loops.
- [`10-document-assembly.md`](./10-document-assembly.md) — multi-file assembly via `reference` and `+#`.
- [`11-derived-content-recipes.md`](./11-derived-content-recipes.md) — `<% %>` recipes.
- [`13-glossary-and-cross-references.md`](./13-glossary-and-cross-references.md) — terms, figrefs, section refs.
