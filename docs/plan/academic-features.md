# Academic features — design (built 2026-10-19)

The "real paper" milestone: numbering, cross-references, footnotes, a table of
contents and citations, so `wit/paper` and `wit/thesis` are complete. **Built
on `feat/0.3`, in 0.3.0**, with the open questions below decided as
recommended (endnotes; no ToC page numbers; APA/MLA/Chicago free; `@cite` is
the citation command; documents override numbering). Code:
`packages/runtime/src/academic-*.ts`, `cite-styles.ts`, `bibtex.ts`; cases:
`tests/spec/academic/`. As built, settings are `#wit_number_headings`,
`#wit_number_figures`, `#wit_citation_style`, `#wit_labels`, and sources may
also come from `reference ./refs.bib`.

## What Chrome's PDF can do (checked, Chrome 155)

| Feature | Supported | Consequence |
| --- | --- | --- |
| `target-counter()` (page numbers of a link target) | no | a ToC has no page numbers; cross-refs can't say "p. 12" |
| `float: footnote` (true page footnotes) | no | footnotes become endnotes (per chapter or per document) |
| `--generate-pdf-document-outline` | yes | the PDF gets clickable bookmarks from the headings — turn it on |
| running headers with the chapter title (`string-set`) | no | headers stay static text or a page number |

A JS paginator (Paged.js) would add all four, but it's a dependency and a second
render pass. It's left as a later option.

## Shape: one document pass, lowered to existing nodes

There's a new runtime pass after expansion and scripts, and before rendering
(`packages/runtime/src/document-pass*.ts`). It:

1. numbers headings, figures, tables and display equations;
2. resolves `@ref(id)` to its number and a link;
3. collects footnotes into notes lists;
4. builds the table of contents;
5. formats citations and the reference list.

It **lowers** to the core nodes the renderers already draw (`a`, `sup`, `ol`,
`li`, `span` with `wit-` classes), so render-html barely changes. In Markdown a
footnote is a `<sup>` link and the notes a numbered list (native `[^1]` is a
possible later step). Templates style the classes.

## Syntax (proposed)

```wit
(h2(id: method) Method h2)

@figure(src: lamp.png, caption: The lamp room, id: lamp)

@@mathblock(id: energy) E = mc^2 mathblock@@

As (ref method ref) shows — and @ref(lamp), @ref(energy) — the beam turns.

Keepers logged every night.(fn Except during the 1931 earthquake. fn)

@contents(depth: 2)

As @cite(weil, p. 117) argued, attention is generous.

@bibliography
```

- **Labels** reuse `id`, which core nodes already take. Nothing new to learn.
- **`@ref(id)`** renders "Section 2.1", "Figure 3", "Table 1" or "Equation 2",
  linked to `#id`. An unknown id is `E_UNKNOWN_LABEL`. `@ref(id, number)` gives
  the bare number. The words come from template data (`#wit_labels`), so a
  template can say "Fig." or "Abb.".
- **Numbers.** Every heading level from the first numbered one gets a number in
  `data-number` (`2.1`). Templates show it with CSS (`::before { content:
  attr(data-number) }`), and Markdown writes it into the text. `wit/paper`
  numbers `h2` and below; `wit/thesis` and `wit/book` number chapters. Figures,
  tables and equations are numbered when they have a caption or an id.
- **`(fn … fn)`** is a footnote. HTML gets a superscript linked to a notes list.
  The list goes where `@footnotes` is, otherwise at the end of each chapter
  (thesis, book) or of the document. Markdown gets native footnotes.
- **`@contents(depth: n)`** is a linked, numbered list of headings. There are no
  page numbers (see above); the PDF outline makes up for that on screen.
- **Citations.** Sources are data:

  ```wit
  #sources: [
    { id: weil, author: Weil, Simone, year: 1952, title: Gravity and Grace, publisher: Routledge },
  ] !!
  ```

  They can also be loaded: `@load sources from refs.bib`, with BibTeX → records.
  `@cite(weil)` / `@cite(weil, p. 117)` format per the style. `@bibliography`
  lists the cited works, sorted and formatted. `wit/paper` defaults to APA;
  `#wit_citation_style: mla !!` switches style.

## Where the code goes

| Piece | Package | Notes |
| --- | --- | --- |
| core names `ref`, `fn`, `contents`, `footnotes`, `bibliography` | parser (`CORE_VOCAB_NAMES`, `CORE_PARAMS`) | `cite` is already a name; its meaning changes from `<cite>` to a citation when sources exist (open question 4) |
| numbering, refs, notes, contents | runtime `document-pass-*.ts` | after `runScripts`; pure tree rewrite |
| citation styles | runtime `cite-styles/*.ts` | APA 7, MLA 9, Chicago author-date to start; small hand-written formatters, no CSL engine |
| BibTeX import | cli `data-sources` | a `bibtex` source format next to csv/tsv |
| PDF outline | cli `cmd-build.ts` | add `--generate-pdf-document-outline` |
| template styling | `packages/runtime/templates/*` | numbers, notes, ToC, hanging-indent references |

## Order

1. PDF outline flag. Trivial, and useful today.
2. Numbering + `@ref`, then `@contents`.
3. Footnotes as endnotes.
4. Citations: records → APA → `@bibliography`, then MLA and Chicago, then BibTeX import.
5. `apa` / `mla` template variants, which become thin once 4 lands.

Each step gets its spec cases first, as usual.

## Open questions

1. **Footnotes.** Accept endnotes in PDF for now (chapter-end in thesis and
   book, document-end otherwise), with page footnotes later via an optional
   paginator? Recommended: yes.
2. **ToC page numbers.** Ship without them (links + PDF outline), or make an
   optional Paged.js path a goal for 0.4? Recommended: without them for now.
3. **Citation styles in the free language, or in Wit Writer?** Recommended:
   APA, MLA and Chicago free; a full CSL engine (thousands of journal styles)
   is the natural Wit Writer feature.
4. **`cite`.** Today `@cite` renders `<cite>`. Should it become the citation
   command (the natural name), with the old meaning kept for a use without a
   known source id? Or should the command be `@citation`? Recommended: `@cite`.
5. **Numbering control.** Template-decided by default. Should a document be
   able to turn it off or change it (`#wit_numbering: { sections: false } !!`)?
   Recommended: yes, via template data the document can override, using the
   override rule that already exists.
