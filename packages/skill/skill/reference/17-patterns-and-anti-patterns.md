# Patterns and anti-patterns — a review checklist

## Uses

| Do | Avoid |
|---|---|
| `(em x em)`, `(h2 Title h2)`, `(a(href: …) label a)` for one-line uses | `@em x em@` everywhere — harder to scan |
| `@section` … `section@` or `(section` … `section)` for containers | One-line paren form for a many-line body |
| Params glued: `@img(src: a.png)` | A space before `(` — it becomes prose |
| Positional values for short headed calls: `@lit(Dunmore, 1871)` | Positional values holding commas — pass by name |
| `@name(…):` … `!!` for a long body | A close tag forty lines below its open |

[`01-invocation-forms.md`](./01-invocation-forms.md)

## Definitions

| Do | Avoid |
|---|---|
| `#name: … !!` for named content, referenced as `@name` | Repeating the same text in prose |
| `#name(a, b)` headers on templates | Relying on inferred parameters for public definitions |
| `::body::` in every template meant to wrap content | Closing a use of a definition with no `::body::` |
| `literal` on URL, path and command parameters | Letting `_` in a URL turn into italics |
| `+#name: … !!` for lists built across files | Hand-merged lists |
| Wrap `@node(type: x)` in a named definition | Repeating `type:` at every call |

[`02-defs-and-captures.md`](./02-defs-and-captures.md) · [`08-custom-nodes.md`](./08-custom-nodes.md)

## Data

| Do | Avoid |
|---|---|
| Lift repeated structure into a `#name: [ … ] !!` collection | The same list in prose and data |
| Render lists with `(each @list as item)` | Hand-written items that must stay in sync |
| `@table(schema: …, rows: @data)` for record tables | Retyping data into table rows |
| `(if @x is v)` over data | A script for what a conditional does |

[`03-data-records-iteration.md`](./03-data-records-iteration.md)

## Citations and cross-references

| Do | Avoid |
|---|---|
| `#sources` (or a `.bib`) + `@cite(id)` + `@bibliography` | A hand-written `#cite` or reference list |
| `#wit_citation_style` or `reference wit/apa` to change style | Formatting each citation by hand |
| `id` on targets, `@ref(id)` in prose | "Section 3" or "Figure 2" typed in prose |
| `(fn … fn)`, `@contents` | Hand-numbered notes, a scripted contents list |

[`04-citations.md`](./04-citations.md) · [`13-glossary-and-cross-references.md`](./13-glossary-and-cross-references.md) · [`14-citation-styles-and-footnotes.md`](./14-citation-styles-and-footnotes.md)

## Files

| Do | Avoid |
|---|---|
| `reference` lines at the top | References buried mid-file |
| Shared definitions in `shared/`; a template via `reference wit/paper` | Copying definitions into every chapter |
| Override a referenced definition by defining it in your file | Editing the referenced file for one document |

[`10-document-assembly.md`](./10-document-assembly.md)

## Scripts

| Do | Avoid |
|---|---|
| `(if)` / `(each)` first | `<% %>` for what declarative Wit does |
| `<% %>` for counts, sorts, derived numbers | Rendering markup inside scripts |

[`05-scripts-lh-bridge.md`](./05-scripts-lh-bridge.md) · [`11-derived-content-recipes.md`](./11-derived-content-recipes.md)

## Before reporting work done

1. Content is in bodies; parameters hold metadata only.
2. No list appears twice — it is data plus a loop.
3. No raw `@node(type: x)` outside a wrapper definition.
4. Every `#name:` value block ends with `!!`.
5. `wit check` passes, and the built output has no `wit-unresolved`.

## See also

- [`07-gotchas.md`](./07-gotchas.md) — the surprises behind several "avoid" rows.
- [`15-common-document-genres.md`](./15-common-document-genres.md) — these patterns applied per genre.
