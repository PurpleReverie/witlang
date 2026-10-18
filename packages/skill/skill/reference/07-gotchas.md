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
value `Alpha, colour: red` — a misspelt key does not fail, but `wit check`
warns (`W_SUSPECT_PARAM`). Only an unknown *first* key is `E_UNKNOWN_PARAM`. A positional value cannot start with `word:`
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

## A glued statement after a letter

`(else)` and `(end)` may touch the word before them once a statement is open in
the paragraph: `(if @draft)draft(else)final(end)`. An `(if` glued to a word
(`word(if @x)`) is prose.

## A forgotten `!!`

A `#name:` that ends its line opens a value block; without its `!!` it is
`E_UNCLOSED_DEFINITION`.

## Typos: errors versus markers

`@weill` (undefined) is `E_UNRESOLVED_REFERENCE`. `@book.isbn` (missing field
on a defined record) renders a `wit-unresolved` marker and the build goes on;
`wit check` warns (`W_UNRESOLVED_FIELD`). A definition in your document that
nothing uses — its text never appears — warns `W_UNUSED_DEFINITION`.

## Data traps

- `[ red green blue ]` is one item — separate with commas or newlines.
- A space ends a data path: `@keeper.years at post` reads `@keeper.years`.
  Write `@keeper.years_at_post`.
- `index`, `count`, `last` are reserved field names (`E_RESERVED_FIELD`).
- In prose use `@book.title`. `{{book.title}}` fills only raw `@@…@@` bodies;
  `::title::` only inside definitions.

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
