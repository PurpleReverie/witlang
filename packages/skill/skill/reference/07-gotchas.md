# Gotchas — what surprises authors, and the fix

Ordinary prose stays prose. None of these needs an escape:

```wit
Contact jane.doe@uni.edu about C# and F#, see https://x.org/docs#intro, or
tweet #MeToo. Report effects (if any) in the table. The result was
surprising!! The data [...] were incomplete. We compute P(A|B) and |x|.
It took ~5 minutes to reach ~/data. I multiplied 5*6*7 in snake_case_names.
See doi:10.1/abc. In this chapter we make
reference to earlier work.
```

To write a marker literally, put `\` before it: `\@name`, `\#tag`, `\(if \@x)`,
`\*stars\*`. A backslash before a letter, digit or space stays a backslash.

## Parentheses must touch the name

`@weil (1952)` is a reference, then a year in parentheses. `@weil(1952)` passes
a parameter.

## A value runs to the next declared key

A `word:` inside a value is part of it unless `word` is a parameter of that
node. With `#card(title)`, `@card(title: Alpha, colour: red)` gives `title` the
value `Alpha, colour: red` — a misspelt key does not fail. Only an unknown
*first* key is `E_UNKNOWN_PARAM`. A positional value cannot start with `word:`
(it reads as a key) or hold a comma (`E_TOO_MANY_ARGUMENTS`); pass it by name.

## A close pairs with the nearest open

```wit
See @a(href: a.org) here, and @a(href: b.org) the second site a@.
```

The first link is empty. Close each use, or write `(a(href: a.org) here a)`.

## Closing a use that takes no body

A definition without `::body::` takes no body. `@sig With thanks. sig@` is
`E_BODY_WITHOUT_SLOT`. Add `::body::` to the definition or drop the close.

## A block use must close

A use whose definition has `::body::` (or a core container like `section`)
that opens a block and never closes is `E_UNCLOSED_NODE`. A
`(section` … `section)` across a blank line needs both ends alone on their
lines; otherwise both stay prose.

## A glued statement after a letter is prose

`Done(end)` reads like a call, so the statement never closes
(`E_UNCLOSED_STATEMENT`). Write `Done.(end)` or `Done (end)`. After a reference
or another statement, gluing is fine: `@a(if @a.last)(else), (end)`.

## A forgotten `!!` loses text

A `#name:` value block with no `!!` silently swallows everything up to the next
blank line, and `wit check` passes. Close every value block.

## Typos: errors versus markers

`@weill` (undefined) is `E_UNRESOLVED_REFERENCE`. `@book.isbn` (missing field
on a defined record) renders a `wit-unresolved` marker and the build goes on.
Search the output for `wit-unresolved` before publishing.

## Data traps

- `[ red green blue ]` is one item — separate with commas or newlines.
- A space ends a data path: `@keeper.years at post` reads `@keeper.years`.
  Write `@keeper.years_at_post`.
- `index`, `count`, `last` are reserved field names (`E_RESERVED_FIELD`).
- In prose use `@book.title`. `{{book.title}}` fills only raw `@@…@@` bodies;
  `::title::` only inside definitions.

## `span` on its own line

A block `@span` … `span@` wraps a paragraph inside the span. Keep `span` inside
a sentence.

## A comment right above a block

A `~` comment line directly above a block use changes how it renders:
`~ note` then `@aside` … `aside@` loses the aside's `<p>`; `@img(…)` gets
wrapped in a `<p>`; a `(section` that spans paragraphs fails with
`E_UNCLOSED_NODE`. Put a blank line after the comment. Likewise, put a
blank line before a spanning `(section` that follows prose.

## A one-line script before prose

`<% function f() { … } %>` directly followed by a prose line is read as an
inline script, so `f` is never defined (`E_SCRIPT_ERROR`). Put a blank
line after it.

## Debugging

```sh
wit check doc.wit                     # full dry run, exit 1 on errors
wit tokens -e '(em x em)'             # how a snippet lexes
wit tokens --parser -e '@x(k: v)'     # after stray-marker demotion
wit parse doc.wit                     # the AST
```

## See also

- [`01-invocation-forms.md`](./01-invocation-forms.md) — the rules these trip over.
- [`02-defs-and-captures.md`](./02-defs-and-captures.md) — `::body::`, headers, value blocks.
- [`03-data-records-iteration.md`](./03-data-records-iteration.md) — records, paths, statements.
