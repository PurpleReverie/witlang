# Citations and the reference list

Sources are data; `@cite(id)` formats them; `@bibliography` lists them.
APA by default — styles in
[`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md).

```wit
#sources: [
  { id: weil, author: Weil, Simone, year: 1952, title: Gravity and Grace, publisher: Routledge },
  { id: murdoch, author: Murdoch, Iris, year: 1970, title: The Sovereignty of Good, publisher: Routledge },
] !!

Attention is generous @cite(weil, p. 117). As @cite(murdoch, narrative: true)
put it, the moral life goes on between choices.

@bibliography
```

Renders: `Attention is generous (Weil, 1952, p. 117). As Murdoch (1970) put
it, …`, then a `References` section with both entries, sorted.

## Sources

A source is a record with an `id`. Fields: `author`, `editor`, `year`,
`title`, `short`, `publisher`, `place`, `journal`, `booktitle`, `volume`,
`issue`, `pages`, `school`, `degree`, `institution`, `number`, `site`, `doi`,
`url`, `type`.

The kind of work comes from its fields, or `type:` (`book`, `article`,
`chapter`, `thesis`, `report`, `web`): `journal` → article, `booktitle` →
chapter (with `editor`, `pages`), `school` → thesis (`degree: PhD`),
`institution` → report (`number`), a `url` with no publisher → web page
(`site`); otherwise a book.

- Authors are `Last, First`, separated by `;`:
  `author: Berger, John; Blomberg, Sven`. A name without a comma (an
  organisation) stays whole: `author: Trinity House`.
- A record value runs to the next `key:`, so commas and colons in a title
  are kept: `title: Gravity and Grace: Notes`.
- A `journal` makes it an article:

```wit
#sources: [
  { id: smith, author: Smith, Ann, year: 2020, title: Lights at Sea, journal: Maritime History, volume: 12, issue: 2, pages: 44–61, doi: 10.1/abc },
] !!

See @cite(smith).

@bibliography
```

Renders: `Smith, A. (2020). Lights at Sea. <em>Maritime History</em>,
<em>12</em>(2), 44–61. https://doi.org/10.1/abc`.

### One entry per file — `+#sources`

Each chapter adds the sources it uses; the root cites any of them.

```wit
+#sources: { id: weil, author: Weil, Simone, year: 1952, title: Gravity and Grace, publisher: Routledge } !!
+#sources: { id: berger, author: Berger, John, year: 1972, title: Ways of Seeing, publisher: Penguin } !!

Looking is never neutral @cite(berger).
```

### A BibTeX file

```wit fragment
reference ./refs.bib

As @cite(weil1952, 3) shows.
```

Each `@book`, `@article`, … becomes a `+#sources` entry keyed by its
citation key. `address` maps to `place`, `number` to `issue`; `@string`
macros and `{…}` braces are handled; nothing in the file is read as Wit.

A `#sources: [ … ] !!` collection, `+#sources` entries and `.bib` files all
count together.

## `@cite`

| Write | APA renders |
|---|---|
| `@cite(weil)` | (Weil, 1952) |
| `@cite(weil, 117)` or `@cite(weil, p. 117)` | (Weil, 1952, p. 117) |
| `@cite(weil, pp. 3–5)` | (Weil, 1952, pp. 3–5) |
| `@cite(weil, ch. 3)` | (Weil, 1952, ch. 3) |
| `@cite(weil; murdoch)` | (Weil, 1952; Murdoch, 1970) |
| `@cite(weil, 117; murdoch, 3)` | (Weil, 1952, p. 117; Murdoch, 1970, p. 3) |
| `@cite(weil, narrative: true)` | Weil (1952) |
| `@cite(weil, 117, narrative: true)` | Weil (1952, p. 117) |

Two authors join with `&`; three or more give `et al.`. An unknown id is
`E_UNKNOWN_SOURCE`, as is any `@cite(id)` with no sources defined.

`@cite` with a body is still the `<cite>` element:
`Read @cite Gravity and Grace cite@ again.`

## `@bibliography`

A `References` section (`Works Cited` in MLA) of the works cited, sorted
by author, year and title. One author's works of one year get `1952a`,
`1952b` in APA and Chicago; in MLA, citations of an author with several
works add a short title — `short:`, else the title up to a colon. With nothing cited it lists every source — a
reading list. Notes waiting to be listed go before it (see
[14](./14-citation-styles-and-footnotes.md#footnotes)). Define
`#bibliography` yourself to replace it.

## A house style as a library

A journal's style needs no change to Wit. In a template or a project file,
define the entry and the in-text form; each takes the fields its header
names (any source field, plus `surnames`, `locator`, `narrative`), empty
when a source lacks one:

```wit
#wit_citation(surnames, year, locator)
::surnames:: ::year::(if ::locator::): ::locator::(end)
wit_citation#

#wit_reference(author, year, title, journal, publisher)
(strong ::author:: strong) — ::title:: (::year::).(if ::journal::) ::journal::.(end)(if ::publisher::) ::publisher::.(end)
wit_reference#

#wit_labels: { references: Literature } !!
```

`@cite(weil, 117; smith)` then reads `(Weil 1952: 117; Smith and Jones
2020)`; `@bibliography` uses `#wit_reference` for every entry.

## Naming ideas

Cite one passage from many places by naming it once:

```wit
#sources: [{ id: weil, author: Weil, Simone, year: 1952, title: Gravity and Grace }] !!

#weil_attention: @cite(weil, 117) !!

Attention is the rarest form of generosity @weil_attention. Later, the
point returns @weil_attention.
```

Change the page in one place; every mention follows.

## Pitfalls

- Each source takes its own locator: `@cite(weil, 117; murdoch, 3)`.
- Defining `#cite` yourself replaces the built-in everywhere. Don't — pick
  another name for a citation-like template.
- Hand-written reference lists drift from the cites. Use `@bibliography`.

## See also

- [`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md) — APA, MLA, Chicago; footnotes.
- [`10-document-assembly.md`](./10-document-assembly.md) — sources across a multi-file thesis.
- [`03-data-records-iteration.md`](./03-data-records-iteration.md) — records and collections.
