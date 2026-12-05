// expr.js — Chalkline's math engine, part 1: reading and evaluating expressions.
//
// Every answer about a graph (its roots, vertex, slope, and so on) is computed
// here and in analysis.js, never guessed from wording. This file:
//   1. turns spoken math ("x squared minus two x") into symbols ("x^2 - 2x"),
//   2. parses the symbols into a tree (an AST) with a recursive-descent parser,
//   3. evaluates, transforms, prints, and reads that tree aloud.
//
// Grammar (lowest to highest precedence):
//   expr    := term (('+' | '-') term)*
//   term    := unary (('*' | '/' | implicit) unary)*      2x, 3(x+1), x sin x
//   unary   := ('-' | '+') unary | power
//   power   := call ('^' unary)?                           right-associative: 2^3^2 = 2^9
//   call    := FUNC '(' expr ')' | FUNC product | atom     sin x, sqrt(x + 1)
//   atom    := NUMBER | 'x' | 'pi' | 'e' | '(' expr ')'

import { wordsToDigits } from '../subjects/parse.js';

export class MathError extends Error {}

const FUNCS = {
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan,
  ln: Math.log, log: Math.log10, exp: Math.exp,
};
const CONSTS = { pi: Math.PI, e: Math.E };
const NAMES = ['sqrt', 'cbrt', 'abs', 'sin', 'cos', 'tan', 'exp', 'log', 'ln', 'pi', 'x', 'e'];

/* ------------------------------------------------------------------ */
/* 1. Spoken math → symbols                                             */
/* ------------------------------------------------------------------ */

const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };

/** Convert spoken or typed math into a form the parser reads. "x squared minus two x" → "x^2 - 2 x". */
export function spokenToSymbols(raw) {
  let s = ` ${String(raw).toLowerCase()} `
    .replace(/[²]/g, '^2').replace(/[³]/g, '^3').replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/√/g, ' sqrt ').replace(/π/g, ' pi ')
    .replace(/\|([^|]+)\|/g, ' abs($1) ')
    .replace(/^\s*(y|[fgh]\s*\(\s*x\s*\)|[fgh] of x)\s*(=|equals|is equal to|is)\s*/, ' ');
  const rules = [
    [/\b(open|left) (parenthesis|paren|bracket)\b/g, ' ( '], [/\b(close|right) (parenthesis|paren|bracket)\b/g, ' ) '],
    [/\b(the )?quantity\b/g, ' ( '], [/\bend (the )?quantity\b/g, ' ) '],
    [/\bto the power of\b/g, ' ^ '], [/\braised to( the( power of)?)?\b/g, ' ^ '],
    [/\bto the (first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)( power)?\b/g, (_, o) => ` ^ ${ORD[o]} `],
    [/\bto the (\d+)(st|nd|rd|th)?( power)?\b/g, ' ^ $1 '], [/\bto the\b/g, ' ^ '],
    [/\bsquared\b/g, ' ^ 2 '], [/\bcubed\b/g, ' ^ 3 '],
    [/\b(the )?square root of\b/g, ' sqrt '], [/\b(the )?cube root of\b/g, ' cbrt '],
    [/\b(the )?absolute value of\b/g, ' abs '], [/\b(the )?natural log(arithm)? of\b/g, ' ln '], [/\bnatural log\b/g, ' ln '],
    [/\b(the )?log(arithm)?( base 10)? of\b/g, ' log '],
    [/\b(the )?sine of\b/g, ' sin '], [/\b(the )?cosine of\b/g, ' cos '], [/\b(the )?tangent of\b/g, ' tan '],
    [/\bsine\b/g, ' sin '], [/\bcosine\b/g, ' cos '], [/\btangent\b/g, ' tan '],
    [/\bmultiplied by\b/g, ' * '], [/\btimes\b/g, ' * '], [/\bdivided by\b/g, ' / '],
    [/\bplus\b/g, ' + '], [/\bex\b/g, ' x '],
  ];
  for (const [re, to] of rules) s = s.replace(re, to);
  s = wordsToDigits(s); // number words, "negative", "minus", "over", "point"
  // "x plus one, all squared" → "(x + 1)^2"
  s = s.replace(/^(.*?)\ball\s*(\^|\/)/, (_, before, op) => `(${before.replace(/,/g, ' ')}) ${op}`);
  s = s.replace(/\b(the|of|and|a|an)\b/g, ' ').replace(/,/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

/* ------------------------------------------------------------------ */
/* 2. Tokenizer and parser                                              */
/* ------------------------------------------------------------------ */

function tokenize(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      const m = src.slice(i).match(/^(\d+\.?\d*|\.\d+)/);
      if (!m) throw new MathError(`I couldn't read the number near "${src.slice(i, i + 6)}".`);
      out.push({ t: 'num', v: Number(m[1]) }); i += m[1].length; continue;
    }
    if (/[a-z]/i.test(ch)) {
      const m = src.slice(i).match(/^[a-z]+/i)[0].toLowerCase();
      // Split runs like "sinx" or "2pix" into known names, longest first.
      let j = 0;
      while (j < m.length) {
        const name = NAMES.find((n) => m.startsWith(n, j));
        if (!name) throw new MathError(`I don't know what "${m.slice(j)}" means here. I can graph expressions in x, like x^2 - 2x - 3 or sin(x).`);
        out.push(FUNCS[name] && name !== 'e' ? { t: 'fn', v: name } : { t: 'id', v: name });
        j += name.length;
      }
      i += m.length; continue;
    }
    if ('+-*/^()'.includes(ch)) { out.push({ t: 'op', v: ch }); i++; continue; }
    if (ch === '=') throw new MathError('Give me just one side, like "x^2 - 4", or say "y equals ...".');
    throw new MathError(`I don't know the symbol "${ch}".`);
  }
  return out;
}

