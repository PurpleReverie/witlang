# Numbering, cross-references, and a glossary

Give a target an `id`; point at it with `@ref(id)`. Numbers are counted
at build time, so reordering never breaks a reference.

## Numbering

```wit
#wit_number_headings: h2 !!

(h2(id: intro) Introduction h2)

(h3 Scope h3)

(h2 Method h2)

See @ref(intro) and @ref(intro, number).
```

Renders headings `1 Introduction`, `1.1 Scope`, `2 Method` (the number in
a `span.wit-number`), and `See Section 1 and 1.`, both linked to `#intro`.

| Setting | Does |
|---|---|
| `#wit_number_headings: h2 !!` | number `h2` and below (`h1` for chapters); `none` turns it off |
| `#wit_number_figures: true !!` | number every captioned figure and table and every display equation, not only those with an `id` |
| `#wit_labels: { figure: Fig. } !!` | rename the words: `section`, `figure`, `table`, `equation`, `contents` |

`wit/paper` numbers from `h2`; `wit/thesis` and `wit/report` from `h1`
(`(chapter …)` headings); all three number every figure. `wit/apa` and
`wit/mla` number no headings. A document's own setting wins over the
template's.

A heading with a class (other than `wit-chapter`) or inside a template
piece (`(abstract …)`) is not numbered or listed.

## Figures, tables, equations

A figure or table is numbered when it has a `caption:` and an `id` (or
`#wit_number_figures` is on); a display equation when it has an `id`.

```wit
@figure(src: lamp.png, caption: The lamp room, id: lamp)

@table(caption: Practicum hours, id: hours, rows: [
  [Kind, Hours]
  [One to one, 62.75]
])

@@mathblock(id: energy) E = mc^2 mathblock@@

Compare @ref(lamp) with @ref(hours); by @ref(energy), mass is energy.
```

Renders captions `Figure 1. The lamp room`, `Table 1. Practicum hours`,
an equation tagged `(1)`, and `Compare Figure 1 with Table 1; by Equation
1, …`. A figure without `alt` takes its caption as alt text.

- Number a figure with the `caption:` parameter, not a `(figcaption …)` in
  its body — a body caption isn't counted, and `@ref` to it is
  `E_UNKNOWN_LABEL`.
- Write a numbered caption and `id` as text. A reference there
  (`caption: @cap`, `@p.caption` in a loop) shows unresolved.

## `@ref`

| Target | `@ref(id)` | `@ref(id, number)` |
|---|---|---|
| numbered heading | Section 2.1 | 2.1 |
| unnumbered heading | its words: Introduction | Introduction |
| figure / table / equation | Figure 3 / Table 1 / Equation 2 | 3 |

Always a link to `#id`; it may come before its target. An id nothing
carries is `E_UNKNOWN_LABEL`. Don't type "Section 3" in prose.

## Contents

```wit
#wit_number_headings: h2 !!

@contents(depth: 1)

(h2 Introduction h2)

(h3 Scope h3)

(h2 Method h2)
```

`@contents` is a `nav.wit-contents` with a `Contents` heading and a nested,
linked list of the headings, `depth` levels deep (default 2) from the
highest present. Headings without an id get one from their words. No page
numbers — Chrome's PDF can't compute them; the PDF's bookmarks give the
same jumps.

## Glossary

A collection plus a linking term; the list gives each entry an `id`.

```wit
#glossary: [
  { id: fresnel, term: Fresnel lens, def: A compact lens of concentric annular prisms. }
  { id: keeper, term: keeper, def: The lighthouse maintainer on duty. }
] !!

#term(literal target)
@a(href: #::target::, class: term) ::body:: a@
term#

The (term(target: keeper) keeper term) trimmed the wick of the
(term(target: fresnel) Fresnel term) lens.

(h2 Glossary h2)

@dl
(each @glossary as g)
@dt(id: @g.id) @g.term dt@
(dd @g.def dd)
(end)
dl@
```

The body is the surface text, which may differ from the term.

## See also

- [`04-citations.md`](./04-citations.md) — `@cite` and `@bibliography`.
- [`09-self-organising-documents.md`](./09-self-organising-documents.md) — lists and sidebars from data.
- [`10-document-assembly.md`](./10-document-assembly.md) — templates that set numbering.
