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

A folder stands for its `main.wit`; `wit/<name>` is a template — the project's
`.wit/templates/<name>` first, then `~/.wit/templates`, then the bundled ones.

- Definitions from every file of the graph are visible everywhere: a
  chapter may use `(note …)` from the template the root references, or a
  name a sibling defines. Definitions are hoisted — a use may come before
  the `reference` that brings it in.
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
  thesis.wit                   root: template, front matter, chapter order
  refs.bib                     sources from a reference manager (optional)
  chapters/01-introduction.wit
  chapters/02-labour.wit
```

A chapter adds the sources it cites with `+#sources` and wraps its prose
in a definition so the root can place it. `chapters/01-introduction.wit`:

```wit fragment
+#sources: { id: weil, author: Weil, Simone, year: 1952, title: Gravity and Grace, publisher: Routledge } !!

#chapter_one
Attention, as @cite(weil, narrative: true) argued, is the rarest form of
generosity.(fn The phrase recurs in her notebooks. fn)

(h2(id: method) Method h2)

The logs were read in order.
chapter_one#
```

`thesis.wit`:

```wit fragment
reference wit/thesis
reference ./refs.bib
reference ./chapters/01-introduction.wit
reference ./chapters/02-labour.wit

(title On Attention title)
(author Mara Finch author)

@contents

(chapter Introduction chapter)

@chapter_one

(chapter Labour chapter)

@chapter_two

@bibliography
```

The order of uses in the root is the order of chapters; `@chapter_one`
needs no close (its definition has no `::body::`). Chapters number `1`,
`2`, sections `1.1`; footnotes list before the next `(chapter …)`;
`@ref(method)` and `@cite(id)` work across files. A `.bib` and `+#sources`
mix; a `#sources: [ … ] !!` collection would hide them.

## Entry lists across files

`+#name: … !!` adds an entry instead of redefining. Entries from every file
collect into one list, in the order met; each file contributes once however
many references reach it. Render with `(each @name as e)`.

The same entry added from two files appears twice — register each item in
one place, or dedupe in a script
([`11-derived-content-recipes.md`](./11-derived-content-recipes.md)).
(`+#sources` is the exception: one id is one source.)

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
| `wit/paper` | academic article (A4); sections numbered from `h2` |
| `wit/apa` | APA 7 student paper; APA citations |
| `wit/mla` | MLA 9 paper; MLA citations, `Works Cited` |
| `wit/thesis` | title page, chapters on new pages and numbered, binding margin |
| `wit/report` | cover, summary page, "Page N of M"; chapters numbered |
| `wit/letter` | formal letter |
| `wit/article` | long read for the web |
| `wit/book` | printed book, 6 × 9 in, mirrored margins |
| `wit/manuscript` | standard fiction manuscript format |

Every template defines the same pieces, so a manuscript builds with any of
them: `title`, `subtitle`, `author`, `affiliation`, `date`, `abstract`,
`summary`, `keywords`, `dedication`, `epigraph`, `chapter`, `note`,
`warning`, `references`, `from`, `to`, `subject`, `closing`, `signature`
(all take a body), and closeless `@pagebreak`, `@scenebreak`.

Templates also set the academic settings — `#wit_number_headings`,
`#wit_number_figures`, `#wit_citation_style`
([`13`](./13-glossary-and-cross-references.md#numbering),
[`14`](./14-citation-styles-and-footnotes.md#styles)). Define one in the
document to override it.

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
- [`04-citations.md`](./04-citations.md) — sources, `@cite`, `@bibliography`, `.bib` files.
- [`13-glossary-and-cross-references.md`](./13-glossary-and-cross-references.md) — numbering, `@ref`, `@contents`.
- [`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md) — citation styles, footnotes.
- [`../examples/multi-file-thesis/`](../examples/multi-file-thesis/) — a runnable layout.