/** Parse an expression string into a tree. Throws MathError with a friendly message. */
export function parse(src) {
  const toks = tokenize(String(src));
  if (!toks.length) throw new MathError("I didn't hear an expression to graph.");
  let pos = 0;
  const peek = () => toks[pos];
  const isOp = (v) => peek()?.t === 'op' && peek().v === v;
  const startsAtom = () => { const k = peek(); return k && (k.t === 'num' || k.t === 'id' || k.t === 'fn' || (k.t === 'op' && k.v === '(')); };

  function expr() {
    let node = term();
    while (isOp('+') || isOp('-')) { const op = toks[pos++].v; node = { type: 'bin', op, left: node, right: term() }; }
    return node;
  }
  function term() {
    let node = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) { const op = toks[pos++].v; node = { type: 'bin', op, left: node, right: unary() }; }
      else if (startsAtom()) node = { type: 'bin', op: '*', left: node, right: power(), implicit: true };
      else return node;
    }
  }
  function unary() {
    if (isOp('-')) { pos++; return { type: 'neg', arg: unary() }; }
    if (isOp('+')) { pos++; return unary(); }
    return power();
  }
  function power() {
    const base = call();
    if (isOp('^')) { pos++; return { type: 'bin', op: '^', left: base, right: unary() }; }
    return base;
  }
  function call() {
    const k = peek();
    if (k?.t !== 'fn') return atom();
    pos++;
    if (isOp('(')) return { type: 'call', fn: k.v, arg: atom() };
    if (!startsAtom()) throw new MathError(`What should I take the ${k.v} of?`);
    // "sin 2x" means sin(2x): take a run of implicitly multiplied factors.
    let arg = power();
    while (startsAtom() && peek().t !== 'fn') arg = { type: 'bin', op: '*', left: arg, right: power(), implicit: true };
    return { type: 'call', fn: k.v, arg };
  }
  function atom() {
    const k = toks[pos++];
    if (!k) throw new MathError('The expression ends too early. Is something missing at the end?');
    if (k.t === 'num') return { type: 'num', value: k.v };
    if (k.t === 'id') return k.v === 'x' ? { type: 'var' } : { type: 'const', name: k.v };
    if (k.t === 'op' && k.v === '(') {
      const inner = expr();
      if (!isOp(')')) throw new MathError('There is an opening parenthesis without a closing one.');
      pos++;
      return inner;
    }
    throw new MathError(`I didn't expect "${k.v}" there.`);
  }

  const tree = expr();
  if (pos < toks.length) throw new MathError(`I got confused at "${toks[pos].v}". Try saying it a different way.`);
  return tree;
}

