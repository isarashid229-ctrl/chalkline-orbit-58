// graphing.js — lessons and practice built on GraphSense.
//
//  • buildQuadraticLesson: the guided demonstration lesson. A student who can't
//    see the screen graphs a parabola, listens to it, finds its vertex,
//    roots, and y-intercept by ear and keyboard, reasons about slope, and gets
//    personal feedback. It adapts: difficulty (level 1–3), explanation length,
//    and whether to explain before or after exploring all come from the
//    learner's profile.
//  • QUAD_TOPIC / SHAPE_TOPIC: practice skills that plug into the normal
//    practice loop (same interface as every other skill in curriculum.js).
//
// Answers are always checked against values from the math engine
// (quadraticInfo, geometry.js), never against hand-typed answer keys.

import { polyToText, polySpeech, fmt, speakNum } from '../math/expr.js';
import { quadraticInfo, speakPoint } from '../math/analysis.js';
import { makeShape, describeShape } from '../math/geometry.js';
import { extractNumbers, close, rand, pick } from '../subjects/parse.js';
import { numericMisconception, pointMisconception, tip } from '../misconceptions.js';

/* ------------------------------------------------------------------ */
/* Choosing a parabola for the learner's level                         */
/* ------------------------------------------------------------------ */

/** Coefficients [c, b, a] for a parabola at difficulty 1–3. */
export function makeQuadratic(level = 1, { first = false } = {}) {
  if (first) return [-3, -2, 1]; // y = x² - 2x - 3: vertex (1, -4), roots -1 and 3, y-intercept -3
  let a, h, k;
  if (level === 1) {
    // a = 1 with whole-number roots: y = (x - r1)(x - r2)
    let r1, r2;
    do { r1 = rand(-5, 4); r2 = rand(r1 + 1, 5); } while ((r1 + r2) % 2);
    return [r1 * r2, -(r1 + r2), 1];
  }
  if (level === 2) {
    a = pick([-1, 2, -2]);
    let r1, r2;
    do { r1 = rand(-4, 3); r2 = rand(r1 + 2, 4); } while ((r1 + r2) % 2 || Math.abs(a * ((r2 - r1) / 2) ** 2) > 18);
    return [a * r1 * r2, -a * (r1 + r2), a];
  }
  // Level 3: roots that aren't whole numbers (h ± √n)
  a = pick([1, -1]); h = rand(-3, 3); k = a * -pick([2, 3, 5, 6, 7]);
  return [a * h * h + k, -2 * a * h, a];
}

/* ------------------------------------------------------------------ */
/* Understanding answers                                               */
/* ------------------------------------------------------------------ */

