// objects.js — the shared, structured representation of math on the board.
//
// A graph or a shape is stored ONCE, as data. Everything else reads from it:
//   • the whiteboard draws it,
//   • GraphSense turns it into sound and keyboard navigation,
//   • the tutor talks about it and checks answers against it,
//   • the haptics module pulses on its features.
// Because they all read the same object, the visual and non-visual views can
// never disagree.

import { readExpression, parse, compile, polyCoeffs, polyToText, polySpeech, toText, toSpeech, substituteX, fmt, speakNum, MathError } from './expr.js';
import { analyze, chooseView, slopeAt, speakPoint } from './analysis.js';

export const FN_COLORS = ['#2563eb', '#dc2626', '#059669', '#7c3aed', '#ea580c'];
const FN_NAMES = ['f', 'g', 'h', 'p', 'q'];

let nextId = 1;

/** Build a function object from what the student typed or said. Throws MathError if it can't be read. */
export function createFunction(input, { name = 'f', color = FN_COLORS[0], view } = {}) {
  const r = readExpression(input);
  return finishFunction({ id: `fn${nextId++}`, kind: 'function', name, color, source: String(input) }, r.tree, view);
}

/**
 * Compute everything about a function from its tree.
 * standardize: after a change (shift, stretch…) rewrite polynomials in standard form,
 * e.g. (x - 2)^2 + 1 → x^2 - 4x + 5. A student's own typed form is kept otherwise.
 */
function finishFunction(base, tree, view, { standardize = false } = {}) {
  const fn = compile(tree);
  const poly = polyCoeffs(fn);
  const cleanTree = poly && standardize ? parse(polyToText(poly)) : tree;
  const v = view || chooseView(fn, poly);
  const obj = {
    ...base, tree: cleanTree, fn, poly,
    text: poly && standardize ? polyToText(poly) : toText(tree),
    speech: poly && standardize ? polySpeech(poly) : toSpeech(tree),
    standard: poly ? { text: polyToText(poly), speech: polySpeech(poly) } : null,
    view: v,
  };
  obj.analysis = analyze(fn, poly, v);
  obj.view = { ...v, ...obj.analysis.yRange };
  obj.family = family(obj);
  return obj;
}

/** What kind of graph this is, in words. */
function family(o) {
  const deg = o.poly ? o.poly.length - 1 : null;
  if (deg === 0) return 'horizontal line';
  if (deg === 1) return 'line';
  if (deg === 2) return 'parabola';
  if (deg === 3) return 'cubic curve';
  if (deg === 4) return 'fourth-degree curve';
  if (o.analysis.ends.left === 'keeps waving') return 'wave';
  if (o.analysis.points.some((p) => p.kind === 'asymptote')) return 'curve with a break';
  return 'curve';
}

/* ------------------------------------------------------------------ */
/* Changing a function: every change returns a NEW object               */
/* ------------------------------------------------------------------ */

const num = (v) => ({ type: 'num', value: v });
const x = { type: 'var' };

export function transform(o, op) {
  let tree = o.tree;
  switch (op.type) {
    case 'shift':
      if (op.dx) tree = substituteX(tree, { type: 'bin', op: '-', left: x, right: num(op.dx) });
      if (op.dy) tree = { type: 'bin', op: '+', left: tree, right: num(op.dy) };
      break;
    case 'stretch': tree = { type: 'bin', op: '*', left: num(op.k), right: tree }; break;
    case 'hstretch': tree = substituteX(tree, { type: 'bin', op: '/', left: x, right: num(op.k) }); break;
    case 'flip': tree = op.axis === 'y' ? substituteX(tree, { type: 'neg', arg: x }) : { type: 'neg', arg: tree }; break;
    case 'coef': {
      if (!o.poly) throw new MathError('I can only change coefficients of polynomials, like a x squared plus b x plus c.');
      const c = [...o.poly];
      const deg = c.length - 1;
      const idx = { a: deg, b: deg === 2 ? 1 : 0, c: 0, m: 1 }[op.name];
      if (idx === undefined || (op.name === 'c' && deg < 2) || (op.name === 'm' && deg !== 1)) throw new MathError(`This function doesn't have a coefficient called ${op.name}.`);
      while (c.length <= idx) c.push(0);
      c[idx] = op.value;
      tree = parse(polyToText(c));
      break;
    }
    case 'vertex': {
      const q = o.analysis.quad;
      if (!q) throw new MathError('Only parabolas have a vertex I can move.');
      tree = parse(polyToText([q.a * op.h * op.h + op.k, -2 * q.a * op.h, q.a]));
      break;
    }
    default: throw new MathError('I don\'t know that change.');
  }
  return finishFunction({ ...o, source: toText(tree) }, tree, undefined, { standardize: true });
}

