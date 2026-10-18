# Document assembly — one document, many files

Split a thesis, book or manual into files with `reference`. Entry lists
(`+#name`) collect across them. Bundled templates (`reference wit/paper`)
supply the title block, chapters and the page look.

## `reference`

A line holding `reference` and a path pulls in another file's
**definitions and data — not its prose**. The path starts with `./`,
`../`, `/` or `~/`, or ends in `.wit`, and is relative to the file that
holds the line. Otherwise the line is prose.

```wit fragment
reference ./shared/sources.wit
reference ../glossary.wit
reference ./templates/acme
reference wit/paper
```

A folder stands for its `main.wit`; `wit/<name>` is a bundled template.

- A file sees its own definitions and those of the files it references,
  transitively. A referenced file does **not** see the root's or a
  sibling's definitions (`E_UNRESOLVED_REFERENCE`) — each file references
  what it uses (a chapter using `(note …)` references the template
  itself). Definitions are hoisted — a use may come before the
  `reference` that brings it in.
- A shared file referenced twice loads once.
- A file's own definition overrides a referenced one of the same name,
  everywhere it is used. Two *referenced* files defining one name raise
  `E_DUPLICATE_DEFINITION`.
- A referenced file's top-level `@@style` blocks apply, before the
  document's own.
- Errors: `E_MISSING_REFERENCE_FILE`, `E_CIRCULAR_REFERENCE`; an error in a
  referenced file is reported against that file.
- `reference` inside `(if …)` is not loaded — choose a root file per
  edition instead (see [`12-faceted-content.md`](./12-faceted-content.md)).

## Thesis layout

```text
thesis/
  thesis.wit              root: references chapters, places them
  shared/sources.wit      citation definitions
  chapters/01-introduction.wit
  chapters/02-labour.wit
```

`shared/sources.wit`:

```wit
#cite(author, title, year)
::author:: (::year::). _::title::_.
cite#

#weil: @cite(Weil, Gravity and Grace, 1952) !!
#berger: @cite(Berger, Ways of Seeing, 1972) !!
```

`chapters/01-introduction.wit` — a chapter wraps its prose in a definition
so the root can place it:

```wit fragment
reference ../shared/sources.wit

+#bibliography: @weil !!
+#bibliography: @berger !!

#chapter_one
(h2 Introduction h2)
Attention, as @weil argued, is the rarest form of generosity.
chapter_one#
```

`thesis.wit`:

```wit fragment
reference ./chapters/01-introduction.wit
reference ./chapters/02-labour.wit

(h1 On Attention h1)

@chapter_one

@chapter_two

(h2 References h2)
@ol
(each @bibliography as entry)
(li @entry li)
(end)
ol@
```

The order of uses in the root is the order of chapters. `@chapter_one`
needs no close: its definition has no `::body::`.

## Entry lists across files

`+#name: … !!` adds an entry instead of redefining. Entries from every file
collect into one list, in the order met; each file contributes once however
many references reach it. Render with `(each @name as e)`.

The same entry added from two files appears twice — register each source in
one place (e.g. next to its definition in `sources.wit`), or dedupe in a
script ([`11-derived-content-recipes.md`](./11-derived-content-recipes.md)).

Entries can be records:

```wit
+#figures: { id: dunmore, src: plates/dunmore.jpg, caption: Dunmore Head } !!
+#figures: { id: fresnel, src: plates/fresnel.jpg, caption: The Fresnel lens } !!

(h2 List of figures h2)
@ol
(each @figures as f)
(li @f.caption li)
(end)
ol@
```

## Templates

A bundled template gives a manuscript its pieces and its page look.

```wit
reference wit/paper

(title Attention as a Moral Practice title)
(author T. Greig author)
(date October 2026 date)

(abstract
This paper argues that attention is a moral act.

It is also labour.
abstract)

(h2 Introduction h2)
```

| Template | For |
|---|---|
| `wit/document` | default word-processor look (Letter) |
| `wit/paper` | academic article (A4) |
| `wit/thesis` | title page, chapters on new pages, binding margin |
| `wit/report` | cover, summary page, "Page N of M" |
| `wit/letter` | formal letter |
| `wit/article` | long read for the web |
| `wit/book` | printed book, 6 × 9 in, mirrored margins |
| `wit/manuscript` | standard fiction manuscript format |

Every template defines the same pieces, so a manuscript builds with any of
them: `title`, `subtitle`, `author`, `affiliation`, `date`, `abstract`,
`summary`, `keywords`, `dedication`, `epigraph`, `chapter`, `note`,
`warning`, `references`, `from`, `to`, `subject`, `closing`, `signature`
(all take a body), and closeless `@pagebreak`, `@scenebreak`.

```sh
wit build essay.wit -o essay.pdf
wit build essay.wit --template thesis -o essay.pdf   # replaces or adds the reference wit/… line
wit build essay.wit --paper letter -o essay.pdf      # beats the template's page size
```

Replace a piece by defining it — the file's own definition wins:

```wit
reference wit/paper

#title
@h1(class: wit-title) ::body:: — draft h1@
title#

(title Attention title)
```

Restyle a piece through its `wit-` class in a top-level `@@style` block
(`.wit-doc .wit-title { … }`). A custom template is a folder whose
`main.wit` holds definitions plus `@@style`; start it with
`reference wit/document` to inherit every piece, and reference the folder
from manuscripts (`reference ./templates/acme`).

## When not to split

A document that fits comfortably in one file stays in one file.

## See also

- [`02-defs-and-captures.md`](./02-defs-and-captures.md) — definition shapes and `+#` entries.
- [`04-citations.md`](./04-citations.md) — the citation pattern this layout uses.
- [`09-self-organising-documents.md`](./09-self-organising-documents.md) — lists, TOCs and figure indices from data.
- [`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md) — switching citation styles in a multi-file thesis.
- [`../examples/multi-file-thesis/`](../examples/multi-file-thesis/) — a runnable layout.
