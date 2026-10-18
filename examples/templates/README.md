# Template samples

One manuscript per bundled template. Build any of them:

```
wit build examples/templates/paper.wit -o paper.pdf
wit build examples/templates/paper.wit --template thesis -o paper-as-thesis.pdf
```

| File | Template |
| --- | --- |
| `document.wit` | `wit/document` — the default look |
| `paper.wit` | `wit/paper` — academic article, A4: numbered sections, citations, a footnote |
| `apa.wit` | `wit/apa` — the same paper as an APA 7 student paper |
| `mla.wit` | `wit/mla` — the same paper in MLA 9 |
| `thesis.wit` | `wit/thesis` — title page, contents, numbered chapters, notes per chapter |
| `report.wit` | `wit/report` — cover, summary page, callouts |
| `letter.wit` | `wit/letter` — formal letter |
| `article.wit` | `wit/article` — web long read |
| `book.wit` | `wit/book` — 6 × 9 in, drop caps |
| `manuscript.wit` | `wit/manuscript` — standard manuscript format |