/** Explain in words what changed between two versions of a function. */
export function describeChange(before, after) {
  const out = [];
  const qb = before.analysis.quad, qa = after.analysis.quad;
  if (qb && qa) {
    if (qb.h !== qa.h || qb.k !== qa.k) out.push(`The vertex moved from ${speakPoint(qb.h, qb.k)} to ${speakPoint(qa.h, qa.k)}`);
    if (Math.sign(qb.a) !== Math.sign(qa.a)) out.push(`It now opens ${qa.opens} instead of ${qb.opens}`);
    else if (Math.abs(qa.a) > Math.abs(qb.a)) out.push('It got narrower and steeper, because the number in front of x squared got bigger');
    else if (Math.abs(qa.a) < Math.abs(qb.a)) out.push('It got wider and flatter, because the number in front of x squared got smaller');
  }
  const roots = (o) => o.analysis.points.filter((p) => p.kind === 'root').map((p) => p.x);
  const rb = roots(before), ra = roots(after);
  if (rb.join() !== ra.join()) out.push(ra.length ? `It now crosses the x-axis at ${listNums(ra)}` : 'It no longer crosses the x-axis at all');
  const yb = before.analysis.points.find((p) => p.kind === 'y-intercept'), ya = after.analysis.points.find((p) => p.kind === 'y-intercept');
  if (yb && ya && yb.y !== ya.y) out.push(`The y-intercept went from ${speakNum(yb.y)} to ${speakNum(ya.y)}`);
  if (before.poly?.length === 2 && after.poly?.length === 2 && before.poly[1] !== after.poly[1]) out.push(`The slope went from ${speakNum(before.poly[1])} to ${speakNum(after.poly[1])}`);
  return out.length ? `${out.join('. ')}.` : 'The shape stayed the same in this window.';
}

export const listNums = (xs) => (xs.length === 1 ? speakNum(xs[0]) : `${xs.slice(0, -1).map((v) => speakNum(v)).join(', ')} and ${speakNum(xs[xs.length - 1])}`);

/* ------------------------------------------------------------------ */
/* Describing a function without relying on sight                       */
/* ------------------------------------------------------------------ */

/**
 * level: 'brief' | 'standard' | 'detailed'. Each level adds information; none
 * uses visual references like "look here". Returns an array of sentences.
 */
export function describeFunction(o, level = 'standard') {
  const a = o.analysis, s = [];
  const roots = a.points.filter((p) => p.kind === 'root');
  const yint = a.points.find((p) => p.kind === 'y-intercept');
  const turns = a.points.filter((p) => p.kind === 'min' || p.kind === 'max');
  const breaks = a.points.filter((p) => ['asymptote', 'jump', 'hole'].includes(p.kind));
  const q = a.quad;

  s.push(`${cap(o.name)} of x equals ${o.speech}. It's a ${o.family}${q ? ` that opens ${q.opens}` : ''}.`);
  if (o.standard && o.standard.text !== o.text && level !== 'brief') s.push(`In standard form, that's ${o.standard.speech}.`);
  if (o.poly?.length === 2) s.push(`Its slope is ${speakNum(o.poly[1])}: for every 1 step right, it goes ${o.poly[1] >= 0 ? 'up' : 'down'} ${fmt(Math.abs(o.poly[1]))}.`);
  if (q) s.push(`The vertex, its ${q.a > 0 ? 'lowest' : 'highest'} point, is at ${speakPoint(q.h, q.k)}.`);
  else if (turns.length && turns.length <= 4) s.push(`It turns around ${turns.length === 1 ? 'once' : `${turns.length} times`}: ${turns.map((t) => `a ${t.kind === 'min' ? 'low point' : 'high point'} at ${speakPoint(t.x, t.y)}`).join('; ')}.`);
  else if (turns.length > 4) s.push(`It turns around ${turns.length} times in this window, between heights ${speakNum(Math.min(...turns.map((t) => t.y)))} and ${speakNum(Math.max(...turns.map((t) => t.y)))}.`);
  if (roots.length && roots.length <= 4) s.push(`It ${roots.some((r) => r.touch) && roots.length === 1 ? 'touches' : 'crosses'} the x-axis at x equals ${listNums(roots.map((r) => r.x))}.`);
  else if (roots.length > 4) s.push(`It crosses the x-axis ${roots.length} times in this window.`);
  else s.push('It never crosses the x-axis in this window.');
  if (yint) s.push(`It crosses the y-axis at ${speakNum(yint.y)}.`);
  for (const b of breaks.slice(0, 3)) s.push(b.kind === 'asymptote' ? `It has a vertical asymptote at x equals ${speakNum(b.x)}: the graph shoots off toward infinity there and never touches that line.` : b.kind === 'hole' ? `It has a hole at ${speakPoint(b.x, b.y)}: one missing point.` : `It jumps at x equals ${speakNum(b.x)}.`);
  for (const u of a.undefinedIntervals) s.push(`It isn't defined from x equals ${speakNum(u.from)} to ${speakNum(u.to)}, so you'll hear silence there.`);
  if (level === 'brief') return s;

  s.push(travel(o));
  s.push(`I'm showing x from ${speakNum(o.view.xmin)} to ${speakNum(o.view.xmax)}, and y from about ${speakNum(o.view.ymin, 0)} to ${speakNum(o.view.ymax, 0)}.`);
  if (level === 'standard') return s;

  if (q) s.push(`Its axis of symmetry is the vertical line x equals ${speakNum(q.h)}: the left half is a mirror image of the right half.`);
  else if (a.symmetry === 'even') s.push('It is symmetric: the left half mirrors the right half across the y-axis.');
  else if (a.symmetry === 'odd') s.push('It has rotational symmetry: the left half is the right half turned upside down.');
  const endWord = (e) => ({ rises: 'keeps rising', falls: 'keeps falling', 'levels off': 'levels off, getting flatter', 'keeps waving': 'keeps waving up and down', undefined: 'is undefined' }[e]);
  s.push(`Far to the left it ${endWord(a.ends.left)}; far to the right it ${endWord(a.ends.right)}.`);
  if (q) s.push(`Its equation in vertex form is y equals ${fmt(q.a) === '1' ? '' : `${speakNum(q.a)} times `}the quantity x ${q.h >= 0 ? 'minus' : 'plus'} ${fmt(Math.abs(q.h))}, squared, ${q.k >= 0 ? 'plus' : 'minus'} ${fmt(Math.abs(q.k))}.`);
  return s;
}

