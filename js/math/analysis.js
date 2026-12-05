// analysis.js — Chalkline's math engine, part 2: finding the features of a graph.
//
// Given a function f(x), find everything a student would look for on a graph:
// roots (x-intercepts), the y-intercept, turning points (maximums and minimums),
// breaks (asymptotes, jumps, holes), and where the function is undefined.
//
// Method:
//   • Polynomials up to degree 2 use exact formulas (the quadratic formula,
//     vertex x = -b / 2a), so lesson answers are exact.
//   • Everything else is sampled at 4,001 points. A sign change between two
//     samples is narrowed down by bisection (60 halvings, far below a pixel).
//     A sign change where |f| is huge instead of near 0 is an asymptote, not a root.
//   • Turning points are sign changes of the slope, found the same way.
//   • Slope uses the symmetric difference quotient (f(x+h) - f(x-h)) / 2h.

import { tidy, fmt, speakNum } from './expr.js';

const N = 4000;
export const DEFAULT_VIEW = { xmin: -10, xmax: 10 };

const snap = (x) => { const t = tidy(x); return Math.abs(t - x) < 1e-7 ? t : x; };

/** Slope of f at x. Uses exact derivative coefficients for polynomials. */
export function slopeAt(fn, x, poly) {
  if (poly) return poly.reduce((s, c, k) => (k ? s + k * c * x ** (k - 1) : s), 0);
  const h = 1e-5 * (1 + Math.abs(x));
  return (fn(x + h) - fn(x - h)) / (2 * h);
}

function bisect(g, a, b, iters = 60) {
  let ga = g(a);
  for (let i = 0; i < iters; i++) {
    const m = (a + b) / 2, gm = g(m);
    if (!Number.isFinite(gm)) return m;
    if (Math.sign(gm) === Math.sign(ga)) { a = m; ga = gm; } else b = m;
  }
  return (a + b) / 2;
}

/** Exact facts about y = ax² + bx + c. */
export function quadraticInfo(poly) {
  if (!poly || poly.length !== 3) return null;
  const [c, b, a] = poly;
  const h = tidy(-b / (2 * a)), k = tidy(c - (b * b) / (4 * a));
  const disc = tidy(b * b - 4 * a * c);
  let roots = [];
  if (disc > 0) roots = [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)].map(snap).sort((p, q) => p - q);
  else if (disc === 0) roots = [h];
  // Exact root form when the roots are irrational: h ± √(disc)/(2|a|)
  let rootForm = null;
  if (disc > 0 && !Number.isInteger(tidy(Math.sqrt(disc)))) {
    const inner = tidy(disc / (4 * a * a));
    rootForm = `${fmt(h)} ± √${fmt(inner, 4)}`;
  }
  return { a, b, c, h, k, disc, roots, rootForm, opens: a > 0 ? 'up' : 'down', yIntercept: c };
}

/**
 * Find every feature of f between xmin and xmax.
 * Returns { points: [...features sorted by x], undefinedIntervals, yRange, quad, symmetry, ends }.
 */