/* ------------------------------------------------------------------ */
/* 3. Evaluate, transform, print                                        */
/* ------------------------------------------------------------------ */

/** Turn a tree into a fast JavaScript function of x. */
export function compile(node) {
  switch (node.type) {
    case 'num': { const v = node.value; return () => v; }
    case 'var': return (x) => x;
    case 'const': { const v = CONSTS[node.name]; return () => v; }
    case 'neg': { const a = compile(node.arg); return (x) => -a(x); }
    case 'call': { const f = FUNCS[node.fn], a = compile(node.arg); return (x) => f(a(x)); }
    case 'bin': {
      const l = compile(node.left), r = compile(node.right);
      switch (node.op) {
        case '+': return (x) => l(x) + r(x);
        case '-': return (x) => l(x) - r(x);
        case '*': return (x) => l(x) * r(x);
        case '/': return (x) => l(x) / r(x);
        case '^': return (x) => powReal(l(x), r(x));
      }
    }
  }
  throw new MathError('Unknown expression.');
}

/** Real-valued power: (-8)^(1/3) = -2 instead of NaN, as students expect. */
function powReal(a, b) {
  if (a < 0 && !Number.isInteger(b)) {
    const inv = 1 / b;
    if (Number.isInteger(Math.round(inv)) && Math.abs(inv - Math.round(inv)) < 1e-9 && Math.round(inv) % 2) return -Math.pow(-a, b);
  }
  return Math.pow(a, b);
}

/** Replace x with another tree (used for left/right shifts and stretches). */
export function substituteX(node, replacement) {
  if (node.type === 'var') return replacement;
  if (node.type === 'neg' || node.type === 'call') return { ...node, arg: substituteX(node.arg, replacement) };
  if (node.type === 'bin') return { ...node, left: substituteX(node.left, replacement), right: substituteX(node.right, replacement) };
  return node;
}

/** Tidy number formatting: 3, -1.5, 2.41 (at most `digits` decimals). */
export function fmt(n, digits = 2) {
  if (!Number.isFinite(n)) return n > 0 ? 'infinity' : n < 0 ? 'negative infinity' : 'undefined';
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  return String(Object.is(r, -0) ? 0 : r);
}

const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, neg: 3, '^': 4 };
const precOf = (n) => (n.type === 'bin' ? PREC[n.op] : n.type === 'neg' ? PREC.neg : 9);

/** Print a tree as compact math text: 2x^2 - 3x + 1, sqrt(x + 1). */
export function toText(node) {
  const wrap = (child, minPrec) => (precOf(child) < minPrec ? `(${toText(child)})` : toText(child));
  switch (node.type) {
    case 'num': return fmt(node.value, 4);
    case 'var': return 'x';
    case 'const': return node.name === 'pi' ? 'π' : 'e';
    case 'neg': return `-${wrap(node.arg, PREC.neg + 1)}`;
    case 'call': return `${node.fn}(${toText(node.arg)})`;
    case 'bin': {
      const { op, left, right } = node;
      if (op === '+' && right.type === 'num' && right.value < 0) return `${toText(left)} - ${fmt(-right.value, 4)}`;
      if (op === '+' && right.type === 'neg') return `${toText(left)} - ${wrap(right.arg, 2)}`;
      if (op === '+' || op === '-') return `${wrap(left, 1)} ${op} ${wrap(right, op === '-' ? 2 : 1)}`;
      if (op === '*') {
        const tight = left.type === 'num' && (right.type === 'var' || right.type === 'call' || right.type === 'const' || (right.type === 'bin' && right.op === '^'));
        return tight ? `${toText(left)}${wrap(right, 3)}` : `${wrap(left, 2)} * ${wrap(right, 3)}`;
      }
      if (op === '/') return `${wrap(left, 2)} / ${wrap(right, 3)}`;
      if (op === '^') return `${wrap(left, 5)}^${wrap(right, 5)}`;
    }
  }
  return '?';
}

