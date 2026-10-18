// Markdown escaping (B22). Prose text must stay prose in the output:
// `a*b*c` must not italicise, `<b>` must not become HTML, and a line that
// starts `1.`, `# `, `- ` or `> ` must not become structure. Code keeps its
// text verbatim, fenced so its own backticks can't close the fence.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

// Characters that start inline markup anywhere; `_` only at a word edge
// (CommonMark ignores an underscore inside a word, so `snake_case` stays
// readable).
export function escapeText(s: string): string {
  return s
    .replace(/[\\`*[\]<]/g, '\\$&')
    .replace(/(^|[^\p{L}\p{N}])_|_(?=$|[^\p{L}\p{N}])/gu, (m) => m.replace('_', '\\_'));
}

// A block's first characters that Markdown would read as a heading, list
// item or quote.
export function escapeLineStart(s: string): string {
  return s.replace(/^(\s*)(#{1,6}(?=\s|$)|[-+>](?=\s)|\d+(?=[.)]\s))/, (_m, ws: string, mark: string) =>
    /^\d/.test(mark) ? `${ws}${mark}\\` : `${ws}\\${mark}`);
}

// `code` with a fence longer than any backtick run inside it.
export function codeSpan(text: string): string {
  const fence = '`'.repeat(longestRun(text, '`') + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

// Code on one line is a span; code over several lines is a fenced block.
export function codeText(text: string): string {
  return text.includes('\n') ? codeFence(text) : codeSpan(text);
}

export function codeFence(text: string, info = ''): string {
  const fence = '`'.repeat(Math.max(3, longestRun(text, '`') + 1));
  return `${fence}${info}\n${text}\n${fence}`;
}

function longestRun(text: string, ch: string): number {
  let best = 0;
  let run = 0;
  for (const c of text) {
    run = c === ch ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

// A link or image target with spaces or parens is wrapped in `<…>`.
export function linkTarget(href: string): string {
  return /[\s()<>]/.test(href) ? `<${href.replace(/[<>]/g, (c) => encodeURIComponent(c))}>` : href;
}

// The text of a body, unescaped — for code, whose content is literal.
// Emphasis inside it is written back as the Wit marks that made it.
export function plainText(body: readonly { kind: string }[] | null): string {
  if (body === null) return '';
  return body.map((n) => nodeText(n)).join('');
}

function nodeText(n: { kind: string }): string {
  if (n.kind === 'text') return (n as unknown as { value: string }).value;
  if (n.kind === 'paragraph' || n.kind === 'italic' || n.kind === 'bold') {
    const inner = plainText((n as unknown as { children: { kind: string }[] }).children);
    if (n.kind === 'italic') return `_${inner}_`;
    return n.kind === 'bold' ? `*${inner}*` : `${inner}\n`;
  }
  if (n.kind === 'nodeUse') return plainText((n as unknown as { body: { kind: string }[] | null }).body);
  return '';
}