/** Walk left to right and say whether the graph rises or falls in each stretch. */
export function travel(o) {
  const { xmin, xmax } = o.view;
  const cuts = [xmin, ...o.analysis.points.filter((p) => ['min', 'max', 'asymptote', 'jump'].includes(p.kind)).map((p) => p.x), xmax];
  const parts = [];
  for (let i = 0; i < cuts.length - 1 && parts.length < 6; i++) {
    const m = (cuts[i] + cuts[i + 1]) / 2;
    const d = slopeAt(o.fn, m, o.poly);
    if (!Number.isFinite(o.fn(m))) continue;
    const dir = Math.abs(d) < 1e-9 ? 'stays level' : d > 0 ? 'rises' : 'falls';
    const until = i < cuts.length - 2 ? ` until x equals ${speakNum(cuts[i + 1])}` : ' to the right edge';
    if (!parts.length || !parts[parts.length - 1].startsWith(dir)) parts.push(`${dir}${until}`);
  }
  if (!parts.length) return '';
  return `Reading from left to right, it ${parts.join(', then ')}.`;
}

/** Explain why the slope changes, using real slopes computed from this function. */
export function explainSlope(o, level = 'standard') {
  const q = o.analysis.quad;
  if (o.poly?.length === 2) return [`This is a line, so its slope never changes: it's ${speakNum(o.poly[1])} everywhere. Every step right changes y by the same amount.`];
  const xs = q ? [q.h - 2, q.h - 1, q.h, q.h + 1, q.h + 2] : pickSamplePoints(o);
  const slopes = xs.map((x) => [x, slopeAt(o.fn, x, o.poly)]).filter(([, d]) => Number.isFinite(d));
  const out = [`Here are the slopes at a few points, from left to right: ${slopes.map(([x, d]) => `at x equals ${speakNum(x)}, the slope is ${speakNum(d)}`).join('; ')}.`];
  if (q) {
    out.push(`On the ${q.a > 0 ? 'left side the slope is negative, so the graph falls' : 'left side the slope is positive, so the graph rises'}. At the vertex, x equals ${speakNum(q.h)}, the slope is exactly 0: the graph is flat for an instant. Past the vertex the slope ${q.a > 0 ? 'turns positive and the graph rises' : 'turns negative and the graph falls'}.`);
    if (level !== 'brief') out.push(`The slope changes by the same amount for every step: ${speakNum(2 * q.a)} per unit of x. That number is 2 times a, the number in front of x squared. A steady change in slope is exactly what makes a parabola curve smoothly instead of being a straight line.`);
    if (level === 'detailed') out.push(`In calculus terms, the slope of ${o.speech} is given by its derivative, ${speakNum(2 * q.a)} x ${q.b >= 0 ? 'plus' : 'minus'} ${fmt(Math.abs(q.b))}. Setting that equal to zero gives x equals ${speakNum(q.h)}, the vertex.`);
    out.push('As you move with the arrow keys, listen: the pitch changes slowly near the vertex and faster further away. That speed of change is the slope.');
  } else {
    out.push('Where the slope is positive the graph rises, where it is negative it falls, and where it is zero the graph turns around. Listen for how fast the pitch changes: fast change means a steep slope.');
  }
  return out;
}