const FN_SPEECH = { sqrt: 'the square root of', cbrt: 'the cube root of', abs: 'the absolute value of', sin: 'sine of', cos: 'cosine of', tan: 'tangent of', ln: 'the natural log of', log: 'log of', exp: 'e to the' };

/** Say a number aloud: -4 → "negative 4". */
export const speakNum = (n, digits = 2) => { const s = fmt(n, digits); return s.startsWith('-') ? `negative ${s.slice(1)}` : s; };

/** Read a tree aloud without visual notation: "x squared minus 2 x minus 3". */
export function toSpeech(node) {
  const simple = (n) => n.type === 'num' || n.type === 'var' || n.type === 'const' || (n.type === 'call');
  const q = (n) => (simple(n) || (n.type === 'bin' && n.op === '^') ? toSpeech(n) : `the quantity ${toSpeech(n)},`);
  switch (node.type) {
    case 'num': return speakNum(node.value, 4);
    case 'var': return 'x';
    case 'const': return node.name === 'pi' ? 'pi' : 'e';
    case 'neg': return `negative ${q(node.arg)}`;
    case 'call': return `${FN_SPEECH[node.fn]} ${simple(node.arg) ? toSpeech(node.arg) : `the quantity ${toSpeech(node.arg)}`}`;
    case 'bin': {
      const { op, left, right } = node;
      if (op === '+') return right.type === 'num' && right.value < 0 ? `${toSpeech(left)} minus ${fmt(-right.value, 4)}` : `${toSpeech(left)} plus ${toSpeech(right)}`;
      if (op === '-') return `${toSpeech(left)} minus ${right.type === 'bin' && (right.op === '+' || right.op === '-') ? `the quantity ${toSpeech(right)}` : toSpeech(right)}`;
      if (op === '*') return left.type === 'num' && !(right.type === 'num') ? `${toSpeech(left)} ${q(right)}` : `${q(left)} times ${q(right)}`;
      if (op === '/') return `${q(left)} over ${q(right)}`;
      if (op === '^') {
        if (right.type === 'num' && right.value === 2) return `${q(left)} squared`;
        if (right.type === 'num' && right.value === 3) return `${q(left)} cubed`;
        return `${q(left)} to the power of ${q(right)}`;
      }
    }
  }
  return 'something';
}

/* ------------------------------------------------------------------ */
/* Polynomials: detect, print, and read aloud cleanly                   */
/* ------------------------------------------------------------------ */

/** Snap values like 1.9999999997 to 2 and 0.33333333 to 1/3 (kept as a number). */
export function tidy(v) {
  if (Math.abs(v) < 1e-9) return 0;
  for (let d = 1; d <= 12; d++) { const n = Math.round(v * d); if (Math.abs(v * d - n) < 1e-7 * d) return n / d; }
  return v;
}

/**
 * If f is a polynomial of degree ≤ 4, return its coefficients [c0, c1, c2, …] (lowest power first), else null.
 * Method: fit through 5 points by solving a small linear system, then verify at 6 other points.
 */
export function polyCoeffs(f) {
  const xs = [-2, -1, 0, 1, 2];
  const ys = xs.map(f);
  if (ys.some((y) => !Number.isFinite(y))) return null;
  const A = xs.map((x, i) => [...[0, 1, 2, 3, 4].map((k) => x ** k), ys[i]]);
  for (let c = 0; c < 5; c++) { // Gaussian elimination with partial pivoting
    let p = c;
    for (let r = c + 1; r < 5; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 5; r++) {
      if (r === c) continue;
      const k = A[r][c] / A[c][c];
      for (let j = c; j <= 5; j++) A[r][j] -= k * A[c][j];
    }
  }
  const coeffs = A.map((row, i) => tidy(row[5] / row[i] || 0));
  const val = (x) => coeffs.reduce((s, c, k) => s + c * x ** k, 0);
  for (const x of [0.5, -1.5, 3, -3.7, 5.2, -6.1]) {
    const y = f(x);
    if (!Number.isFinite(y) || Math.abs(val(x) - y) > 1e-6 * (1 + Math.abs(y))) return null;
  }
  while (coeffs.length > 1 && coeffs[coeffs.length - 1] === 0) coeffs.pop();
  return coeffs;
}