export function analyze(fn, poly, view = DEFAULT_VIEW) {
  const { xmin, xmax } = view;
  const dx = (xmax - xmin) / N;
  const xs = Array.from({ length: N + 1 }, (_, i) => xmin + i * dx);
  const ys = xs.map((x) => fn(x));
  const finite = ys.filter(Number.isFinite);
  const sorted = [...finite].sort((p, q) => p - q);
  const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))];
  const scale = sorted.length ? Math.max(1, Math.abs(pct(0.1)), Math.abs(pct(0.9))) : 1;
  const points = [];
  const add = (p) => { if (!points.some((q) => q.kind === p.kind && Math.abs(q.x - p.x) < dx * 2)) points.push(p); };
  const quad = quadraticInfo(poly);

  // Undefined stretches (square root of a negative, log of zero or less…)
  const undefinedIntervals = [];
  let runStart = null;
  for (let i = 0; i <= N; i++) {
    const bad = Number.isNaN(ys[i]);
    if (bad && runStart === null) runStart = i;
    if ((!bad || i === N) && runStart !== null) {
      const end = bad ? N : i - 1;
      if (end - runStart >= 2) {
        const from = runStart === 0 ? xmin : snap(bisect((x) => (Number.isNaN(fn(x)) ? 1 : -1), xs[runStart - 1], xs[runStart]));
        const to = end === N ? xmax : snap(bisect((x) => (Number.isNaN(fn(x)) ? 1 : -1), xs[end], xs[end + 1]));
        undefinedIntervals.push({ from, to });
        // log(x) and similar shoot off to infinity right at the edge of where they're defined.
        for (const [edge, side] of [[from, -1], [to, 1]]) {
          if (edge <= xmin || edge >= xmax) continue;
          const v = Math.abs(fn(edge + side * 1e-12)), v6 = Math.abs(fn(edge + side * 1e-6));
          if (v > 1e3 * scale || v === Infinity || (v > 5 && v > 1.5 * v6)) points.push({ kind: 'asymptote', x: snap(edge) });
        }
      }
      runStart = null;
    }
  }

  // Holes: single undefined points with a defined value on both sides, e.g. (x² - 1)/(x - 1) at x = 1.
  for (let k = Math.ceil(xmin * 2); k <= xmax * 2; k++) {
    const x = k / 2, y = fn(x);
    if (Number.isNaN(y)) {
      const l = fn(x - 1e-6), r = fn(x + 1e-6);
      if (Number.isFinite(l) && Number.isFinite(r) && Math.abs(l - r) < 1e-3 * (1 + Math.abs(l))) add({ kind: 'hole', x, y: tidy((l + r) / 2) });
    }
  }

  // Roots and asymptotes from sign changes.
  if (quad) {
    quad.roots.filter((x) => x >= xmin && x <= xmax).forEach((x) => add({ kind: 'root', x, y: 0, touch: quad.disc === 0 }));
  } else {
    for (let i = 0; i < N; i++) {
      const a = ys[i], b = ys[i + 1];
      if (a === 0) { add({ kind: 'root', x: snap(xs[i]), y: 0 }); continue; }
      if (!Number.isFinite(a) || !Number.isFinite(b) || Math.sign(a) === Math.sign(b) || b === 0) continue;
      const x = bisect(fn, xs[i], xs[i + 1]);
      const near = Math.max(Math.abs(fn(x - 1e-9)), Math.abs(fn(x + 1e-9)));
      if (near < 1e-6 * scale + 1e-9) add({ kind: 'root', x: snap(x), y: 0 });
      else if (near > 1e3 * scale) add({ kind: 'asymptote', x: snap(x) });
      else add({ kind: 'jump', x: snap(x), from: fn(x - 1e-9), to: fn(x + 1e-9) });
    }
    if (ys[N] === 0) add({ kind: 'root', x: snap(xmax), y: 0 });
  }

  // Asymptotes without a sign change (like 1/x² at 0): |f| blows up between samples.
  for (let i = 1; i < N; i++) {
    const v = Math.abs(ys[i]);
    const spike = (!Number.isFinite(ys[i]) && !Number.isNaN(ys[i])) || (v > 50 * scale && v >= Math.abs(ys[i - 1]) && v >= Math.abs(ys[i + 1]));
    if (!spike) continue;
    let a = xs[i - 1], b = xs[i + 1]; // ternary search for the peak of |f|
    const size = (x) => { const y = fn(x); return Number.isNaN(y) ? -1 : Math.abs(y); };
    for (let k = 0; k < 80; k++) {
      const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
      if (size(m1) < size(m2)) a = m1; else b = m2;
    }
    const x = snap((a + b) / 2), peak = Math.abs(fn(x));
    if (!Number.isFinite(peak) || peak > 1e6 * scale) add({ kind: 'asymptote', x });
  }

  // Turning points.
  if (quad) {
    if (quad.h >= xmin && quad.h <= xmax) add({ kind: quad.a > 0 ? 'min' : 'max', x: quad.h, y: quad.k, vertex: true });
  } else {
    const breaks = points.filter((p) => p.kind === 'asymptote' || p.kind === 'jump').map((p) => p.x);
    const d = (x) => slopeAt(fn, x, poly);
    let prev = d(xs[0]);
    for (let i = 1; i <= N; i++) {
      const cur = d(xs[i]);
      if (Number.isFinite(prev) && Number.isFinite(cur) && Number.isFinite(ys[i]) && Number.isFinite(ys[i - 1]) && Math.sign(prev) !== Math.sign(cur) && prev !== 0) {
        if (!breaks.some((bx) => bx >= xs[i - 1] - dx && bx <= xs[i] + dx)) {
          const x = snap(bisect(d, xs[i - 1], xs[i]));
          const y = fn(x), l = fn(x - dx), r = fn(x + dx);
          if (Number.isFinite(y) && Number.isFinite(l) && Number.isFinite(r)) {
            if (y <= l && y <= r) add({ kind: 'min', x, y: tidy(y) });
            else if (y >= l && y >= r) add({ kind: 'max', x, y: tidy(y) });
          }
        }
      }
      prev = cur;
    }
    // A double root touches the axis at a turning point.
    for (const p of points.filter((q) => (q.kind === 'min' || q.kind === 'max') && Math.abs(q.y) < 1e-7)) add({ kind: 'root', x: p.x, y: 0, touch: true });
  }

  // y-intercept
  const y0 = fn(0);
  if (xmin <= 0 && xmax >= 0 && Number.isFinite(y0)) add({ kind: 'y-intercept', x: 0, y: tidy(y0) });

  points.sort((p, q) => p.x - q.x || order(p) - order(q));

  // A sensible vertical window: middle 96% of values plus every feature, padded.
  let lo = finite.length ? pct(0.02) : -10, hi = finite.length ? pct(0.98) : 10;
  for (const p of points) if (Number.isFinite(p.y)) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
  if (points.some((p) => p.kind === 'asymptote')) {
    const mid = [...finite].map(Math.abs).sort((p, q) => p - q)[Math.floor(finite.length / 2)] || 1;
    const cap = 10 * Math.max(1, mid);
    lo = Math.max(lo, -cap); hi = Math.min(hi, cap);
  }
  if (hi - lo < 1e-6) { lo -= 5; hi += 5; }
  if (lo > 0 && lo < (hi - lo) * 0.6) lo = 0;
  if (hi < 0 && -hi < (hi - lo) * 0.6) hi = 0;
  const pad = (hi - lo) * 0.12;
  const yRange = { ymin: lo - pad, ymax: hi + pad };

  // Symmetry and end behavior, for descriptions.
  const test = [0.7, 1.3, 2.9, 4.1];
  const even = test.every((x) => close(fn(-x), fn(x)));
  const odd = !even && test.every((x) => close(fn(-x), -fn(x)));
  const spread = finite.length ? pct(0.98) - pct(0.02) : 1;
  const waves = points.filter((p) => p.kind === 'min' || p.kind === 'max').length >= 4;
  const ends = waves ? { left: 'keeps waving', right: 'keeps waving' } : { left: endBehavior(fn, xmin, 1, spread), right: endBehavior(fn, xmax, -1, spread) };

  return { points, undefinedIntervals, yRange, quad, symmetry: even ? 'even' : odd ? 'odd' : null, ends, scale };
}

