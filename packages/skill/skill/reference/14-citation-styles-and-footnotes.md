# Citation styles and footnotes

Sources and `@cite` are in [`04-citations.md`](./04-citations.md).

## Styles

One setting restyles every citation and the reference list:

```wit
#wit_citation_style: mla !!
#sources: [{ id: weil, author: Weil, Simone, year: 1952, title: Gravity and Grace, publisher: Routledge }] !!

Attention is generous @cite(weil, 117).

@bibliography
```

| Style | `@cite(weil, 117)` | Entry | List heading |
|---|---|---|---|
| `apa` (default) | (Weil, 1952, p. 117) | Weil, S. (1952). _Gravity and Grace_. Routledge. | References |
| `mla` | (Weil 117) | Weil, Simone. _Gravity and Grace_. Routledge, 1952. | Works Cited |
| `chicago` (author-date) | (Weil 1952, 117) | Weil, Simone. 1952. _Gravity and Grace_. Routledge. | References |

Write locators either way — `117` or `p. 117`; each style adds or drops
the `p.`. Titles are used as written: no case changes.

Templates set the style and the look together:

```wit fragment
reference wit/apa
```

`wit/apa` (APA 7 student paper) and `wit/mla` (MLA 9) set their style;
`wit/paper`, `wit/thesis` and `wit/report` use APA. A document's own
`#wit_citation_style` wins over the template's. `wit build paper.wit
--template mla -o paper.pdf` restyles without editing the file.

Known limits: MLA doesn't add short titles to tell one author's works
apart; APA doesn't add `2020a` / `2020b`. No note-and-bibliography
(footnote-citation) style — cite in text and footnote the commentary.

## Footnotes

```wit
Keepers logged every night.(fn Except during the 1931 earthquake. fn) The log survives.
```

Renders a superscript `1` linked to a numbered notes list, with a `↩`
back-link. `(fn` may touch the word before it — `night.(fn …)` — so the
marker sits flush. A note can hold emphasis, links and cites:
`(fn See also @cite(berger, 9). fn)`.

Chrome's PDF can't put notes at the foot of a page, so they are
endnotes. Numbers run through the whole document. The list goes:

1. where `@footnotes` stands, each one taking the notes since the last; or,
   without any `@footnotes`,
2. before each `(chapter …)` heading (a bundled-template piece), before
   `@bibliography`, and at the end.

```wit
(h2 Method h2)

Every log was read twice.(fn Once for weather, once for work. fn)

@footnotes

(h2 Results h2)
```

With `@footnotes`, put one after the last note too — a note after the
last `@footnotes` is not listed.

Markdown output keeps the same shape: a `<sup>` link and a numbered list.

## Notes that aren't footnotes

A boxed aside is an ordinary piece: `(note …)` in every bundled template,
or `@aside … aside@`.

## See also

- [`04-citations.md`](./04-citations.md) — sources, `@cite`, `@bibliography`.
- [`10-document-assembly.md`](./10-document-assembly.md) — templates.
- [`12-faceted-content.md`](./12-faceted-content.md) — one root file per edition.