const HERE = /\b(here|this (point|one|spot|place)|right here|that one|this is it|where i am|where the cursor is|i'?m on it|found it)\b/i;
const nums = (t) => extractNumbers(t).map((n) => n.value);

/** Numbers in an answer, also understanding "1 plus or minus root 2". */
export function answerNumbers(text) {
  const m = text.toLowerCase().replace(/±/g, ' plus or minus ').match(/(-?[\d.]+|negative \w+|\w+)\s+plus or minus\s+(the )?(square root of|root|√)\s*(\w+)/);
  if (m) {
    const [h] = nums(m[1]), [n] = nums(m[4]);
    if (Number.isFinite(h) && Number.isFinite(n)) return [h - Math.sqrt(n), h + Math.sqrt(n)];
  }
  return nums(text);
}

export function checkDirection(text, q) {
  const t = text.toLowerCase();
  const down = /\b(down|downward|downwards|frown|upside[- ]?down|n[- ]shape|hill|cap|concave down|highest)\b/.test(t);
  const up = !down && /\b(up|upward|upwards|smile|u[- ]?shaped?|cup|valley|bowl|concave up|lowest)\b/.test(t);
  if (!up && !down) return { understood: false };
  const correct = (q.opens === 'up') === up;
  return { understood: true, correct, misconception: correct ? null : 'opens-direction' };
}

export function checkVertex(text, q, ctx = {}) {
  let pt = null;
  if (HERE.test(text) && Number.isFinite(ctx.cursorX)) pt = [ctx.cursorX, q.a * ctx.cursorX ** 2 + q.b * ctx.cursorX + q.c];
  else { const n = answerNumbers(text); if (n.length >= 2) pt = n.slice(-2); else if (n.length === 1) return { understood: true, correct: false, partial: close(n[0], q.h, 0.05) ? 'x' : close(n[0], q.k, 0.05) ? 'y' : null, misconception: null, single: n[0] }; }
  if (!pt) return { understood: false };
  const correct = close(pt[0], q.h, 0.05) && close(pt[1], q.k, 0.05);
  return { understood: true, correct, value: pt, misconception: correct ? null : pointMisconception(pt, [q.h, q.k], { roots: q.roots, yIntercept: q.c }), usedCursor: HERE.test(text) };
}

export function checkRoots(text, q, ctx = {}) {
  const t = text.toLowerCase();
  const tol = 0.06;
  if (!q.roots.length) return /\b(no(ne| roots| real)?|never|doesn'?t|does not|zero roots)\b/.test(t) ? { understood: true, correct: true } : nums(t).length ? { understood: true, correct: false } : { understood: false };
  let given = answerNumbers(text);
  if (HERE.test(text) && Number.isFinite(ctx.cursorX)) given = [...given, ctx.cursorX];
  if (!given.length) return /\b(no|none|never)\b/.test(t) ? { understood: true, correct: false } : { understood: false };
  const hit = q.roots.map((r) => given.some((g) => close(g, r, tol)));
  const allHit = hit.every(Boolean), extra = given.filter((g) => !q.roots.some((r) => close(g, r, tol)));
  if (allHit && !extra.length) return { understood: true, correct: true };
  if (hit.some(Boolean) && !extra.length) return { understood: true, correct: false, partial: 'one' };
  let mis = null;
  if (given.some((g) => close(g, q.c, tol))) mis = 'root-intercept';
  else if (q.roots.every((r) => given.some((g) => close(g, -r, tol))) && q.roots.some((r) => Math.abs(r) > 1e-9)) mis = 'root-sign';
  else if (given.some((g) => close(g, q.h, tol)) && q.roots.length === 2) mis = 'vertex-root';
  return { understood: true, correct: false, misconception: mis };
}

export function checkYIntercept(text, q) {
  const n = answerNumbers(text);
  if (!n.length) return { understood: false };
  const v = n.length >= 2 && close(n[0], 0, 1e-9) ? n[1] : n[n.length - 1];
  if (close(v, q.c, 0.05)) return { understood: true, correct: true };
  let mis = numericMisconception(v, q.c, 0.05);
  if (q.roots.some((r) => close(v, r, 0.05))) mis = 'root-intercept';
  return { understood: true, correct: false, misconception: mis };
}

export function checkSlopeDirection(text, rising) {
  const t = text.toLowerCase();
  const fall = /\b(fall|falls|falling|down|downhill|decreas\w*|drop\w*|negative|going down|lower)\b/.test(t);
  const rise = !fall && /\b(ris(e|es|ing)|up|uphill|increas\w*|climb\w*|positive|going up|higher)\b/.test(t);
  if (!rise && !fall) return { understood: false };
  const correct = rise === rising;
  return { understood: true, correct, misconception: correct ? null : 'slope-direction' };
}

/* ------------------------------------------------------------------ */
/* The guided demonstration lesson                                     */
/* ------------------------------------------------------------------ */

/**
 * plan: { level, explanation: 'brief'|'standard'|'detailed', method: 'explore'|'explain', first }
 * Each step: { say, act?(gs), ask? }. ask = { concept, prompt, explain, hints, check, reveal }.
 */
export function buildQuadraticLesson(plan) {
  const coeffs = makeQuadratic(plan.level, { first: plan.first });
  const q = quadraticInfo(coeffs);
  const expr = polyToText(coeffs), spoken = polySpeech(coeffs);
  const brief = plan.explanation === 'brief', detailed = plan.explanation === 'detailed';
  const lowHigh = q.a > 0 ? 'lowest' : 'highest';
  const right = q.h + 2;
  const rising = q.a > 0;
  const rootsWords = q.roots.length === 2 ? `x equals ${speakNum(q.roots[0])} and x equals ${speakNum(q.roots[1])}` : q.roots.length === 1 ? `x equals ${speakNum(q.roots[0])}` : 'nowhere';

  const steps = [
    {
      say: brief
        ? `Let's explore y equals ${spoken}. Higher pitch means higher on the graph. Left to right moves from your left ear to your right. Listen.`
        : `Let's explore a parabola together: y equals ${spoken}. I've put it on the graph. Here's how to hear it: higher on the graph sounds higher in pitch, and the sound travels from your left ear to your right as x goes from left to right. A wooden tick means the graph is crossing the x-axis, a bell means it's crossing the y-axis, and a little dip-and-rise sound marks the turning point. Listen to the whole graph now.`,
      act: (gs) => { gs.graph(expr); gs.active.cursorX = gs.active.view.xmin; gs.scene.emit('cursor', gs.active); },
      play: true,
    },
    {
      ask: {
        concept: 'shape', prompt: 'First question: does this parabola open up, like a cup, or down, like a hill? Play it again with the space bar if you want.',
        explain: `A quick rule: the number in front of x squared here is ${speakNum(q.a)}. When it's positive both ends rise, so the parabola opens up. When it's negative, it opens down.`,
        hints: ['Listen to the two ends of the sound. Do they finish high or low?', `Look at the number in front of x squared: ${speakNum(q.a)}. Is it positive or negative?`],
        check: (t) => checkDirection(t, q),
        reveal: `It opens ${q.opens}: the pitch starts ${q.a > 0 ? 'high' : 'low'}, ${q.a > 0 ? 'dips' : 'climbs'}, and ends ${q.a > 0 ? 'high' : 'low'} again.`,
      },
    },
    {
      ask: {
        concept: 'vertex', prompt: `Now find the vertex, the ${lowHigh} point. Use the left and right arrow keys in the graph explorer and listen for the ${lowHigh} pitch. Press Enter to hear where you are. When you find it, tell me its coordinates, or just say "here".`,
        explain: `The vertex is where the parabola turns around. Because it opens ${q.opens}, it's the ${lowHigh} point, and the pitch there is the ${lowHigh} you'll hear.${detailed ? ` You can also compute it: x equals negative b over 2 a, which is ${speakNum(-q.b)} over ${speakNum(2 * q.a)}.` : ''}`,
        hints: [`While you step with the arrows, the pitch goes ${q.a > 0 ? 'down and then back up' : 'up and then back down'}. The turning spot is the vertex. The right bracket key jumps straight to important points.`, `The x-coordinate of the vertex is halfway between the roots${q.roots.length === 2 ? `, ${speakNum(q.roots[0])} and ${speakNum(q.roots[1])}` : ''}.`, `The vertex is at x equals ${speakNum(q.h)}. What's the height there?`],
        check: (t, ctx) => checkVertex(t, q, ctx),
        reveal: `The vertex is at ${speakPoint(q.h, q.k)}.`,
      },
    },
    {
      ask: {
        concept: 'roots', prompt: q.roots.length ? 'Next, the roots: where does the graph cross the x-axis? Play the graph and listen for the wooden ticks, or step along and listen for the tick. Tell me both x values.' : 'Next, the roots: where does this graph cross the x-axis?',
        explain: 'The roots, also called x-intercepts or zeros, are where the height is exactly 0. That means the graph is touching the x-axis.',
        hints: ['Play the graph with the space bar and count the wooden ticks.', `The roots are the same distance from the vertex on each side, because a parabola is symmetric around x equals ${speakNum(q.h)}.`, q.roots.length === 2 ? `One root is ${speakNum(q.roots[0])}. Where is the other one?` : 'Does the sound ever reach the height of the x-axis?'],
        check: (t, ctx) => checkRoots(t, q, ctx),
        reveal: q.roots.length ? `It crosses the x-axis at ${rootsWords}.${q.rootForm ? ` Exactly, that's ${q.rootForm.replace('±', 'plus or minus').replace('√', 'the square root of ')}.` : ''}` : 'It never crosses the x-axis, so there are no real roots.',
      },
    },
    {
      ask: {
        concept: 'y-intercept', prompt: 'Where does the graph cross the y-axis? That is, what is y when x is 0?',
        explain: 'The y-intercept is on the y-axis, where x is 0. You can hear it as the bell, or go straight there by saying "go to x equals 0".',
        hints: ['Say "go to x equals 0", or step to the middle where you hear the bell.', `Plug in x equals 0: every term with x disappears. What's left?`],
        check: (t) => checkYIntercept(t, q),
        reveal: `It crosses the y-axis at y equals ${speakNum(q.c)}. Plug in x equals 0 and only the constant, ${speakNum(q.c)}, is left.`,
      },
    },
    {
      say: brief
        ? `Notice the slope changes. ${rising ? 'Left of the vertex the graph falls; right of it, it rises.' : 'Left of the vertex the graph rises; right of it, it falls.'} At the vertex the slope is 0.`
        : `Here's something to notice. As you step along, the pitch changes slowly near the vertex and faster further away. That's the slope changing. On the left of the vertex the graph ${rising ? 'falls' : 'rises'}, at the vertex it's flat for an instant, and on the right it ${rising ? 'rises' : 'falls'}, more steeply the further you go.${detailed ? ` The slope changes by ${speakNum(2 * q.a)} for every step of 1, which is 2 times a.` : ''}`,
    },
    {
      ask: {
        concept: 'slope', prompt: `Last question. At x equals ${speakNum(right)}, to the right of the vertex, is the graph rising or falling?`,
        explain: 'Rising means the height increases as you move right; falling means it decreases.',
        hints: [`Go to x equals ${speakNum(right)} and step right once. Does the pitch go up or down?`, `It's on the ${q.a > 0 ? 'right side of a cup' : 'right side of a hill'}.`],
        check: (t) => checkSlopeDirection(t, rising),
        reveal: `It's ${rising ? 'rising' : 'falling'}: the slope at x equals ${speakNum(right)} is ${speakNum(2 * q.a * right + q.b)}.`,
      },
    },
  ];
  return { id: 'quadratic-graphs', title: `Exploring y = ${expr}`, expr, q, steps };
}

/* ------------------------------------------------------------------ */
/* Practice skills for the normal practice loop                        */
/* ------------------------------------------------------------------ */

export const QUAD_TOPIC = {
  id: 'quadratic-graphs', name: 'Exploring Parabolas by Ear', subject: 'Math', grade: 9, prereqs: [], benchmarkSeconds: 90, kind: 'graph', guided: true,
  keywords: ['parabola', 'vertex', 'quadratic graph', 'graph of a quadratic', 'x-intercept', 'y-intercept', 'axis of symmetry', 'graphsense', 'graph exploration', 'turning point'],
  lesson() {
    return [{ say: 'A parabola is the U-shaped graph of a quadratic, like y equals x squared. Its key features are the vertex, where it turns around, the roots, where it crosses the x-axis, and the y-intercept.', draw: [{ t: 'title', text: 'Exploring Parabolas' }] }];
  },
  generate(level) {
    const coeffs = makeQuadratic(level), q = quadraticInfo(coeffs), expr = polyToText(coeffs);
    const ask = pick(level === 1 ? ['vertex', 'roots', 'y-intercept', 'direction'] : ['vertex', 'roots', 'y-intercept', 'direction', 'vertex', 'roots']);
    const intro = `I've graphed y equals ${polySpeech(coeffs)}. Explore it with the arrow keys or play it with the space bar.`;
    const prompt = {
      vertex: `${intro} What are the coordinates of its vertex?`,
      roots: `${intro} At what x values does it cross the x-axis?`,
      'y-intercept': `${intro} Where does it cross the y-axis?`,
      direction: `${intro} Does it open up or down?`,
    }[ask];
    const answerText = { vertex: `${fmt(q.h)}, ${fmt(q.k)}`, roots: q.roots.length ? q.roots.map((r) => fmt(r, 4)).join(' and ') : 'none', 'y-intercept': fmt(q.c), direction: q.opens }[ask];
    return { topic: 'quadratic-graphs', level, ask, q, graph: expr, prompt, board: `y = ${expr}`, answerText, answer: answerText };
  },
  check(p, text, ctx) {
    const r = p.ask === 'vertex' ? checkVertex(text, p.q, ctx) : p.ask === 'roots' ? checkRoots(text, p.q, ctx) : p.ask === 'y-intercept' ? checkYIntercept(text, p.q) : checkDirection(text, p.q);
    if (r.partial && p.ask === 'vertex') return { ...r, partial: false };
    if (r.misconception) r.note = tip(r.misconception);
    return r;
  },
  hints(p) {
    const q = p.q;
    return {
      vertex: [`Step with the arrow keys and listen for the ${q.a > 0 ? 'lowest' : 'highest'} pitch, or press right bracket to jump between key points.`, `Use x equals negative b over 2 a: that's ${speakNum(-q.b)} over ${speakNum(2 * q.a)}.`, `x is ${speakNum(q.h)}. Plug it in to find y.`],
      roots: ['Play the graph and listen for the wooden ticks: each one is a root.', `The roots are balanced around the vertex at x equals ${speakNum(q.h)}.`],
      'y-intercept': ['Say "go to x equals 0" and listen to the bell.', 'Plug in x equals 0: only the constant term is left.'],
      direction: ['Play it. Do both ends finish high or low?', `The number in front of x squared is ${speakNum(q.a)}. Positive opens up; negative opens down.`],
    }[p.ask];
  },
  solve(p) {
    const q = p.q;
    const lines = {
      vertex: [[`The vertex x is negative b over 2 a: ${speakNum(-q.b)} over ${speakNum(2 * q.a)}, which is ${speakNum(q.h)}.`, `x = -b / 2a = ${fmt(q.h)}`], [`Plug it in to get y equals ${speakNum(q.k)}. The vertex is ${speakPoint(q.h, q.k)}.`, `vertex (${fmt(q.h)}, ${fmt(q.k)})`]],
      roots: q.roots.length ? [[`Set y to 0 and use the quadratic formula. The roots are x equals ${q.roots.map((r) => speakNum(r)).join(' and ')}.`, `x = ${q.roots.map((r) => fmt(r)).join(', ')}`]] : [['The discriminant is negative, so there are no real roots: the graph never reaches the x-axis.', 'no real roots']],
      'y-intercept': [[`Plug in x equals 0. Only the constant is left: y equals ${speakNum(q.c)}.`, `(0, ${fmt(q.c)})`]],
      direction: [[`The number in front of x squared is ${speakNum(q.a)}, which is ${q.a > 0 ? 'positive' : 'negative'}, so it opens ${q.opens}.`, `a = ${fmt(q.a)} → opens ${q.opens}`]],
    }[p.ask];
    return lines.map(([say, show], i) => ({ say, draw: [{ t: 'formula', text: show, size: 36, color: i === lines.length - 1 ? 'green' : 'ink', box: i === lines.length - 1 }] }));
  },
};

/* Shapes: perimeter, area, and angles, explored by sound. */
const PYTH = [[3, 4], [6, 8], [5, 12], [8, 15]];
export const SHAPE_TOPIC = {
  id: 'shape-explore', name: 'Exploring Shapes by Ear', subject: 'Math', grade: 6, prereqs: [], benchmarkSeconds: 80, kind: 'shape',
  keywords: ['shape', 'shapes', 'perimeter', 'area of a', 'rectangle', 'polygon', 'hexagon', 'geometry', 'angles of a'],
  lesson() {
    return [{ say: 'Every shape is made of corners, called vertices, joined by sides. Perimeter is the distance all the way around. Area is the space inside, measured in square units. You can walk around a shape with the arrow keys and hear each corner and side.', draw: [{ t: 'title', text: 'Exploring Shapes' }] }];
  },
  generate(level) {
    let spec, ask;
    if (level === 1) { spec = { type: 'rectangle', w: rand(2, 9), h: rand(2, 7) }; ask = pick(['perimeter', 'area']); }
    else if (level === 2) { const [a, b] = pick(PYTH); spec = { type: 'right triangle', legs: [a, b] }; ask = pick(['hypotenuse', 'area', 'perimeter']); }
    else { spec = pick([{ type: 'polygon', n: pick([5, 6, 8]), side: rand(2, 5) }, { type: 'triangle', sides: pick([[5, 5, 6], [7, 7, 7], [6, 8, 10]]) }]); ask = 'angle'; }
    const s = makeShape(spec);
    const answer = ask === 'perimeter' ? s.perimeter : ask === 'area' ? s.area : ask === 'hypotenuse' ? s.edges[2].length : s.vertices[0].angle;
    const intro = `I've made ${describeShape(s, 'brief')[0].replace(/^This is /, '').replace(/\.$/, '')}. Walk around it with the arrow keys.`;
    const prompt = `${intro} ${{ perimeter: 'What is its perimeter?', area: 'What is its area?', hypotenuse: 'How long is the longest side, the hypotenuse? Hint: use the Pythagorean theorem.', angle: 'How many degrees is the angle at vertex A?' }[ask]}`;
    return { topic: 'shape-explore', level, ask, shape: spec, answer: Math.round(answer * 100) / 100, other: ask === 'area' ? s.perimeter : ask === 'perimeter' ? s.area : null, answerText: fmt(answer), prompt, board: s.name };
  },
  check(p, text) {
    const n = nums(text);
    if (!n.length) return { understood: false };
    const v = n[n.length - 1];
    if (close(v, p.answer, 0.06)) return { understood: true, correct: true };
    let mis = numericMisconception(v, p.answer, 0.06);
    if (p.other !== null && close(v, p.other, 0.06)) mis = 'area-perimeter';
    return { understood: true, correct: false, misconception: mis, note: mis ? tip(mis) : undefined };
  },
  hints(p) {
    return {
      perimeter: ['Walk around the shape and add up every side.', 'Opposite sides of a rectangle are equal: 2 times width plus 2 times height.'],
      area: ['Area of a rectangle is width times height.', 'For a right triangle, it is one half times one leg times the other.'],
      hypotenuse: ['a squared plus b squared equals c squared.', 'Square both legs, add them, then take the square root.'],
      angle: ['The angles of a triangle add to 180 degrees.', 'A regular polygon with n sides has angles of 180 times n minus 2, divided by n.'],
    }[p.ask];
  },
  solve(p) {
    return [{ say: `The answer is ${fmt(p.answer)}.`, draw: [{ t: 'formula', text: `${p.ask} = ${fmt(p.answer)}`, color: 'green', box: true }] }];
  },
};
