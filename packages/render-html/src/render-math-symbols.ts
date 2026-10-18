// AsciiMath symbol table and tokenizer (see render-math.ts).
//
// A run of letters is read as a whole word: a symbol (`forall`, `alpha`,
// `RR`), else a function name and the rest (`sinx` → sin x), else letter by
// letter — so an unknown word never turns into Greek (`exists` was `e ξ …`).
// Other symbols (`->`, `<=`, `(:`) match longest first.
//
// Functions ≤ 20 lines (RULES 2). File ≤ 350 lines (RULES 1).

export type Kind = 'mo' | 'mi' | 'fn' | 'unary' | 'binary' | 'left' | 'right' | 'space';

export const SYMBOLS: Record<string, [Kind, string]> = {
  // Binary operators / arithmetic.
  '+': ['mo', '+'], '-': ['mo', '−'], '*': ['mo', '⋅'],
  '**': ['mo', '⋆'], '//': ['mo', '/'], 'xx': ['mo', '×'],
  '-:': ['mo', '÷'], 'o+': ['mo', '⊕'], 'ox': ['mo', '⊗'],
  '+-': ['mo', '±'], 'cdot': ['mo', '⋅'],
  // Big operators.
  'sum': ['mo', '∑'], 'prod': ['mo', '∏'], 'int': ['mo', '∫'],
  'oint': ['mo', '∮'], 'del': ['mo', '∂'], 'partial': ['mo', '∂'],
  'nabla': ['mo', '∇'], 'grad': ['mo', '∇'],
  // Relations.
  '=': ['mo', '='], '!=': ['mo', '≠'], 'ne': ['mo', '≠'],
  '<': ['mo', '<'], '>': ['mo', '>'], '<=': ['mo', '≤'], 'le': ['mo', '≤'],
  '>=': ['mo', '≥'], 'ge': ['mo', '≥'], '-=': ['mo', '≡'],
  'equiv': ['mo', '≡'], '~=': ['mo', '≅'], '~~': ['mo', '≈'],
  'approx': ['mo', '≈'], 'prop': ['mo', '∝'], 'in': ['mo', '∈'],
  '!in': ['mo', '∉'], 'sub': ['mo', '⊂'], 'sup': ['mo', '⊃'],
  'sube': ['mo', '⊆'], 'supe': ['mo', '⊇'],
  // Logic / sets.
  'and': ['mo', '∧'], 'or': ['mo', '∨'], 'not': ['mo', '¬'],
  'nn': ['mo', '∩'], 'uu': ['mo', '∪'], 'oo': ['mo', '∞'],
  // Arrows.
  '->': ['mo', '→'], 'to': ['mo', '→'], '|->': ['mo', '↦'],
  'mapsto': ['mo', '↦'], '<-': ['mo', '←'], '=>': ['mo', '⇒'],
  'implies': ['mo', '⇒'], '<=>': ['mo', '⇔'], 'iff': ['mo', '⇔'],
  // Dots.
  '...': ['mo', '…'], 'ldots': ['mo', '…'], 'cdots': ['mo', '⋯'],
  // Greek (lower).
  'alpha': ['mi', 'α'], 'beta': ['mi', 'β'], 'gamma': ['mi', 'γ'],
  'delta': ['mi', 'δ'], 'epsilon': ['mi', 'ε'], 'zeta': ['mi', 'ζ'],
  'eta': ['mi', 'η'], 'theta': ['mi', 'θ'], 'iota': ['mi', 'ι'],
  'kappa': ['mi', 'κ'], 'lambda': ['mi', 'λ'], 'mu': ['mi', 'μ'],
  'nu': ['mi', 'ν'], 'xi': ['mi', 'ξ'], 'pi': ['mi', 'π'],
  'rho': ['mi', 'ρ'], 'sigma': ['mi', 'σ'], 'tau': ['mi', 'τ'],
  'phi': ['mi', 'φ'], 'chi': ['mi', 'χ'], 'psi': ['mi', 'ψ'],
  'omega': ['mi', 'ω'],
  // Greek (upper).
  'Gamma': ['mi', 'Γ'], 'Delta': ['mi', 'Δ'], 'Theta': ['mi', 'Θ'],
  'Lambda': ['mi', 'Λ'], 'Xi': ['mi', 'Ξ'], 'Pi': ['mi', 'Π'],
  'Sigma': ['mi', 'Σ'], 'Phi': ['mi', 'Φ'], 'Psi': ['mi', 'Ψ'],
  'Omega': ['mi', 'Ω'],
  'upsilon': ['mi', 'υ'], 'Upsilon': ['mi', 'ϒ'], 'varepsilon': ['mi', 'ɛ'],
  'varphi': ['mi', 'ϕ'], 'vartheta': ['mi', 'ϑ'],
  // Letter-like symbols.
  'RR': ['mi', 'ℝ'], 'NN': ['mi', 'ℕ'], 'ZZ': ['mi', 'ℤ'], 'QQ': ['mi', 'ℚ'],
  'CC': ['mi', 'ℂ'], 'aleph': ['mi', 'ℵ'], 'hbar': ['mi', 'ℏ'], 'ell': ['mi', 'ℓ'],
  'infty': ['mo', '∞'], 'emptyset': ['mo', '∅'], 'O/': ['mo', '∅'],
  // Quantifiers and more operators.
  'forall': ['mo', '∀'], 'AA': ['mo', '∀'], 'exists': ['mo', '∃'], 'EE': ['mo', '∃'],
  'times': ['mo', '×'], 'div': ['mo', '÷'], 'pm': ['mo', '±'], 'mp': ['mo', '∓'],
  '-+': ['mo', '∓'], 'circ': ['mo', '∘'], 'star': ['mo', '⋆'], 'prime': ['mo', '′'],
  'cap': ['mo', '∩'], 'cup': ['mo', '∪'], 'wedge': ['mo', '∧'], 'vee': ['mo', '∨'],
  'bigcap': ['mo', '⋂'], 'bigcup': ['mo', '⋃'], 'bigwedge': ['mo', '⋀'], 'bigvee': ['mo', '⋁'],
  'leq': ['mo', '≤'], 'geq': ['mo', '≥'], 'neq': ['mo', '≠'], 'subset': ['mo', '⊂'],
  'supset': ['mo', '⊃'], 'perp': ['mo', '⊥'], 'angle': ['mo', '∠'], 'triangle': ['mo', '△'],
  'rightarrow': ['mo', '→'], 'leftarrow': ['mo', '←'], 'Rightarrow': ['mo', '⇒'],
  'Leftrightarrow': ['mo', '⇔'], 'vdots': ['mo', '⋮'], 'ddots': ['mo', '⋱'],
  'quad': ['space', '1em'], 'qquad': ['space', '2em'],
  // Named functions (upright identifiers).
  'sin': ['fn', 'sin'], 'cos': ['fn', 'cos'], 'tan': ['fn', 'tan'],
  'sec': ['fn', 'sec'], 'csc': ['fn', 'csc'], 'cot': ['fn', 'cot'],
  'log': ['fn', 'log'], 'ln': ['fn', 'ln'], 'exp': ['fn', 'exp'],
  'det': ['fn', 'det'], 'dim': ['fn', 'dim'], 'lim': ['fn', 'lim'],
  'max': ['fn', 'max'], 'min': ['fn', 'min'], 'gcd': ['fn', 'gcd'],
  'sinh': ['fn', 'sinh'], 'cosh': ['fn', 'cosh'], 'tanh': ['fn', 'tanh'],
  'sech': ['fn', 'sech'], 'csch': ['fn', 'csch'], 'coth': ['fn', 'coth'],
  'arcsin': ['fn', 'arcsin'], 'arccos': ['fn', 'arccos'], 'arctan': ['fn', 'arctan'],
  'Pr': ['fn', 'Pr'], 'lg': ['fn', 'lg'], 'arg': ['fn', 'arg'], 'ker': ['fn', 'ker'],
  'deg': ['fn', 'deg'], 'mod': ['fn', 'mod'], 'Lim': ['fn', 'Lim'],
  // Unary constructors.
  'sqrt': ['unary', 'sqrt'], 'abs': ['unary', 'abs'], 'hat': ['unary', 'hat'],
  'bar': ['unary', 'bar'], 'vec': ['unary', 'vec'], 'ul': ['unary', 'ul'],
  'dot': ['unary', 'dot'], 'ddot': ['unary', 'ddot'], 'tilde': ['unary', 'tilde'],
  'floor': ['unary', 'floor'], 'ceil': ['unary', 'ceil'], 'norm': ['unary', 'norm'],
  'bb': ['unary', 'bb'], 'mathbf': ['unary', 'bb'], 'bbb': ['unary', 'bbb'],
  'cc': ['unary', 'cc'], 'tt': ['unary', 'tt'],
  // Binary constructors.
  'frac': ['binary', 'frac'], 'root': ['binary', 'root'],
  // Brackets.
  '(': ['left', '('], '[': ['left', '['], '{': ['left', '{'], '(:': ['left', '⟨'],
  'langle': ['left', '⟨'], '{:': ['left', ''],
  ')': ['right', ')'], ']': ['right', ']'], '}': ['right', '}'], ':)': ['right', '⟩'],
  'rangle': ['right', '⟩'], ':}': ['right', ''],
};