function pickSamplePoints(o) {
  const { xmin, xmax } = o.view;
  return [0.15, 0.35, 0.5, 0.65, 0.85].map((t) => Math.round((xmin + t * (xmax - xmin)) * 2) / 2);
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ------------------------------------------------------------------ */
/* The scene: every object on the board, plus where the cursor is       */
/* ------------------------------------------------------------------ */

export class Scene extends EventTarget {
  constructor() {
    super();
    this.objects = [];
    this.activeId = null;
  }

  get active() { return this.objects.find((o) => o.id === this.activeId) || null; }
  get functions() { return this.objects.filter((o) => o.kind === 'function'); }
  byName(name) { return this.objects.find((o) => o.name.toLowerCase() === String(name).toLowerCase()); }

  emit(reason, obj) { this.dispatchEvent(new CustomEvent('change', { detail: { reason, object: obj } })); }

  /** Graph a function. With keep = true it's added next to the others (for comparing). */
  graph(input, { keep = false } = {}) {
    if (!keep) this.objects = this.objects.filter((o) => o.kind !== 'function');
    if (this.objects.some((o) => o.kind === 'shape')) this.objects = this.objects.filter((o) => o.kind !== 'shape');
    const used = this.functions.map((f) => f.name);
    const name = FN_NAMES.find((n) => !used.includes(n)) || `f${this.objects.length + 1}`;
    const first = this.functions[0];
    const obj = createFunction(input, { name, color: FN_COLORS[this.functions.length % FN_COLORS.length], view: keep && first ? { xmin: first.view.xmin, xmax: first.view.xmax } : undefined });
    obj.cursorX = defaultCursor(obj);
    this.objects.push(obj);
    if (keep && first) this.unifyView();
    this.activeId = obj.id;
    this.emit('add', obj);
    return obj;
  }

  /** Several functions share one window so their heights can be compared by ear. */
  unifyView() {
    const fns = this.functions;
    const xmin = Math.min(...fns.map((f) => f.view.xmin)), xmax = Math.max(...fns.map((f) => f.view.xmax));
    const ymin = Math.min(...fns.map((f) => f.analysis.yRange.ymin)), ymax = Math.max(...fns.map((f) => f.analysis.yRange.ymax));
    for (const f of fns) f.view = { xmin, xmax, ymin, ymax };
  }

  addShape(shape) {
    this.objects = this.objects.filter((o) => o.kind !== 'function' && o.kind !== 'shape');
    shape.cursor = 0;
    this.objects.push(shape);
    this.activeId = shape.id;
    this.emit('add', shape);
    return shape;
  }

  /** Swap an object for a changed version, keeping its name, color, and cursor. */
  replace(oldObj, newObj, reason = 'update') {
    const i = this.objects.findIndex((o) => o.id === oldObj.id);
    if (i < 0) return null;
    newObj.id = oldObj.id; newObj.name = oldObj.name; newObj.color = oldObj.color;
    if (newObj.kind === 'function') newObj.cursorX = clamp(oldObj.cursorX ?? 0, newObj.view.xmin, newObj.view.xmax);
    else newObj.cursor = Math.min(oldObj.cursor ?? 0, (newObj.parts?.length ?? 1) - 1);
    this.objects[i] = newObj;
    if (this.functions.length > 1 && newObj.kind === 'function') this.unifyView();
    this.emit(reason, newObj);
    return newObj;
  }

  setView(obj, view) {
    const updated = finishFunction({ ...obj }, obj.tree, view);
    return this.replace(obj, updated, 'view');
  }

  remove(obj) {
    this.objects = this.objects.filter((o) => o.id !== obj.id);
    if (this.activeId === obj.id) this.activeId = this.objects[0]?.id ?? null;
    this.emit('remove', obj);
  }

  clear() { this.objects = []; this.activeId = null; this.emit('clear', null); }

  select(obj) { if (obj) { this.activeId = obj.id; this.emit('select', obj); } }

  cycle(dir = 1) {
    if (this.objects.length < 2) return this.active;
    const i = this.objects.findIndex((o) => o.id === this.activeId);
    const next = this.objects[(i + dir + this.objects.length) % this.objects.length];
    this.select(next);
    return next;
  }
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function defaultCursor(o) {
  const { xmin, xmax } = o.view;
  return clamp(Math.round(xmin), xmin, xmax);
}

export { slopeAt };