/** A fraction [n, d] for values like 1/3 that have no short decimal; null for 0.5 or 0.25 (decimals read fine). */
const fracWord = (v) => {
  if (Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-9) return null;
  for (let d = 2; d <= 12; d++) { const n = Math.round(v * d); if (Math.abs(v * d - n) < 1e-9) return [n, d]; }
  return null;
};
const DEN = { 2: 'half', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth', 11: 'eleventh', 12: 'twelfth' };
const sayFrac = ([n, d]) => (n === 1 ? `one ${DEN[d]}` : `${n} ${DEN[d] === 'half' ? 'halves' : `${DEN[d]}s`}`);

/** 2x^2 - 3x + 1 */
export function polyToText(c) {
  const parts = [];
  for (let k = c.length - 1; k >= 0; k--) {
    const v = c[k];
    if (v === 0) continue;
    const mag = Math.abs(v), fr = Number.isInteger(mag) ? null : fracWord(mag);
    const num = fr ? `(${fr[0]}/${fr[1]})` : fmt(mag, 4);
    const body = k === 0 ? (fr ? `${fr[0]}/${fr[1]}` : fmt(mag, 4)) : `${mag === 1 ? '' : num}x${k > 1 ? `^${k}` : ''}`;
    parts.push(parts.length ? `${v < 0 ? '- ' : '+ '}${body}` : `${v < 0 ? '-' : ''}${body}`);
  }
  return parts.join(' ') || '0';
}

/** "2 x squared minus 3 x plus 1" */
export function polySpeech(c) {
  const pw = (k) => (k === 1 ? 'x' : k === 2 ? 'x squared' : k === 3 ? 'x cubed' : `x to the ${k}th`);
  const parts = [];
  for (let k = c.length - 1; k >= 0; k--) {
    const v = c[k];
    if (v === 0) continue;
    const mag = Math.abs(v), fr = Number.isInteger(mag) ? null : fracWord(mag);
    const num = fr ? sayFrac(fr) : fmt(mag, 4);
    const body = k === 0 ? num : `${mag === 1 ? '' : `${num} `}${pw(k)}`;
    parts.push(parts.length ? `${v < 0 ? 'minus' : 'plus'} ${body}` : `${v < 0 ? 'negative ' : ''}${body}`);
  }
  return parts.join(' ') || '0';
}

/** Make typed math readable by a speech synthesizer: "x^2 - 4 = 0" → "x squared minus 4 equals 0". */
export function speakable(text) {
  return String(text)
    .replace(/\^2\b/g, ' squared').replace(/\^3\b/g, ' cubed').replace(/\^\s*(-?[\w.]+)/g, ' to the power of $1')
    .replace(/(\d)\s*-\s*(?=[\dx(])/g, '$1 minus ').replace(/\s-\s/g, ' minus ').replace(/(^|[\s(=])-(?=[\dx])/g, '$1negative ')
    .replace(/\+/g, ' plus ').replace(/=/g, ' equals ').replace(/\*/g, ' times ').replace(/(\d)\s*\/\s*(\d)/g, '$1 over $2')
    .replace(/\s+/g, ' ').trim();
}

/** Read any expression text: parse → tree, function, text, speech, polynomial coefficients. */
export function readExpression(input) {
  const symbols = spokenToSymbols(input);
  const tree = parse(symbols);
  const fn = compile(tree);
  const poly = polyCoeffs(fn);
  return {
    tree, fn, poly,
    text: poly ? polyToText(poly) : toText(tree),
    speech: poly ? polySpeech(poly) : toSpeech(tree),
  };
}
