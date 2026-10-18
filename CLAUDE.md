# Wit — working notes

Prose-first markup language. pnpm monorepo, TypeScript, zero runtime deps.

```
packages/parser           lex → demote stray tokens → parse → AST
packages/runtime          resolve (refs, partials) → expand (defs, if/each, scripts)
packages/render-html      HTML (+ AsciiMath → MathML, theme)
packages/render-markdown  Markdown
packages/cli              `wit` — parse | check | fmt | build | tour | tokens | migrate
packages/skill            Claude Code authoring skill for Wit (SKILL.md + reference/)
packages/vscode           LSP + TextMate grammar
website/                  witlang.org; content/*.wit compiled by generate.mjs
```

## Commands

```
pnpm test                          # whole suite, ~4s (runs incremental tsc --build first)
npx vitest run <file>              # one test file
npx vitest                         # watch mode — tests import package *source*, no rebuild needed
WIT_SNAPSHOT_UPDATE=1 pnpm test    # refresh every snapshot after an intended change
pnpm build                         # needed before running the CLI by hand
node packages/cli/dist/bin.js build <file.wit> --fragment [--format md]
node packages/cli/dist/bin.js tokens [--parser] -e '<source>'   # how a snippet lexes
```

## Spec conformance — the target behaviour

`tests/runner/spec.test.ts` runs hand-written expectations, not snapshots:
- every ```` ```wit ```` example in `docs/spec.md` followed by a ```` ```html expected ````,
  ```` ```md expected ```` or ```` ```text expected-error ```` block (`E_CODE` or `E_CODE at L:C`);
- `tests/spec/**/<case>.wit` with sibling `.expected.html` / `.expected.md` / `.expected-error`
  (a folder with `main.wit` is a multi-file case).

`tests/spec/pending.txt` lists cases not implemented yet. They must still fail; when one
passes, the run fails until you delete its line. The run prints "N of M cases pass". Write
the spec case first, mark it pending, implement, delete the pending line.

## Snapshots — three harnesses (they record current behaviour, not intent)

- `tests/fixtures/<category>/*.json` — parse AST per fixture (`tests/runner/fixtures.test.ts`).
- `tests/integration/*.json`, `*.expanded.json` — AST and expanded AST.
- `tests/rendered/<source path>.txt` — final HTML and Markdown of **every** `.wit` in
  examples/, website/content/, skill examples, integration and fixtures
  (`tests/runner/rendered.test.ts`). This is the regression net for "did my change
  alter any page?". After an intended change: update, then read `git diff tests/rendered`
  — every changed line should be an improvement.

## Rules

- `RULES.md`: files < 350 lines, functions ≤ 20 lines. Split, don't squeeze.
- One fix per commit, conventional subject (`fix(parser): …`), body says what broke for
  the author and why the change is safe. Work on a branch; don't push unless asked.
- TDD: write the failing test first. Prose-safety cases live in
  `packages/render-html/src/prose-safety.test.ts` (source in → HTML out).
- Docs (`website/content`) are a terse, example-first cookbook — no persuasion, no
  repetition.
- Syntax is 0.3 (see `docs/spec.md`): params only in glued parens `@x(k: v)`, headers
  `#x(a, b)`, the body slot `::body::`, `key: value` records, `is` in conditions. The 0.2
  forms (pipes, `||captures||`, `{…}` calls, colon-scatter, form-fill uses, `...`,
  `key - value`, `equals`) raise errors; `wit migrate <path> [-w]` rewrites them. Only run
  migrate on 0.2 files — on 0.3 prose a `word:value` would be read as scatter.
- Commit only on a green suite (`pnpm test`); `tests/runner/fmt-preserves.test.ts` checks that
  `wit fmt` leaves every document's rendering unchanged.

## Where things are

- `BUG_AUDIT.md` — the open-bug list (2026-09 audit), decisions, and fix order.
  `BUG_FIX_PLAN.md` is the older record it supersedes.
- Ordinary prose must never lose text. The lexer recognises markers anywhere;
  `packages/parser/src/parser-stray.ts` turns any marker no open construct can use
  back into its source text. Start there when prose turns into structure.
- `tests/runner` is its own TS project: importing another package's source from it needs a
  `references` entry in `tests/runner/tsconfig.json`.
