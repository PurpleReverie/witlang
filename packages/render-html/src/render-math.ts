// AsciiMath → MathML renderer (zero-dependency).
//
// A raw `@@math … math@@` (inline) or `@@mathblock … mathblock@@` (display)
// node carries verbatim AsciiMath; this turns it into Presentation MathML,
// which modern browsers and the PDF path (headless Chromium) render natively.
//
// Grammar (Jipsen's AsciiMath, common subset):
//   S ::= const | left E right | unary S | binary S S | "text"
//   I ::= S_S | S^S | S_S^S | S
//   E ::= I E | I / I
//
// The symbol table and tokenizer are in render-math-symbols.ts.
//
// `renderMath` dispatches on an engine name so more engines (e.g. LaTeX) can
// be added later without changing call sites. AsciiMath is the default.

import { tokenize, UNDEROVER, type Tok } from './render-math-symbols.js';

type EngineName = string;
type Engine = (src: string, display: boolean) => string;

const ENGINES: Record<EngineName, Engine> = {
  asciimath: asciiMathToMathML,
};

export function renderMath(
  src: string, opts: { display?: boolean; engine?: EngineName } = {},
): string {
  const engine = ENGINES[(opts.engine ?? 'asciimath').toLowerCase()];
  if (engine === undefined) {
    // Unknown engine: fall back to AsciiMath rather than dropping the math.
    return asciiMathToMathML(src, opts.display === true);
  }
  return engine(src, opts.display === true);
}

// ---------------------------------------------------------------------------
// Recursive-descent parser → MathML.
// ---------------------------------------------------------------------------

function asciiMathToMathML(src: string, display: boolean): string {
  const p = new Parser(tokenize(src));
  const attr = display ? ' display="block"' : '';
  return `<math${attr}>${p.document()}</math>`;
}

// `fn`: a function name (or a scripted one) — applied to what follows.
// `under`: a big operator whose limits go under and over it.
interface Node { mml: string; bare: string; fn?: boolean; under?: boolean }

const APPLY = '<mo>&#x2061;</mo>';

class Parser {
  private toks: Tok[];
  private pos = 0;
  constructor(toks: Tok[]) { this.toks = toks; }

  private peek(): Tok | undefined { return this.toks[this.pos]; }

  // The whole input. A closing bracket with no opener is kept as a plain
  // operator, and everything after it still renders.
  document(): string {
    const parts: string[] = [];
    while (this.pos < this.toks.length) {
      const e = this.expr();
      if (e !== '') parts.push(e);
      const stray = this.peek();
      if (stray?.type === 'right' || stray?.type === 'comma') {
        this.pos += 1;
        if (stray.out !== '') parts.push(`<mo>${esc(stray.out)}</mo>`);
      }
    }
    return parts.length === 1 ? parts[0]! : `<mrow>${parts.join('')}</mrow>`;
  }

  // S — a simple expression.
  simple(): Node {
    const t = this.peek();
    if (t === undefined || t.type === 'right' || t.type === 'comma') return { mml: '', bare: '' };
    if (t.type === 'left') return this.group(t);
    this.pos += 1;
    if (t.type === 'unary') return same(unary(t.out, this.simple().bare));
    if (t.type === 'binary') {
      return same(binary(t.out, this.simple().bare, this.simple().bare));
    }
    return leaf(t);
  }

  private group(open: Tok): Node {
    this.pos += 1;
    const matrix = this.matrix();
    const inner = matrix ?? this.expr();
    let close = '';
    if (this.peek()?.type === 'right') close = esc(this.toks[this.pos++]!.out);
    const fences = `<mrow>${fence(open.out)}${inner}${fence(close)}</mrow>`;
    return { mml: fences, bare: inner === '' ? '<mrow></mrow>' : inner };
  }

  // `[[a,b],[c,d]]`, `{(1, x > 0),(0, x <= 0):}` — two or more bracketed
  // rows of the same width, separated by commas, form a table. Otherwise
  // the position is restored and the brackets read as an ordinary group.
  private matrix(): string | null {
    const start = this.pos;
    const rows: string[][] = [];
    while (this.peek()?.type === 'left') {
      const row = this.row();
      if (row === null) break;
      rows.push(row);
      if (this.peek()?.type !== 'comma') break;
      this.pos += 1;
    }
    const square = rows.length >= 2 && rows.every((r) => r.length === rows[0]!.length);
    if (square && this.peek()?.type === 'right') return table(rows);
    this.pos = start;
    return null;
  }

