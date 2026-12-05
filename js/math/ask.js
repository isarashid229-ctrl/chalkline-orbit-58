// ask.js — answering open-ended math questions.
//
// The tutor shouldn't need magic words. Whatever math a student asks, this
// module tries, in order:
//   1. a calculation it can do exactly (solve an equation, distance between two
//      points, 15% of 80, GCF, area of a circle, derivative of a polynomial…)
//   2. an explanation of a math idea (concepts.js), matched forgivingly
// and returns what to say, what to write on the board, and what to offer next.
// Every number comes from the math engine, never a guess. Returns null when the
// text has no math in it, so the tutor can steer back to math.

import { readExpression, polyCoeffs, polyToText, speakable, spokenToSymbols, speakNum, fmt, MathError } from './expr.js';
import { quadraticInfo, slopeAt } from './analysis.js';
import { parseMathCommand } from './commands.js';
import { makeShape } from './geometry.js';
import { CONCEPTS } from './concepts.js';
import { tokens, phraseScore } from './fuzzy.js';
import { wordsToDigits, extractNumbers, gcd } from '../subjects/parse.js';

const S = (text) => speakable(text);
/** Read a board formula aloud: π, ², √ and friends in words. */
export const sayFormula = (f) => speakable(String(f).replace(/−/g, '-').replace(/π/g, ' pi ').replace(/²/g, '^2').replace(/³/g, '^3').replace(/√/g, ' square root of ').replace(/±/g, ' plus or minus ').replace(/⁴⁄₃/g, ' four thirds ').replace(/⅓/g, ' one third ').replace(/[₁]/g, ' 1').replace(/[₂]/g, ' 2').replace(/·/g, ' times ').replace(/≈/g, ' about ').replace(/[()]/g, ' ')).replace(/\s+/g, ' ').trim();
const nums = (t) => extractNumbers(t).map((n) => n.value);
const ints = (t) => nums(t).filter(Number.isInteger);
const lcm = (a, b) => Math.abs(a * b) / gcd(a, b);
const sayPt = (x, y) => `${speakNum(x)} comma ${speakNum(y)}`;

/** 0.75 → "3/4" when a simple fraction is exact. */
export function asFraction(v, maxDen = 1000) {
  if (!Number.isFinite(v) || Number.isInteger(v)) return null;
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = v;
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(b);
    [h1, h0] = [a * h1 + h0, h1]; [k1, k0] = [a * k1 + k0, k1];
    if (k1 > maxDen) return null;
    if (Math.abs(v - h1 / k1) < 1e-9) return { n: h1, d: k1 };
    b = 1 / (b - a);
  }
  return null;
}
const fracWords = (f) => `${f.n < 0 ? 'negative ' : ''}${Math.abs(f.n)} over ${f.d}`;
const valueSay = (v) => { const f = asFraction(v, 100); return f ? `${fracWords(f)}, which is about ${speakNum(v, 4)}` : speakNum(v, 4); };
const valueText = (v) => { const f = asFraction(v, 100); return f ? `${f.n}/${f.d} ≈ ${fmt(v, 4)}` : fmt(v, 4); };

/** √50 → { out: 5, in: 2 } */
export function simplifyRadical(n) {
  let out = 1, inside = n;
  for (let f = 2; f * f <= inside; f++) while (inside % (f * f) === 0) { out *= f; inside /= f * f; }
  return { out, in: inside };
}

export function primeFactors(n) {
  const out = [];
  for (let f = 2; f * f <= n; f++) while (n % f === 0) { out.push(f); n /= f; }
  if (n > 1) out.push(n);
  return out;
}

/* ------------------------------------------------------------------ */
/* Solving equations                                                    */
/* ------------------------------------------------------------------ */

const QUESTION_LEAD = /^\s*(?:(?:ok(?:ay)?|so|hey|um+|uh+|and|can you|could you|would you|please|help me|i need to|i want to|tell me|let'?s|now)\s*,?\s*)*(?:what(?:'s| is| are)|whats|how much is|calculate|compute|evaluate|work out|figure out|find|simplify|solve(?: for x)?|give me)?\s*/i;

