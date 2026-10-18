# Definitions — full reference

`#` defines, `@` uses. Pick the shape by what the definition holds.

| Shape | Holds |
|---|---|
| `#name: value !!` | named content or data, one line or many |
| `#name … name#` | a template: markup, `::param::`, `::body::` |
| `#name(a, b)` header | the parameter order (enables positional uses) |
| `+#name: entry !!` | one entry of a list collected from every file |

## Value definition `#name: … !!`

The default for named content — citations, epigraphs, fixed phrases. The value
may span lines up to `!!` and holds any inline Wit.

```wit
#year: 1923 !!
#keeper: Aldous Vane !!
#dateline: Logged by @keeper, @year. !!
#epigraph:
The sea does not forgive forgetting.
— coastal proverb
!!

@dateline

@epigraph
```

A value made of `{ … }`, `[ … ]` or only `key: value` lines is data — see
[`03-data-records-iteration.md`](./03-data-records-iteration.md).

## Block definition `#name … name#`

`::param::` inserts a parameter; `::body::` marks where the use's body goes.

```wit
#chapter(number, title)
@section
(h2 ::number:: — ::title:: h2)
::body::
section@
chapter#

@chapter(I, The Keeper)
For eleven days the lamp had burned untended.
chapter@
```

Without `::body::` the definition takes no body; its uses need no close and
closing one is `E_BODY_WITHOUT_SLOT`.

```wit
#rule
@hr
rule#

Part one.
@rule
Part two.
```

## Headers

`#name(a, b)` lists parameters in order; uses may pass them by position. With
no header, parameters are inferred from the `::name::` placeholders and must be
passed by name.

```wit
#farewell
Goodbye, ::name::.
farewell#

#lit(place, year): ::place:: (lit ::year::) !!

@farewell(name: Mara)

Ships steered by @lit(Dunmore Head, 1871).
```

Mark a parameter `literal` to use its value exactly as written — URLs, paths,
commands. Other values are read as Wit (emphasis, references).

```wit
#link(literal href, label)
@a(href: ::href::) ::label:: a@
link#

Read @link(href: https://x.org/a_b_c, label: the _paper_).
```

`body` is reserved for the body slot. A definition may reuse a core name
(`#h2`, `#aside`); it then replaces the core meaning everywhere.

## Parameters in conditions

Inside a definition, test a parameter with `(if ::p::)` or `(if ::p:: is v)`.

```wit
#note(urgent)
@aside
(if ::urgent:: is true)(strong Urgent: strong) (end)::body::
aside@
note#

@note(urgent: true)
Check the wick.
note@
```

## Entry lists `+#name`

Each `+#name: … !!` adds one entry instead of redefining. Entries are collected
from every referenced file, in the order met, each once. Render with a loop.

```wit
@ol
(each @reading as entry)
(li @entry li)
(end)
ol@

+#reading: Weil, S. (1952). _Gravity and Grace_. !!
+#reading: Berger, J. (1972). _Ways of Seeing_. !!
```

## Rules

- A definition cannot sit inside `(if …)` or `(each …)`
  (`E_CONDITIONAL_DEFINITION`); put the condition inside the definition.
- A file's own definition overrides a referenced one of the same name; two
  referenced files defining one name is `E_DUPLICATE_DEFINITION`.
- A `#name:` block without `!!` swallows text up to the next blank line —
  close every value block.

## See also

- [`01-invocation-forms.md`](./01-invocation-forms.md) — every way to use a definition.
- [`04-citations.md`](./04-citations.md) — citations built from these shapes.
- [`10-document-assembly.md`](./10-document-assembly.md) — definitions across files and templates.