// Big operators whose limits go under and over them.
export const UNDEROVER = new Set(['sum', 'prod', 'lim', 'Lim', 'bigcap', 'bigcup', 'bigwedge', 'bigvee']);

const PUNCT_KEYS = Object.keys(SYMBOLS).filter((k) => /[^A-Za-z]/.test(k))
  .sort((a, b) => b.length - a.length);

export interface Tok { type: string; out: string; name?: string }

export function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) i = step(src, i, toks);
  return toks;
}

function step(src: string, i: number, toks: Tok[]): number {
  const c = src.charAt(i);
  if (/\s/.test(c)) return i + 1;
  if (c === '"') return quoted(src, i, toks);
  const text = /^(?:text|mbox)\(/.exec(src.slice(i));
  if (text !== null) return textCall(src, i + text[0].length, toks);
  const punct = PUNCT_KEYS.find((k) => src.startsWith(k, i));
  if (punct !== undefined) return symbol(punct, i, toks);
  if (/[A-Za-z]/.test(c)) return word(src, i, toks);
  const op = OPERATORS[c];
  if (op !== undefined) { toks.push({ type: op, out: c }); return i + 1; }
  const num = /^\d+(?:\.\d+)?/.exec(src.slice(i));
  if (num !== null) { toks.push({ type: 'num', out: num[0] }); return i + num[0].length; }
  toks.push({ type: c === ',' ? 'comma' : 'mo', out: c });
  return i + 1;
}

const OPERATORS: Record<string, string> = { _: 'sub', '^': 'sup', '/': 'frac' };

function symbol(key: string, i: number, toks: Tok[]): number {
  const [kind, out] = SYMBOLS[key]!;
  toks.push({ type: kind, out, name: key });
  return i + key.length;
}

function word(src: string, i: number, toks: Tok[]): number {
  const run = /^[A-Za-z]+/.exec(src.slice(i))![0];
  if (SYMBOLS[run] !== undefined) return symbol(run, i, toks);
  const fn = Object.keys(SYMBOLS).filter((k) => SYMBOLS[k]![0] === 'fn' && run.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  if (fn !== undefined) return symbol(fn, i, toks);
  for (const ch of run) toks.push({ type: 'mi', out: ch });
  return i + run.length;
}

function quoted(src: string, i: number, toks: Tok[]): number {
  const end = src.indexOf('"', i + 1);
  const stop = end === -1 ? src.length : end;
  toks.push({ type: 'text', out: src.slice(i + 1, stop) });
  return stop + 1;
}

// `text(…)` — the parenthesised text, verbatim (nested parens allowed).
function textCall(src: string, from: number, toks: Tok[]): number {
  let depth = 1;
  let j = from;
  for (; j < src.length && depth > 0; j += 1) {
    if (src.charAt(j) === '(') depth += 1;
    if (src.charAt(j) === ')') depth -= 1;
  }
  toks.push({ type: 'text', out: src.slice(from, depth === 0 ? j - 1 : j) });
  return j;
}