function cleanEquation(text) {
  return ` ${text.toLowerCase()} `
    .replace(/\bis equal to\b|\bequals\b|\bis the same as\b/g, ' = ')
    .replace(/[?!]+/g, ' ')
    .replace(/\b(solve|find|what is|what's|whats|for x|the value of|value of|if|when|then|please)\b/g, ' ')
    .replace(/^\s*x\s*[,:]\s*/, ' ')
    .replace(/\s+/g, ' ').trim();
}

/** Real roots of f on [-200, 200], found by sign changes and bisection. */
function numericRoots(f) {
  const out = [];
  let px = -50, py = f(px);
  const step = 0.005;
  for (let x = -50 + step; x <= 50; x += step) {
    const y = f(x);
    if (Number.isFinite(py) && Number.isFinite(y)) {
      if (y === 0) out.push(x);
      else if (Math.sign(y) !== Math.sign(py) && py !== 0 && Math.abs(y - py) < 1e3) {
        let a = px, b = x, fa = py;
        for (let i = 0; i < 60; i++) { const m = (a + b) / 2, fm = f(m); if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m; }
        out.push((a + b) / 2);
      }
    }
    px = x; py = y;
    if (out.length > 60) break;
  }
  return out.filter((r, i) => i === 0 || Math.abs(r - out[i - 1]) > 1e-6).map((r) => Math.round(r * 1e9) / 1e9);
}

export function solveEquation(text) {
  const eq = cleanEquation(text);
  const parts = eq.split('=');
  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return null;
  if (/\by\b/.test(eq)) return null; // y = … is a graph, not an equation to solve
  let L, R;
  try { L = readExpression(parts[0]); R = readExpression(parts[1]); } catch { return null; }
  const usesX = (e) => JSON.stringify(e.tree).includes('"var"');
  if (!usesX(L) && !usesX(R)) return null;
  const f = (x) => L.fn(x) - R.fn(x);
  const shown = `${L.text} = ${R.text}`;
  const spoken = `${L.speech} equals ${R.speech}`;
  const diff = R.text === '0' ? L.text : L.text === '0' ? R.text : `(${L.text}) - (${R.text})`;
  const c = polyCoeffs(f);
  const deg = c ? c.length - 1 : -1;

  if (deg === 0 || (c && c.every((v) => v === 0))) {
    const always = Math.abs(c[0]) < 1e-9;
    return { title: 'Solving an equation', say: always ? `${spoken}. Both sides are always equal, so every x works.` : `${spoken}. When you simplify, the x's cancel and you're left with something false, so there's no solution.`, board: [shown, always ? 'true for every x' : 'no solution'] };
  }
  if (deg === 1) {
    const [b, a] = c, x = -b / a;
    const steps = [shown];
    let say = `Let's solve ${spoken}. `;
    // Simple "ax + b = c" shape: undo in reverse order.
    const Rc = polyCoeffs(R.fn), Lc = polyCoeffs(L.fn);
    if (Rc && Lc && Rc.length === 1 && Lc.length === 2 && Lc[0] !== 0) {
      const [k, m] = Lc, rhs = Rc[0];
      steps.push(`${fmt(m)}x = ${fmt(rhs - k)}`, `x = ${valueText(x)}`);
      say += `First ${k > 0 ? 'subtract' : 'add'} ${speakNum(Math.abs(k))} ${k > 0 ? 'from' : 'to'} both sides, which gives ${speakNum(m)} x equals ${speakNum(rhs - k)}. ${m === 1 ? '' : `Then divide both sides by ${speakNum(m)}. `}So x equals ${valueSay(x)}.`;
    } else {
      steps.push(`${polyToText(c)} = 0`, `x = ${valueText(x)}`);
      say += `Get all the x terms on one side and the numbers on the other. That gives ${S(polyToText(c))} equals 0. So x equals ${valueSay(x)}.`;
    }
    return { title: 'Solving an equation', say: `${say} Check: putting ${speakNum(x)} back in, both sides come out to ${speakNum(L.fn(x))}.`, board: steps, answer: [x], graph: diff };
  }
  if (deg === 2) {
    const q = quadraticInfo(c);
    const a = c[2], b = c[1], cc = c[0];
    const std = `${polyToText(c)} = 0`;
    let say = `${spoken}. Moving everything to one side gives ${S(polyToText(c))} equals 0, a quadratic. `;
    const board = [shown, std, `a = ${fmt(a)}, b = ${fmt(b)}, c = ${fmt(cc)}`, `b² − 4ac = ${fmt(q.disc)}`];
    if (q.disc < -1e-12) {
      say += `The discriminant, b squared minus 4 a c, is ${speakNum(q.disc)}, which is negative, so there are no real solutions. As a graph, the parabola never reaches the x-axis.`;
      board.push('no real solutions');
    } else if (Math.abs(q.disc) < 1e-12) {
      say += `The discriminant is 0, so there's exactly one solution: x equals ${valueSay(q.roots[0])}.`;
      board.push(`x = ${valueText(q.roots[0])}`);
    } else {
      const ints2 = q.roots.every((r) => Number.isInteger(Math.round(r * 1e9) / 1e9));
      say += ints2 && a === 1
        ? `Look for two numbers that multiply to ${speakNum(cc)} and add to ${speakNum(b)}: ${speakNum(-q.roots[0])} and ${speakNum(-q.roots[1])}. So x equals ${speakNum(q.roots[0])} or x equals ${speakNum(q.roots[1])}.`
        : `The discriminant is ${speakNum(q.disc)}, which is positive, so there are two solutions. The quadratic formula gives x equals ${speakNum(-b)} plus or minus the square root of ${speakNum(q.disc)}, all over ${speakNum(2 * a)}. That's about ${speakNum(q.roots[0])} and ${speakNum(q.roots[1])}.`;
      board.push(`x = (${fmt(-b)} ± √${fmt(q.disc)}) / ${fmt(2 * a)}`, `x ≈ ${q.roots.map((r) => fmt(r, 3)).join('  or  x ≈ ')}`);
    }
    return { title: 'Solving a quadratic', say, board, answer: q.roots, graph: diff };
  }
  const all = numericRoots(f);
  if (!all.length) return { title: 'Solving an equation', say: `${spoken}. I searched from x equals negative 50 to 50 and the two sides are never equal there, so there's no real solution in that range.`, board: [shown, 'no solution found'], graph: diff };
  // Lots of solutions (like sin x = 0.5): give the ones nearest zero and say the pattern continues.
  const many = all.length > 4;
  const roots = many ? [...all].sort((p, q) => Math.abs(p) - Math.abs(q)).slice(0, 4).sort((p, q) => p - q) : all;
  return { title: 'Solving an equation', say: `${spoken}. ${many ? 'There are many solutions. The ones closest to zero are' : roots.length === 1 ? 'There is one solution:' : `There are ${roots.length} solutions:`} x equals ${roots.map((r) => speakNum(r, 4)).join(', ')}${many ? ', and the pattern keeps repeating' : ''}. I found ${roots.length === 1 ? 'it' : 'them'} by narrowing in on where the two sides meet.`, board: [shown, ...roots.map((r) => `x ≈ ${fmt(r, 4)}`), ...(many ? ['…repeats'] : [])], answer: roots, graph: diff };
}

/* ------------------------------------------------------------------ */
/* Calculations                                                         */
/* ------------------------------------------------------------------ */

function points(text) {
  const n = nums(text);
  return n.length === 4 ? [[n[0], n[1]], [n[2], n[3]]] : null;
}

function twoPoints(t) {
  const p = points(t);
  if (!p) return null;
  const [[x1, y1], [x2, y2]] = p;
  const dx = x2 - x1, dy = y2 - y1;
  if (/\b(distance|how far|length of (the )?(segment|line))\b/.test(t)) {
    const d2 = dx * dx + dy * dy, d = Math.sqrt(d2), r = simplifyRadical(d2);
    const exact = Number.isInteger(d) ? `${d}` : r.out > 1 ? `${r.out} root ${r.in}` : `the square root of ${d2}`;
    return { title: 'Distance formula', topic: 'distance',
      say: `From ${sayPt(x1, y1)} to ${sayPt(x2, y2)}: the x's differ by ${speakNum(dx)} and the y's by ${speakNum(dy)}. Square them: ${speakNum(dx * dx)} plus ${speakNum(dy * dy)} is ${speakNum(d2)}. The distance is ${exact}${Number.isInteger(d) ? '' : `, about ${speakNum(d)}`}.`,
      board: ['d = √((x₂ − x₁)² + (y₂ − y₁)²)', `d = √(${fmt(dx)}² + ${fmt(dy)}²) = √${fmt(d2)}`, `d = ${Number.isInteger(d) ? d : `${r.out > 1 ? `${r.out}√${r.in}` : `√${d2}`} ≈ ${fmt(d)}`}`], answer: [d] };
  }
  if (/\b(midpoint|mid point|halfway|middle)\b/.test(t)) {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    return { title: 'Midpoint', topic: 'distance', say: `Average the x's: ${speakNum(x1)} plus ${speakNum(x2)}, over 2, is ${speakNum(mx)}. Average the y's: ${speakNum(y1)} plus ${speakNum(y2)}, over 2, is ${speakNum(my)}. The midpoint is ${sayPt(mx, my)}.`,
      board: ['M = ((x₁ + x₂)/2, (y₁ + y₂)/2)', `M = (${fmt(mx)}, ${fmt(my)})`], answer: [mx, my] };
  }
  if (/\b(slope|gradient|rate of change)\b/.test(t) && !/\bequation|line through\b/.test(t)) {
    if (dx === 0) return { title: 'Slope', topic: 'slope', say: `Both points have x equal to ${speakNum(x1)}, so the line is vertical and its slope is undefined. You can't divide by a run of zero.`, board: ['m = rise / run', 'run = 0 → undefined'] };
    const m = dy / dx;
    return { title: 'Slope', topic: 'slope', say: `Rise over run: the y's change by ${speakNum(dy)} and the x's by ${speakNum(dx)}, so the slope is ${valueSay(m)}. ${m > 0 ? 'It rises going right.' : m < 0 ? 'It falls going right.' : "It's flat."}`,
      board: ['m = (y₂ − y₁) / (x₂ − x₁)', `m = ${fmt(dy)} / ${fmt(dx)} = ${valueText(m)}`], answer: [m] };
  }
  if (/\b(equation|line (through|passing|that goes)|line between)\b/.test(t)) {
    if (dx === 0) return { title: 'Equation of a line', say: `Both points have x equal to ${speakNum(x1)}, so it's the vertical line x equals ${speakNum(x1)}.`, board: [`x = ${fmt(x1)}`] };
    const m = dy / dx, b = y1 - m * x1;
    const text = `y = ${fmt(m) === '1' ? '' : fmt(m) === '-1' ? '-' : fmt(m)}x ${b < 0 ? '-' : '+'} ${fmt(Math.abs(b))}`.replace(/ \+ 0$/, '');
    return { title: 'Equation of a line', topic: 'slope', graph: `${m}x + ${b}`, say: `First the slope: ${speakNum(dy)} over ${speakNum(dx)} is ${valueSay(m)}. Then plug in a point to find b: ${speakNum(y1)} equals ${speakNum(m)} times ${speakNum(x1)} plus b, so b is ${speakNum(b)}. The line is ${S(text.replace(/^y = /, 'y = '))}.`,
      board: [`m = ${valueText(m)}`, `b = ${fmt(b)}`, text], answer: [m, b] };
  }
  return null;
}

function percent(t) {
  let m = t.match(/(-?\d+(?:\.\d+)?)\s*(?:%|percent)\s*of\s*(-?\d+(?:\.\d+)?)/);
  if (m) { const p = +m[1], n = +m[2], v = (p / 100) * n; return { title: 'Percent of a number', topic: 'percent', say: `${speakNum(p)} percent is ${speakNum(p / 100, 4)} as a decimal. ${speakNum(p / 100, 4)} times ${speakNum(n)} is ${speakNum(v, 4)}.`, board: [`${p}% of ${n}`, `= ${p / 100} × ${n}`, `= ${fmt(v, 4)}`], answer: [v] }; }
  m = t.match(/(-?\d+(?:\.\d+)?)\s*is what (?:percent|%) of\s*(-?\d+(?:\.\d+)?)/) || t.match(/what (?:percent|%) of\s*(-?\d+(?:\.\d+)?)\s*is\s*(-?\d+(?:\.\d+)?)/);
  if (m) { const [part, whole] = /^what/.test(m[0]) ? [+m[2], +m[1]] : [+m[1], +m[2]]; const v = (part / whole) * 100; return { title: 'Finding a percent', topic: 'percent', say: `Divide the part by the whole: ${speakNum(part)} over ${speakNum(whole)} is ${speakNum(part / whole, 4)}. Times 100, that's ${speakNum(v, 3)} percent.`, board: [`${part} ÷ ${whole} = ${fmt(part / whole, 4)}`, `= ${fmt(v, 3)}%`], answer: [v] }; }
  return null;
}

function numberTheory(t) {
  const n = ints(t);
  if (/\b(gcf|gcd|hcf|greatest common (factor|divisor)|highest common factor)\b/.test(t) && n.length >= 2) {
    const g = n.reduce((a, b) => gcd(a, b));
    return { title: 'Greatest common factor', say: `The greatest common factor of ${n.join(' and ')} is ${g}. ${g === 1 ? "They don't share any factor except 1." : `Each one divides evenly by ${g}.`}`, board: [`GCF(${n.join(', ')}) = ${g}`], answer: [g] };
  }
  if (/\b(lcm|lcd|least common (multiple|denominator)|lowest common multiple)\b/.test(t) && n.length >= 2) {
    const l = n.reduce((a, b) => lcm(a, b));
    return { title: 'Least common multiple', topic: 'fractions', say: `The least common multiple of ${n.join(' and ')} is ${l}, the smallest number they all go into.`, board: [`LCM(${n.join(', ')}) = ${l}`], answer: [l] };
  }
  if (/\bprime factori[sz]ation|prime factors\b/.test(t) && n.length) {
    const f = primeFactors(Math.abs(n[0]));
    return { title: 'Prime factorization', say: `${n[0]} breaks down into ${f.join(' times ')}.`, board: [`${n[0]} = ${f.join(' × ')}`], answer: f };
  }
  if (/\bis\b.*\bprime\b/.test(t) && n.length === 1 && n[0] > 0) {
    const v = n[0], f = primeFactors(v);
    const prime = v > 1 && f.length === 1;
    return { title: 'Prime or not?', say: v === 1 ? '1 is not prime. A prime has exactly two factors, and 1 only has one.' : prime ? `Yes, ${v} is prime. Nothing divides it except 1 and itself.` : `No, ${v} isn't prime. It's ${f.join(' times ')}.`, board: [prime ? `${v} is prime` : `${v} = ${f.join(' × ')}`] };
  }
  if (/\b(factors of|list the factors|what are the factors)\b/.test(t) && n.length === 1 && n[0] > 0 && n[0] < 1e6) {
    const v = n[0], out = [];
    for (let i = 1; i <= v; i++) if (v % i === 0) out.push(i);
    return { title: 'Factors', say: `The factors of ${v} are ${out.join(', ')}.`, board: [`${v}: ${out.join(', ')}`], answer: out };
  }
  return null;
}

function statistics(t) {
  if (!/\b(mean|average|median|mode|range)\b/.test(t)) return null;
  const n = nums(t);
  if (n.length < 2) return null;
  const sorted = [...n].sort((a, b) => a - b), sum = n.reduce((a, b) => a + b, 0), mean = sum / n.length;
  const mid = sorted.length / 2, median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
  const counts = new Map(); for (const v of n) counts.set(v, (counts.get(v) || 0) + 1);
  const top = Math.max(...counts.values()), modes = [...counts].filter(([, c]) => c === top && top > 1).map(([v]) => v);
  const parts = [], board = [`data: ${sorted.join(', ')}`];
  if (/\b(mean|average)\b/.test(t)) { parts.push(`The mean is the sum, ${speakNum(sum)}, divided by ${n.length}, which is ${valueSay(mean)}.`); board.push(`mean = ${fmt(sum)} ÷ ${n.length} = ${fmt(mean, 3)}`); }
  if (/\bmedian\b/.test(t)) { parts.push(`In order, the middle value${sorted.length % 2 ? ' is' : 's average to'} ${speakNum(median)}, so that's the median.`); board.push(`median = ${fmt(median)}`); }
  if (/\bmode\b/.test(t)) { parts.push(modes.length ? `The mode is ${modes.map((v) => speakNum(v)).join(' and ')}, which appears ${top} times.` : 'No value repeats, so there is no mode.'); board.push(`mode = ${modes.length ? modes.join(', ') : 'none'}`); }
  if (/\brange\b/.test(t)) { parts.push(`The range is ${speakNum(sorted.at(-1))} minus ${speakNum(sorted[0])}, which is ${speakNum(sorted.at(-1) - sorted[0])}.`); board.push(`range = ${fmt(sorted.at(-1) - sorted[0])}`); }
  return { title: 'Statistics', say: parts.join(' '), board };
}

function measurement(t) {
  const what = (t.match(/\b(area|perimeter|circumference|volume|surface area|hypotenuse)\b/) || [])[1];
  if (!what) return null;
  const n = nums(t);
  if (what === 'hypotenuse' && n.length >= 2) {
    const c = Math.hypot(n[0], n[1]);
    return { title: 'Pythagorean theorem', topic: 'pythagorean', say: `Square the legs and add: ${speakNum(n[0] ** 2)} plus ${speakNum(n[1] ** 2)} is ${speakNum(n[0] ** 2 + n[1] ** 2)}. The square root of that is ${speakNum(c, 3)}.`, board: ['c = √(a² + b²)', `c = √(${n[0]}² + ${n[1]}²) = ${fmt(c, 3)}`], answer: [c] };
  }
  if (what === 'volume' || what === 'surface area') {
    const solid = (t.match(/\b(cube|sphere|ball|cylinder|cone|box|rectangular prism|prism)\b/) || [])[1];
    if (!solid || !n.length) return null;
    const r = n[0], h = n[1];
    const V = {
      cube: () => [n[0] ** 3, `V = s³ = ${n[0]}³`, 6 * n[0] ** 2, `SA = 6s²`],
      sphere: () => [(4 / 3) * Math.PI * r ** 3, `V = ⁴⁄₃πr³`, 4 * Math.PI * r * r, 'SA = 4πr²'],
      cylinder: () => h !== undefined && [Math.PI * r * r * h, 'V = πr²h', 2 * Math.PI * r * r + 2 * Math.PI * r * h, 'SA = 2πr² + 2πrh'],
      cone: () => h !== undefined && [(Math.PI * r * r * h) / 3, 'V = ⅓πr²h', null, ''],
      box: () => n.length >= 3 && [n[0] * n[1] * n[2], 'V = lwh', 2 * (n[0] * n[1] + n[0] * n[2] + n[1] * n[2]), 'SA = 2(lw + lh + wh)'],
    };
    const key = solid === 'ball' ? 'sphere' : /prism|box/.test(solid) ? 'box' : solid;
    const res = V[key]?.();
    if (!res) return null;
    const [vol, vf, sa, sf] = res;
    if (what === 'surface area' && sa !== null) return { title: `Surface area of a ${solid}`, say: `The surface area is about ${speakNum(sa, 3)} square units.`, board: [sf, `SA ≈ ${fmt(sa, 3)}`], answer: [sa] };
    return { title: `Volume of a ${solid}`, say: `Using ${sayFormula(vf)}, the volume is about ${speakNum(vol, 3)} cubic units.`, board: [vf, `V ≈ ${fmt(vol, 3)}`], answer: [vol] };
  }
  // Flat shapes: reuse the shape builder ("area of a circle with radius 3", "perimeter of a 5 by 3 rectangle").
  const rest = t.replace(/^.*?\b(area|perimeter|circumference)\b( of)?/, '');
  const cmd = parseMathCommand(`draw ${rest}`);
  if (cmd?.type !== 'shape' || cmd.defaulted) return null;
  let s;
  try { s = makeShape(cmd.spec); } catch (e) { return { title: 'Shapes', say: e.message, board: [] }; }
  const isCircle = s.type === 'circle';
  if (what === 'area') return { title: `Area of a ${s.type}`, topic: 'shape-explore', shape: cmd.spec, say: `The area of this ${s.name || s.type} is ${speakNum(s.area, 3)} square units.${isCircle ? ' That is pi times the radius squared.' : ''}`, board: [`A = ${fmt(s.area, 3)}`], answer: [s.area] };
  return { title: `Perimeter of a ${s.type}`, topic: 'shape-explore', shape: cmd.spec, say: `The ${isCircle ? 'circumference' : 'perimeter'} is ${speakNum(s.perimeter, 3)} units.${isCircle ? ' That is 2 pi times the radius.' : ''}`, board: [`P = ${fmt(s.perimeter, 3)}`], answer: [s.perimeter] };
}

function calculus(t) {
  const m = t.match(/\b(derivative|differentiate|integral|integrate|antiderivative)\b(?: of)?\s+(.+?)(?:\s+(?:at|when) x\s*(?:=|equals|is)\s*(-?[\d.]+))?(?:\s+from\s+(-?[\d.]+)\s+to\s+(-?[\d.]+))?\s*$/);
  if (!m) return null;
  let e;
  try { e = readExpression(m[2].replace(/\b(with respect to x|dx|d x)\b/g, '')); } catch { return null; }
  const c = polyCoeffs(e.fn);
  if (/deriv|differ/.test(m[1])) {
    if (m[3] !== undefined) { const x = +m[3], v = slopeAt(e.fn, x, c); return { title: 'Derivative at a point', topic: 'derivatives', graph: e.text, say: `The slope of ${e.speech} at x equals ${speakNum(x)} is ${speakNum(v, 4)}.`, board: [`f(x) = ${e.text}`, `f′(${fmt(x)}) = ${fmt(v, 4)}`], answer: [v] }; }
    if (!c) return { title: 'Derivatives', topic: 'derivatives', graph: e.text, say: `I can find the exact derivative of a polynomial. For ${e.speech}, tell me a point, like "derivative of ${e.speech} at x equals 1", and I'll give you the slope there.`, board: [`f(x) = ${e.text}`] };
    const d = c.slice(1).map((v, i) => v * (i + 1));
    const dt = d.length ? polyToText(d) : '0';
    return { title: 'Derivative', topic: 'derivatives', graph: e.text, say: `Using the power rule on each term, the derivative of ${e.speech} is ${S(dt)}.`, board: [`f(x) = ${e.text}`, `f′(x) = ${dt}`] };
  }
  if (m[4] !== undefined) {
    const a = +m[4], b = +m[5], N = 2000, h = (b - a) / N;
    let s = e.fn(a) + e.fn(b);
    for (let i = 1; i < N; i++) s += (i % 2 ? 4 : 2) * e.fn(a + i * h);
    const v = (s * h) / 3;
    return { title: 'Definite integral', topic: 'integrals', graph: e.text, say: `The integral of ${e.speech} from ${speakNum(a)} to ${speakNum(b)} is ${valueSay(Math.round(v * 1e6) / 1e6)}. That's the signed area between the curve and the x-axis.`, board: [`∫ from ${fmt(a)} to ${fmt(b)} of ${e.text} dx`, `≈ ${fmt(v, 4)}`], answer: [v] };
  }
  if (!c) return { title: 'Integrals', topic: 'integrals', say: `I can integrate polynomials exactly. For ${e.speech}, give me limits, like "integral of ${e.speech} from 0 to 2", and I'll find the area.`, board: [e.text] };
  const terms = c.map((v, i) => [v / (i + 1), i + 1]).filter(([v]) => v !== 0);
  const it = [...terms].reverse().map(([v, p], i) => { const f = asFraction(v, 50); const coefText = f ? `(${Math.abs(f.n)}/${f.d})` : fmt(Math.abs(v)); return `${i === 0 ? (v < 0 ? '-' : '') : v < 0 ? ' - ' : ' + '}${coefText === '1' ? '' : coefText}x${p > 1 ? `^${p}` : ''}`; }).join('');
  const POW = { 1: 'x', 2: 'x squared', 3: 'x cubed' };
  const itSay = [...terms].reverse().map(([v, p], i) => { const f = asFraction(Math.abs(v), 50); const k = f ? `${f.n === 1 ? "one" : f.n} ${f.d === 2 ? 'half' : f.d === 3 ? 'third' : f.d === 4 ? 'fourth' : `over ${f.d}`}${f.n > 1 && f.d <= 4 ? 's' : ''} of` : Math.abs(v) === 1 ? '' : speakNum(Math.abs(v)); return `${i === 0 ? (v < 0 ? 'negative ' : '') : v < 0 ? ' minus ' : ' plus '}${k} ${POW[p] || `x to the ${p}`}`.replace(/\s+/g, ' '); }).join('');
  return { title: 'Integral', topic: 'integrals', say: `Using the power rule backwards, add 1 to each power and divide by the new power. The integral of ${e.speech} is ${itSay.trim()}, plus a constant C.`, board: [`∫ (${e.text}) dx`, `= ${it} + C`] };
}

function arithmetic(t) {
  // "x^2 + 1 when x = 3" → substitute
  let m = t.match(/^(.*?)\s*(?:when|if|at|for)\s+x\s*(?:=|equals|is)\s*(-?[\d./]+)\s*$/);
  let expr = (m ? m[1] : t).replace(QUESTION_LEAD, '').replace(/[?]/g, '').replace(/\b(equal|equals|is)\s*$/, '').trim();
  if (!expr || !/\d|\bpi\b|\bsqrt|root\b/.test(expr)) return null;
  if (/[a-wyz]{3,}/.test(expr.replace(/\b(sqrt|square|root|of|the|times|plus|minus|divided|by|over|squared|cubed|power|to|sin|sine|cos|cosine|tan|tangent|log|ln|pi|negative|point|abs|absolute|value|and|percent|raised|multiplied|half|halves|third|thirds|fourths?|quarters?|fifths?|sixths?|sevenths?|eighths?|ninths?|tenths?|cube|natural|quantity|all|parenthesis|open|close|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)\b/g, ''))) return null;
  let e;
  try { e = readExpression(expr); } catch { return null; }
  const usesX = JSON.stringify(e.tree).includes('"var"');
  if (usesX && !m) return null;
  const x = m ? (m[2].includes('/') ? Number(m[2].split('/')[0]) / Number(m[2].split('/')[1]) : Number(m[2])) : 0;
  const v = e.fn(x);
  if (!Number.isFinite(v)) return { title: 'Calculation', say: `${e.speech} isn't defined${m ? ` at x equals ${speakNum(x)}` : ''}.`, board: [e.text, 'undefined'] };
  // √n that isn't a perfect square: also give the simplified radical.
  const rad = expr.match(/^(?:the )?(?:square root of|sqrt)\s*\(?\s*(\d+)\s*\)?$/);
  if (rad) { const r = simplifyRadical(+rad[1]); if (r.in > 1 && r.out > 1) return { title: 'Square root', topic: 'exponents', say: `The square root of ${rad[1]} simplifies to ${r.out} root ${r.in}, about ${speakNum(v, 4)}. That's because ${rad[1]} is ${r.out * r.out} times ${r.in}, and the square root of ${r.out * r.out} is ${r.out}.`, board: [`√${rad[1]} = √(${r.out * r.out}·${r.in}) = ${r.out}√${r.in}`, `≈ ${fmt(v, 4)}`], answer: [v] }; }
  const f = asFraction(v, 1000);
  const asked = (() => { try { return speakable(spokenToSymbols(expr)); } catch { return e.speech; } })();
  return { title: 'Calculation', say: `${m ? `With x equal to ${speakNum(x)}, ` : ''}${asked} is ${f && f.d <= 100 ? `${fracWords(f)}, or about ${speakNum(v, 4)}` : speakNum(v, 6)}.`, board: [m ? `${e.text}, x = ${fmt(x)}` : spokenToSymbols(expr), `= ${f && f.d <= 100 ? `${f.n}/${f.d} ≈ ` : ''}${fmt(v, 6)}`], answer: [v] };
}

/* ------------------------------------------------------------------ */
/* Concepts                                                             */
/* ------------------------------------------------------------------ */

export function findConcept(text) {
  const tk = tokens(text);
  tk.push(...tk.slice(1).map((w, i) => tk[i] + w)); // "mid point" also matches "midpoint"
  let best = null, bestScore = 0, matched = null;
  for (const c of CONCEPTS) for (const name of c.names) {
    const s = phraseScore(tk, name);
    if (s > bestScore) { best = c; bestScore = s; matched = name; }
  }
  return best ? { ...best, matched } : null;
}

/* ------------------------------------------------------------------ */
/* Entry point                                                          */
/* ------------------------------------------------------------------ */

const MATH_WORDS = /\b(math|number|equation|solve|graph|plot|function|fraction|decimal|percent|algebra|geometry|calculus|triangle|circle|square|angle|area|perimeter|volume|slope|line|point|x|y|sum|product|quotient|difference|factor|multiply|divide|add|subtract|plus|minus|times|over|root|power|exponent|formula|theorem|proof|shape|polygon|derivative|integral|limit|probability|statistics|mean|median|average|ratio|proportion|integer|prime|variable|expression|coordinate|parabola|quadratic|linear|inequality|trig|sine|cosine|tangent|log)\b/;

/** Does this text seem to be about math at all? */
export function soundsLikeMath(text) {
  const t = wordsToDigits(text.toLowerCase());
  return /\d/.test(t) || /[=+*/^√π²]/.test(t) || MATH_WORDS.test(t) || !!findConcept(text);
}

/**
 * Try to answer a math question. Returns
 *   { kind: 'answer', title, say, board: [lines], graph?, shape?, topic?, answer? }
 *   { kind: 'concept', concept }
 * or null.
 */
export function answerMath(raw) {
  const t = ` ${wordsToDigits(raw.toLowerCase()).replace(/[“”"]/g, ' ').replace(/\s+/g, ' ')} `.replace(/(\d),(\d{3})\b/g, '$1$2').trim();
  for (const fn of [twoPoints, percent, numberTheory, statistics, measurement, calculus]) {
    const r = fn(t);
    if (r) return { kind: 'answer', ...r };
  }
  if (/\b(when|if|at|for)\s+x\s*(=|equals|is)\s*-?[\d.]/.test(t)) { const r = arithmetic(t); if (r) return { kind: 'answer', ...r }; }
  if (/=|\bequals\b|\bis equal to\b/.test(t)) { const r = solveEquation(raw.replace(/(\d),(\d{3})\b/g, '$1$2')); if (r) return { kind: 'answer', ...r }; }
  const r = arithmetic(t);
  if (r) return { kind: 'answer', ...r };
  const c = findConcept(raw);
  if (c) return { kind: 'concept', concept: c };
  return null;
}

export { MathError };
