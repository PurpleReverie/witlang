# Authoring the docs content (voice + Wit conventions)

Every page is a `.wit` file compiled by `website/generate.mjs`. Follow this or
pages break or read wrong.

## Syntax — Wit 0.3 (the source of truth is `docs/spec.md`)

Write every example in 0.3. Never teach or show a removed form except on the
syntax reference's "Removed in 0.3" table and the changelog.

- Params only in glued parens: `@img(src: a.png, alt: A lamp)`. A value runs to
  the next declared `key:`, so it may hold commas. Positional values need a
  header: `#cite(author, year)` then `@cite(Weil, 1952)`.
- Definitions: `#name … name#` (block), `#name: … !!` (value), header
  `#name(a, literal b)`. The body slot is `::body::`; a definition without it
  takes no body, so its uses need no close.
- Records: `{ key: value }`. Conditions: `(if @x is v)`, `(each @xs as x)`,
  loop positions `@x.index` / `@x.count` / `@x.last`.
- `+#name: … !!` adds an entry; render the list with `(each @name as e)`.
- Escape any punctuation with `\`.
- **Prefer the parenthesis form for one-line uses:** `(em really em)`,
  `(h1 Title h1)`, `(a(href: /docs/x/) the page a)`. Keep `@name … name@` for
  multi-line containers (`@section` … `section@`) and for a node glued to a word
  (`H@sub 2 sub@O`).
- Removed (raise errors): pipes `|k v|`, `||captures||`, `@x { … }` calls,
  colon-scatter, form-fill *uses*, `...`, `key - value`, `equals`, mid-body
  param switching. `wit migrate` rewrites 0.2 files.

## Voice — match the audience

**Writers** (Get Started, Write, Recipes, Migration, Troubleshooting): warm,
plain-spoken, encouraging, editorial — a good writing handbook, not a man page.
Address the reader as *you*; lead with what they can *do*. Short paragraphs.
Explain any technical term the moment you use it. Confident, never salesy.

**Developers** (Build, API/Reference-API): precise and dense, code-first.
Assume programming fluency; give exact signatures; skip the hand-holding.

**Reference**: scannable and complete — tables, tight entries, minimal prose.

**Always:** a cookbook — lead with the task and a real example with its output;
minimal framing; no persuasion, no restating the philosophy, no reusing the same
narrative example on page after page. Active voice, present tense, *you*. Be **honest about limits** —
never oversell; if something doesn't work, say so and give the workaround.
Every example must actually build.

## Page shape

- Title: `(h1 Page Title h1)` (exactly one, first line).
- Sections: `(h2 …)`, sub-sections `(h3 …)`.
- Meet the depth bar (see `docs/content-design/AUTHORING-STANDARD.md`): concept →
  why → progressive examples → every edge → common mistakes → see also.
- End most pages with a "See also" paragraph of links.

## Showing Wit code (critical)

- **A block of example Wit** goes in a frozen literal: `@@@pre` … `pre@@@`. The
  content is verbatim and auto-syntax-highlighted. Use this for every multi-line
  example.
- **Inline literal syntax that contains `@`, `#`, `(name` or `::`** must use
  frozen inline code: `@@@code @h1 … h1@ code@@@` → renders `<code>@h1 … h1@</code>`.
  **Never** write `(code @h1 … h1@ code)` — the inner `@h1` is parsed as a node.
- Inline code with no syntax inside is fine plain: `(code wit build code)`.
- Every `@@@pre` example must itself be valid 0.3 and build; test it by saving
  it to a file and running `wit build` on it.

## Prose pitfalls that break the build (learned the hard way)

- **Mentioning syntax in prose:** wrap it in `@@@code … code@@@`. Plain prose is
  safe — an email, `C#`, `(see figure 2)` all stay text — but a known node name
  after `(` with its `name)` later in the paragraph becomes a node.
- **Never start a node body with a `~` comment** without a blank line after —
  it collapses the next block into a stray `<p>`. Put a blank line after any
  comment inside a container.
- **Data in prose** is `@name.field` (with surrounding spaces), never `::x::` or
  `{{x}}` (those don't interpolate in prose).

## Links

Use **root-relative** links; the generator rewrites them per page:
`(a(href: /docs/write/tables/) tables a)`, home is `(a(href: /) … a)`. Never
hand-write `../../`.

## Callouts

Tips and warnings: `(aside(class: note) 💡 … aside)` (styled by the docs theme).

## Verify every page

From the repo root, each file must build clean:
`node packages/cli/dist/bin.js build website/content/<section>/<slug>.wit --fragment`
It must exit 0 and produce the HTML you expect. Then the whole site builds with
`node website/generate.mjs`.

## File layout

`website/content/<section>/<slug>.wit` where `<section>` ∈
`start · write · build · guides · reference · recipes · project`. Report the
ordered list of `{ title, slug, file }` you created so the nav can be assembled.