  private row(): string[] | null {
    this.pos += 1; // the row's opening bracket
    const cells = [this.expr(true)];
    while (this.peek()?.type === 'comma') {
      this.pos += 1;
      cells.push(this.expr(true));
    }
    if (this.peek()?.type !== 'right') return null;
    this.pos += 1;
    return cells;
  }

  // I — a simple expression with optional sub/superscript. Limits of a
  // big operator (`sum`, `lim`) go under and over it.
  inter(): Node {
    const s = this.simple();
    const under = s.under === true;
    if (this.peek()?.type === 'sub') {
      this.pos += 1;
      const sub = this.simple().bare;
      if (this.peek()?.type === 'sup') {
        this.pos += 1;
        const tag = under ? 'munderover' : 'msubsup';
        return scripted(`<${tag}>${s.mml}${sub}${this.simple().bare}</${tag}>`, s);
      }
      const tag = under ? 'munder' : 'msub';
      return scripted(`<${tag}>${s.mml}${sub}</${tag}>`, s);
    }
    if (this.peek()?.type === 'sup') {
      this.pos += 1;
      const tag = under ? 'mover' : 'msup';
      return scripted(`<${tag}>${s.mml}${this.simple().bare}</${tag}>`, s);
    }
    return s;
  }

  // E — a sequence of intermediates, with `/` forming fractions. Inside a
  // matrix row (`cell`) a comma ends the cell.
  expr(cell = false): string {
    const parts: string[] = [];
    while (this.pos < this.toks.length && !this.ends(cell)) {
      const left = this.inter();
      if (this.peek()?.type === 'frac') {
        this.pos += 1;
        parts.push(`<mfrac>${left.bare}${this.inter().bare}</mfrac>`);
      } else {
        parts.push(left.mml);
        if (left.fn === true && this.pos < this.toks.length && !this.ends(cell)) parts.push(APPLY);
      }
    }
    return parts.length === 1 ? parts[0]! : parts.length === 0 ? '' : `<mrow>${parts.join('')}</mrow>`;
  }

  private ends(cell: boolean): boolean {
    const type = this.peek()!.type;
    return type === 'right' || (type === 'comma' && cell);
  }
}

function same(mml: string): Node { return { mml, bare: mml }; }

function scripted(mml: string, base: Node): Node {
  return base.fn === true ? { mml, bare: mml, fn: true } : same(mml);
}

function leaf(t: Tok): Node {
  if (t.type === 'text') return same(`<mtext>${esc(t.out)}</mtext>`);
  if (t.type === 'num') return same(`<mn>${esc(t.out)}</mn>`);
  if (t.type === 'space') return same(`<mspace width="${t.out}"></mspace>`);
  const under = t.name !== undefined && UNDEROVER.has(t.name);
  if (t.type === 'fn') return { ...same(`<mi>${esc(t.out)}</mi>`), fn: !under, under };
  if (t.type === 'mi') return same(`<mi>${esc(t.out)}</mi>`);
  return { ...same(`<mo>${esc(t.out)}</mo>`), under };
}

function fence(out: string): string {
  return out === '' ? '' : `<mo>${out}</mo>`;
}

function table(rows: string[][]): string {
  const tr = rows.map((r) => `<mtr>${r.map((c) => `<mtd>${c}</mtd>`).join('')}</mtr>`);
  return `<mtable>${tr.join('')}</mtable>`;
}

function unary(name: string, a: string): string {
  if (name === 'sqrt') return `<msqrt>${a}</msqrt>`;
  const fences: Record<string, [string, string]> = {
    abs: ['|', '|'], norm: ['∥', '∥'], floor: ['⌊', '⌋'], ceil: ['⌈', '⌉'],
  };
  if (name in fences) return `<mrow><mo>${fences[name]![0]}</mo>${a}<mo>${fences[name]![1]}</mo></mrow>`;
  if (name === 'ul') return `<munder>${a}<mo>―</mo></munder>`;
  const variant: Record<string, string> = {
    bb: 'bold', bbb: 'double-struck', cc: 'script', tt: 'monospace',
  };
  if (name in variant) return `<mstyle mathvariant="${variant[name]}">${a}</mstyle>`;
  const accent: Record<string, string> = {
    hat: '^', bar: '‾', vec: '→', dot: '˙', ddot: '¨', tilde: '~',
  };
  if (name in accent) {
    return `<mover accent="true">${a}<mo>${esc(accent[name]!)}</mo></mover>`;
  }
  return a;
}

function binary(name: string, a: string, b: string): string {
  if (name === 'frac') return `<mfrac>${a}${b}</mfrac>`;
  if (name === 'root') return `<mroot>${b}${a}</mroot>`;
  return `<mrow>${a}${b}</mrow>`;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