const order = (p) => ({ asymptote: 0, hole: 0, jump: 0, root: 1, 'y-intercept': 2, min: 3, max: 3 }[p.kind] ?? 4);
const close = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-7 * (1 + Math.abs(a));

/** What the graph does as you travel out past the edge: 'rises', 'falls', 'levels off'. inward = +1 at the left edge, -1 at the right. */
function endBehavior(fn, edge, inward, spread) {
  const a = fn(edge + inward), b = fn(edge);
  if (!Number.isFinite(b) || !Number.isFinite(a)) return 'undefined';
  const change = b - a; // change while stepping outward by one unit
  if (Math.abs(change) < 0.02 * Math.max(spread, 1e-9)) return 'levels off';
  return change > 0 ? 'rises' : 'falls';
}

/**
 * Pick a viewing window that frames the interesting part of the graph:
 * every root, turning point, and break, with room around them.
 */
export function chooseView(fn, poly) {
  const wide = analyze(fn, poly, DEFAULT_VIEW);
  const xs = wide.points.filter((p) => p.kind !== 'y-intercept').map((p) => p.x);
  if (!xs.length) return { xmin: -6, xmax: 6 };
  let lo = Math.min(...xs, 0), hi = Math.max(...xs, 0);
  const pad = Math.max(3, (hi - lo) * 0.35);
  lo = Math.floor(lo - pad); hi = Math.ceil(hi + pad);
  if (hi - lo < 8) { const mid = (lo + hi) / 2; lo = Math.floor(mid - 4); hi = Math.ceil(mid + 4); }
  if (hi - lo > 20) return { xmin: -10, xmax: 10 };
  return { xmin: lo, xmax: hi };
}

/* ------------------------------------------------------------------ */
/* Words for features                                                   */
/* ------------------------------------------------------------------ */

export const pt = (x, y) => `(${fmt(x)}, ${fmt(y)})`;
export const speakPoint = (x, y) => `${speakNum(x)} comma ${speakNum(y)}`;

/** A short name for a feature, for announcements: "root", "minimum", "vertex, the minimum". */
export function featureName(p) {
  switch (p.kind) {
    case 'root': return p.touch ? 'root, where the graph touches the x-axis and turns back' : 'root, where the graph crosses the x-axis';
    case 'y-intercept': return 'y-intercept, where the graph crosses the y-axis';
    case 'min': return p.vertex ? 'vertex, the lowest point' : 'turning point, a local minimum';
    case 'max': return p.vertex ? 'vertex, the highest point' : 'turning point, a local maximum';
    case 'asymptote': return 'vertical asymptote, the graph shoots off and is undefined here';
    case 'jump': return 'jump, the graph breaks and restarts at a different height';
    case 'hole': return 'hole, a single missing point';
    default: return p.kind;
  }
}
