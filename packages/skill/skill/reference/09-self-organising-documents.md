# Self-organising documents — data drives content

Write the structure once as data; render every view — sections, inline
lists, sidebars — from it. Reorder a record and every view follows.

## Contents, numbers and references are built in

`@contents` lists the headings; `#wit_number_headings` numbers them;
`@ref(id)` points at a heading, figure, table or equation by number. No
data needed — see
[`13-glossary-and-cross-references.md`](./13-glossary-and-cross-references.md).

```wit
@contents

(h2(id: lamp) The Lamp h2)

(h2 The Voice h2)

As @ref(lamp) said.
```

## Pattern 1 — repeated sections from one collection

```wit
#stations: [
  { name: Dunmore Head, id: dunmore, lit: 1871 }
  { name: Carrick Point, id: carrick, lit: 1902 }
] !!

#station(name, id, lit)
@section(id: ::id::)
(h2 ::name:: h2)
First lit in ::lit::. ::body::
section@
station#

(each @stations as s)
@station(@s.name, @s.id, @s.lit)
The log survives.
station@
(end)
```

Add a record: a section appears, and `@contents` lists it. Inside a loop
read fields with `@s.name`; `::name::` exists only inside a definition.

## Pattern 2 — inline lists with separators

```wit
#chapters: [ { title: The Lamp }, { title: The Voice }, { title: The Relief } ] !!

In this book: (each @chapters as ch)@ch.title(if @ch.last).(else), (end)(end)
```

Renders: `In this book: The Lamp, The Voice, The Relief.`

## Pattern 3 — "see also" sidebars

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

## Pattern 4 — derived content

Counts and sorting: store the value in the data, or compute it with a `<% %>` script — see
[`11-derived-content-recipes.md`](./11-derived-content-recipes.md).

```wit
#chapters: [ { title: The Lamp, pages: 14 }, { title: The Voice, pages: 22 } ] !!

@section
The book runs to <% lh.data.chapters.reduce((n, c) => n + c.pages, 0) %> pages.
section@
```

## Pitfalls

- Hand-writing a section or figure number in prose — it drifts. Use
  `@ref(id)`.
- `@ch.index` counts from 0; for 1-based numbers use `@ol` or a field.

## See also

- [`03-data-records-iteration.md`](./03-data-records-iteration.md) — records, collections, loops.
- [`10-document-assembly.md`](./10-document-assembly.md) — multi-file assembly via `reference` and `+#`.
- [`11-derived-content-recipes.md`](./11-derived-content-recipes.md) — `<% %>` recipes.
- [`13-glossary-and-cross-references.md`](./13-glossary-and-cross-references.md) — numbering, `@ref`, `@contents`, glossary.
