// Automated tests for the math engine, GraphSense, geometry, the guided lesson
// checkers, misconception detection, and worksheet reading.
// Run with:  node tests/graphsense.test.mjs   (or: npm test)
//
// Everything here runs without a browser: the math, language, and audio
// planning code is kept free of the DOM on purpose so it can be checked.
import assert from 'node:assert/strict';
import { readExpression, spokenToSymbols, parse, compile, polyCoeffs, speakable, MathError, fmt } from '../js/math/expr.js';
import { analyze, quadraticInfo, slopeAt, chooseView } from '../js/math/analysis.js';
import { createFunction, transform, describeChange, describeFunction, Scene } from '../js/math/objects.js';
import { makeShape, changeShape, describeShape } from '../js/math/geometry.js';
import { parseMathCommand } from '../js/math/commands.js';
import { pitchFor, panFor, planSweep, DEFAULT_AUDIO } from '../js/audio/sonify.js';
import { numericMisconception, pointMisconception, tip } from '../js/misconceptions.js';
import { makeQuadratic, answerNumbers, checkDirection, checkVertex, checkRoots, checkYIntercept, checkSlopeDirection, buildQuadraticLesson } from '../js/lessons/graphing.js';
import { extractMath, repairMath, figureReferences } from '../js/worksheet.js';
import { answerMath, soundsLikeMath, solveEquation, simplifyRadical, asFraction } from '../js/math/ask.js';

let passed = 0, failed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log(`  ✓ ${name}`); } catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`); }
};
const near = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol, msg || `expected ${b}, got ${a}`);
const kinds = (o) => o.analysis.points.map((p) => p.kind);
const at = (o, kind) => o.analysis.points.filter((p) => p.kind === kind).map((p) => p.x);

console.log('Math engine');

test('parser follows order of operations and implicit multiplication', () => {
  const f = (s) => compile(parse(s));
  assert.equal(f('2 + 3 * 4')(0), 14);
  assert.equal(f('2^3^2')(0), 512); // powers group right to left
  assert.equal(f('-x^2')(3), -9); // minus applies after the power
  assert.equal(f('2x')(5), 10);
  assert.equal(f('3(x + 1)')(2), 9);
  assert.equal(f('(x + 1)(x - 1)')(3), 8);
  near(f('sin(pi/2)')(0), 1);
  near(f('sqrt(16) + abs(-2)')(0), 6);
});

test('odd roots of negative numbers stay real', () => {
  near(compile(parse('x^(1/3)'))(-8), -2);
});

test('spoken math becomes symbols', () => {
  const cases = {
    'y equals x squared minus 4': 'x^2',
    'f of x equals 2 x plus 3': '2',
    'x cubed': 'x^3',
    'the square root of x': 'sqrt',
    'one over x': '/',
  };
  for (const [spoken, piece] of Object.entries(cases)) assert.ok(spokenToSymbols(spoken).replace(/\s+/g, '').includes(piece), `${spoken} → ${spokenToSymbols(spoken)}`);
  assert.equal(readExpression('y equals x squared minus 4').text, 'x^2 - 4');
});

test('expressions are read aloud in words', () => {
  assert.equal(readExpression('x^2 - 2x - 3').speech, 'x squared minus 2 x minus 3');
  assert.equal(speakable('x^2 - 4 = 0'), 'x squared minus 4 equals 0');
});

test('nonsense gives a clear message instead of a wrong graph', () => {
  assert.throws(() => readExpression('banana'), MathError);
  assert.throws(() => readExpression('2 + * 3'), MathError);
  assert.throws(() => readExpression('(x + 1'), MathError);
});

test('polynomial detection finds exact coefficients and rejects non-polynomials', () => {
  assert.deepEqual(polyCoeffs(compile(parse('x^2 - 2x - 3'))), [-3, -2, 1]);
  assert.deepEqual(polyCoeffs(compile(parse('(x - 1)(x + 2)'))), [-2, 1, 1]);
  assert.deepEqual(polyCoeffs(compile(parse('2x + 5'))), [5, 2]);
  assert.equal(polyCoeffs(compile(parse('sin(x)'))), null);
  assert.equal(polyCoeffs(compile(parse('1/x'))), null);
});

test('number formatting is short and exact where possible', () => {
  assert.equal(fmt(2.0000000001), '2');
  assert.equal(fmt(-1.5), '-1.5');
  assert.equal(fmt(1 / 3), '0.33');
});

console.log('Graph analysis');

test('quadratic: exact vertex, roots, intercept, and direction', () => {
  const q = quadraticInfo([-3, -2, 1]);
  assert.equal(q.h, 1); assert.equal(q.k, -4);
  assert.deepEqual(q.roots, [-1, 3]);
  assert.equal(q.yIntercept, -3); assert.equal(q.opens, 'up');
  const none = quadraticInfo([1, 0, 1]);
  assert.equal(none.roots.length, 0);
});

test('parabola features are found in left-to-right order', () => {
  const f = createFunction('x^2 - 2x - 3');
  assert.deepEqual(kinds(f), ['root', 'y-intercept', 'min', 'root']);
  assert.deepEqual(at(f, 'root'), [-1, 3]);
});

test('a double root is reported as touching the x-axis', () => {
  const f = createFunction('(x - 2)^2');
  const r = f.analysis.points.filter((p) => p.kind === 'root');
  assert.equal(r.length, 1); near(r[0].x, 2, 1e-6);
  assert.ok(r[0].touch, 'double root should be marked touch');
});

test('1/x has a vertical asymptote at 0 and no roots', () => {
  const f = createFunction('1/x');
  assert.deepEqual(at(f, 'asymptote').map((x) => Math.round(x * 1e6) / 1e6), [0]);
  assert.equal(at(f, 'root').length, 0);
});

test('tan(x) has asymptotes near ±π/2', () => {
  const f = createFunction('tan(x)', { view: { xmin: -4, xmax: 4 } });
  const a = at(f, 'asymptote');
  assert.ok(a.some((x) => Math.abs(x - Math.PI / 2) < 1e-3) && a.some((x) => Math.abs(x + Math.PI / 2) < 1e-3), `got ${a}`);
});

test('sqrt(x) is undefined for x < 0', () => {
  const f = createFunction('sqrt(x)', { view: { xmin: -5, xmax: 5 } });
  assert.ok(f.analysis.undefinedIntervals.length >= 1);
  assert.ok(f.analysis.undefinedIntervals[0].to <= 0.01);
});

test('ln(x) has an asymptote at the edge of its domain', () => {
  const f = createFunction('ln(x)', { view: { xmin: -2, xmax: 5 } });
  assert.ok(at(f, 'asymptote').some((x) => Math.abs(x) < 0.01));
  near(at(f, 'root')[0], 1, 1e-6);
});

test('a removable gap is found as a hole', () => {
  const f = createFunction('(x^2 - 1)/(x - 1)', { view: { xmin: -4, xmax: 4 } });
  const holes = at(f, 'hole');
  assert.equal(holes.length, 1); near(holes[0], 1, 1e-3);
});

test('sine wave: turning points alternate max and min', () => {
  const f = createFunction('sin(x)');
  const turns = f.analysis.points.filter((p) => p.kind === 'min' || p.kind === 'max').map((p) => p.kind);
  for (let i = 1; i < turns.length; i++) assert.notEqual(turns[i], turns[i - 1]);
});

test('slope uses exact derivatives for polynomials', () => {
  const f = createFunction('x^2');
  near(slopeAt(f.fn, 3, f.poly), 6, 1e-9);
  near(slopeAt(Math.sin, 0), 1, 1e-6);
});

test('the window is chosen to show the whole parabola', () => {
  const v = chooseView(compile(parse('x^2 - 10x')), [0, -10, 1]);
  assert.ok(v.xmin < 0 && v.xmax > 10, JSON.stringify(v));
});

console.log('Changing graphs');

test('shifting a parabola moves its vertex and is explained in words', () => {
  const f = createFunction('x^2');
  const g = transform(f, { type: 'shift', dx: 3, dy: 2 });
  const q = quadraticInfo(g.poly);
  assert.equal(q.h, 3); assert.equal(q.k, 2);
  const d = describeChange(f, g);
  assert.match(d, /vertex moved from 0 comma 0 to 3 comma 2/);
});

test('stretching, flipping, and changing a coefficient', () => {
  const f = createFunction('x^2 - 4');
  assert.equal(quadraticInfo(transform(f, { type: 'flip', axis: 'x' }).poly).opens, 'down');
  assert.equal(transform(f, { type: 'stretch', k: 2 }).poly[2], 2);
  assert.equal(transform(f, { type: 'coef', name: 'c', value: 5 }).poly[0], 5);
  const line = transform(createFunction('2x + 1'), { type: 'coef', name: 'm', value: -3 });
  assert.equal(line.poly[1], -3);
});

test('descriptions never refer to looking at something', () => {
  for (const e of ['x^2 - 2x - 3', '1/x', 'sin(x)', 'sqrt(x)', '2x + 1']) {
    for (const level of ['brief', 'standard', 'detailed']) {
      const text = [].concat(describeFunction(createFunction(e), level)).join(' ');
      assert.doesNotMatch(text, /\b(see|look|shown|picture|as you can)\b/i, `${e} ${level}: ${text}`);
    }
  }
});

test('the scene keeps all views in sync and notifies listeners', () => {
  const s = new Scene();
  const events = [];
  s.addEventListener('change', (e) => events.push(e.detail.reason));
  s.graph('x^2');
  s.graph('2x + 3', { keep: true });
  assert.equal(s.objects.length, 2);
  assert.deepEqual(s.objects.map((o) => o.name), ['f', 'g']);
  assert.ok(events.length >= 2);
});

console.log('Geometry');

test('a 3-4-5 right triangle has a right angle, area 6, perimeter 12', () => {
  const t = makeShape({ type: 'right triangle', legs: [3, 4] });
  assert.ok(t.vertices.some((v) => Math.abs(v.angle - 90) < 1e-9));
  near(t.area, 6); near(t.perimeter, 12);
  near(t.vertices.reduce((s, v) => s + v.angle, 0), 180, 1e-9);
  assert.match(t.classification, /right/);
});

test('triangle from three sides, and an impossible one', () => {
  const t = makeShape({ type: 'triangle', sides: [5, 5, 5] });
  for (const v of t.vertices) near(v.angle, 60, 1e-9);
  assert.throws(() => makeShape({ type: 'triangle', sides: [1, 2, 10] }));
});

test('regular polygons and circles', () => {
  const h = makeShape({ type: 'polygon', n: 6, side: 2 });
  for (const v of h.vertices) near(v.angle, 120, 1e-9);
  near(h.perimeter, 12);
  const c = makeShape({ type: 'circle', r: 2 });
  near(c.area, 4 * Math.PI); near(c.perimeter, 4 * Math.PI);
});

test('scaling by 2 doubles the perimeter and quadruples the area', () => {
  const r = makeShape({ type: 'rectangle', w: 5, h: 3 });
  const big = changeShape(r, { scale: 2 });
  near(big.perimeter, 2 * r.perimeter); near(big.area, 4 * r.area);
});

test('changing one dimension keeps the shape type', () => {
  const r = makeShape({ type: 'rectangle', w: 5, h: 3 });
  const wider = changeShape(r, { what: 'width', value: 8 });
  near(wider.area, 24);
  assert.equal(wider.type, 'rectangle');
});

test('shape descriptions name every side and angle', () => {
  const d = [].concat(describeShape(makeShape({ type: 'right triangle', legs: [3, 4] }))).join(' ');
  for (const piece of ['A B', 'B C', 'C A', '90 degrees', 'area 6']) assert.ok(d.includes(piece), `missing ${piece}: ${d}`);
});

console.log('Understanding requests');

test('graph commands in many phrasings', () => {
  const g = (t) => parseMathCommand(t);
  assert.equal(g('graph y = x^2').type, 'graph');
  assert.equal(g('plot x squared minus 4').type, 'graph');
  assert.equal(g('y = 2x + 1').type, 'graph');
  assert.equal(g('also graph y equals 2x').keep, true);
  assert.equal(g('graph banana').type, 'graph'); // the engine then explains what it couldn't read
});

test('navigation, sound, and questions', () => {
  const g = (t) => parseMathCommand(t);
  assert.deepEqual(g('go to the next root'), { type: 'feature', which: 'root', nth: 'next' });
  assert.equal(g('go to x equals 2').type, 'goto');
  assert.equal(g('play it slowly').speed, 'slower');
  assert.equal(g('where am i').type, 'where');
  assert.equal(g('what is the vertex').what, 'vertex');
  assert.equal(g('compare them').type, 'compare');
  assert.equal(g('why does the slope change').type, 'whySlope');
});

test('changes to graphs and shapes', () => {
  const g = (t) => parseMathCommand(t);
  assert.deepEqual(g('shift it left 3').op, { type: 'shift', dx: -3, dy: 0 });
  assert.deepEqual(g('scale it by 2'), { type: 'scale', k: 2 });
  assert.equal(g('make the base 6').value, 6);
  assert.deepEqual(g('draw a right triangle with legs 3 and 4').spec, { type: 'right triangle', legs: [3, 4] });
  assert.deepEqual(g('draw a rectangle 5 by 3').spec, { type: 'rectangle', w: 5, h: 3 });
});

test('ordinary conversation is not mistaken for a math command', () => {
  for (const t of ['how are you today', 'I am confused', 'can you help me with my essay', 'thanks']) assert.equal(parseMathCommand(t), null, t);
});

console.log('Sound');

test('pitch rises with y on a logarithmic scale', () => {
  const hz = (y) => pitchFor(y, 0, 10).freq;
  near(hz(0), DEFAULT_AUDIO.fmin, 1e-9);
  near(hz(10), DEFAULT_AUDIO.fmax, 1e-9);
  near(hz(5), Math.sqrt(DEFAULT_AUDIO.fmin * DEFAULT_AUDIO.fmax), 1e-6); // halfway = geometric mean
  assert.ok(hz(3) < hz(4));
  assert.equal(pitchFor(12, 0, 10).clip, 'above'); // off the top: same top pitch, but muffled
  assert.equal(pitchFor(NaN, 0, 10).freq, null); // undefined points are silent
});

test('stereo pans left to right, and can be turned off', () => {
  assert.ok(panFor(-10, -10, 10) < 0 && panFor(10, -10, 10) > 0);
  near(panFor(0, -10, 10), 0, 1e-9);
  assert.equal(panFor(-10, -10, 10, 0.9, false), 0);
});

test('a sweep plan includes a cue at every key point', () => {
  const f = createFunction('x^2 - 2x - 3');
  const plan = planSweep(f);
  assert.ok(plan.frames.length > 100);
  const cueKinds = plan.cues.map((c) => c.kind);
  for (const k of ['root', 'y-intercept', 'min']) assert.ok(cueKinds.includes(k), `missing ${k} cue: ${cueKinds}`);
  for (let i = 1; i < plan.cues.length; i++) assert.ok(plan.cues[i].t >= plan.cues[i - 1].t);
});

console.log('Guided lesson and misconceptions');

const Q = { ...quadraticInfo([-3, -2, 1]), a: 1, b: -2, c: -3 };

test('the first lesson always uses the same friendly parabola', () => {
  assert.deepEqual(makeQuadratic(1, { first: true }), [-3, -2, 1]);
  for (let i = 0; i < 200; i++) {
    const p = makeQuadratic(1);
    const q = quadraticInfo(p);
    assert.equal(q.roots.length, 2);
    assert.ok(q.roots.every(Number.isInteger), `level 1 roots should be whole numbers: ${p}`);
  }
});

test('answers can be spoken: "1 plus or minus root 2"', () => {
  const [a, b] = answerNumbers('1 plus or minus root 2');
  near(a, 1 - Math.SQRT2); near(b, 1 + Math.SQRT2);
});

test('direction and slope answers', () => {
  assert.equal(checkDirection('it opens up like a cup', Q).correct, true);
  assert.equal(checkDirection('downward', Q).misconception, 'opens-direction');
  assert.equal(checkDirection('purple', Q).understood, false);
  assert.equal(checkSlopeDirection('it is rising', true).correct, true);
  assert.equal(checkSlopeDirection('going down', true).misconception, 'slope-direction');
});

test('vertex answers, including "here" with the cursor', () => {
  assert.equal(checkVertex('1, -4', Q).correct, true);
  assert.equal(checkVertex('it is here', Q, { cursorX: 1 }).correct, true);
  assert.equal(checkVertex('-4, 1', Q).misconception, 'coordinate-order');
  assert.equal(checkVertex('negative 1 comma 0', Q).misconception, 'vertex-root');
  assert.equal(checkVertex('1', Q).partial, 'x');
});

test('root answers spot the root/intercept mix-up', () => {
  assert.equal(checkRoots('negative 1 and 3', Q).correct, true);
  assert.equal(checkRoots('3', Q).partial, 'one');
  assert.equal(checkRoots('-3', Q).misconception, 'root-intercept');
  const Q2 = { ...quadraticInfo([-6, -1, 1]), a: 1, b: -1, c: -6 }; // roots -2 and 3
  assert.equal(checkRoots('2 and -3', Q2).misconception, 'root-sign');
  assert.equal(checkYIntercept('negative 3', Q).correct, true);
  assert.equal(checkYIntercept('3', Q).misconception, 'root-intercept');
});

test('generic number mistakes', () => {
  assert.equal(numericMisconception(-5, 5), 'sign-error');
  assert.equal(numericMisconception(0.25, 4), 'reciprocal');
  assert.equal(numericMisconception(50, 5), 'place-value');
  assert.equal(numericMisconception(7, 8), 'off-by-one');
  assert.equal(numericMisconception(9, 5), null);
  assert.equal(pointMisconception([3, 2], [2, 3]), 'coordinate-order');
  assert.equal(pointMisconception([-3, 2], [3, 2]), 'vertex-sign');
});

test('feedback tips are written to be heard, not seen', () => {
  for (const id of ['sign-error', 'vertex-sign', 'vertex-root', 'root-intercept', 'root-sign', 'opens-direction', 'slope-direction', 'area-perimeter', 'coordinate-order']) {
    const t = tip(id);
    assert.ok(t.length > 10);
    assert.doesNotMatch(t, /[()=^]/, `${id} tip has symbols a voice would read badly: ${t}`);
  }
});

test('the lesson adapts its wording to the learner', () => {
  const brief = buildQuadraticLesson({ level: 1, explanation: 'brief', method: 'explore', first: true });
  const detailed = buildQuadraticLesson({ level: 1, explanation: 'detailed', method: 'explain', first: true });
  assert.ok(brief.steps.length >= 5);
  const qs = brief.steps.filter((s) => s.ask).map((s) => s.ask.concept);
  for (const c of ['shape', 'vertex', 'roots', 'y-intercept', 'slope']) assert.ok(qs.includes(c), `lesson should ask about ${c}`);
  const len = (l) => l.steps.map((s) => (typeof s.say === 'string' ? s.say : '')).join(' ').length;
  assert.ok(len(detailed) > len(brief), 'detailed explanations should be longer');
});

console.log('Worksheets');

test('text recognition slips are repaired', () => {
  assert.equal(repairMath('y = x2 - 4').text, 'y = x^2 - 4');
  assert.equal(repairMath('y = 3 — x').text, 'y = 3 - x');
});

test('equations, problems, and shapes are pulled out of a worksheet', () => {
  const items = extractMath('Name: ______\n1. Graph y = x2 - 4\n2. Solve 2x + 3 = 11\n3. Draw a right triangle with legs 6 and 8\nShow your work.');
  const k = items.map((i) => i.kind);
  assert.deepEqual(k, ['equation', 'problem', 'shape']);
  assert.equal(items[0].expr, 'x^2 - 4');
});

test('questions that point at a picture are flagged, not guessed', () => {
  const refs = figureReferences('1. Solve x + 2 = 5\n2. Use the diagram below to find angle x.\n3. In the figure, AB = 4.');
  assert.equal(refs.length, 2);
});

console.log('Any math question');

const ans = (q) => answerMath(q);
test('distance, midpoint, slope, and line through two points', () => {
  assert.equal(ans('what is the distance between 1 comma 2 and 4 comma 6').answer[0], 5);
  assert.deepEqual(ans('midpoint of (2, 4) and (8, 10)').answer, [5, 7]);
  assert.equal(ans('slope between (1,2) and (3,8)').answer[0], 3);
  assert.deepEqual(ans('equation of the line through (1,2) and (3,8)').answer, [3, -1]);
});

test('equations of any kind are solved, in words or symbols', () => {
  assert.deepEqual(ans('solve 2x + 3 = 11').answer, [4]);
  assert.deepEqual(ans('3x minus 7 equals 2x plus 5').answer, [12]);
  assert.deepEqual(ans('x squared minus 4 equals 0').answer, [-2, 2]);
  assert.deepEqual(solveEquation('x^2 + 2x + 5 = 0').answer, []); // no real solutions
  assert.match(solveEquation('x^2 + 2x + 5 = 0').say, /no real solutions/);
  near(ans('sin(x) = 0.5').answer.find((r) => r > 0), Math.PI / 6, 1e-6);
  assert.equal(solveEquation('y = 2x'), null); // that's a graph, not an equation to solve
});

test('arithmetic, percents, number facts, and statistics', () => {
  assert.equal(ans('what is 15 times 12').answer[0], 180);
  near(ans('what is three fourths plus two fifths').answer[0], 1.15);
  assert.equal(ans('what is 15 percent of 80').answer[0], 12);
  assert.equal(ans('20 is what percent of 80').answer[0], 25);
  assert.equal(ans('gcf of 12 and 18').answer[0], 6);
  assert.equal(ans('lcm of 4 and 6').answer[0], 12);
  assert.match(ans('is 91 prime').say, /7 times 13/);
  assert.match(ans('mean median and mode of 2, 3, 3, 8').say, /mean is the sum, 16, divided by 4, which is 4.*average to 3.*mode is 3/i);
  assert.equal(ans('x^2 + 1 when x = 3').answer[0], 10);
  assert.deepEqual(simplifyRadical(50), { out: 5, in: 2 });
  assert.deepEqual(asFraction(0.75), { n: 3, d: 4 });
});

test('geometry and calculus questions', () => {
  near(ans('area of a circle with radius 3').answer[0], 9 * Math.PI, 1e-9);
  assert.equal(ans('perimeter of a rectangle 5 by 3').answer[0], 16);
  assert.equal(ans('hypotenuse with legs 5 and 12').answer[0], 13);
  near(ans('volume of a cylinder with radius 2 and height 5').answer[0], 20 * Math.PI, 1e-9);
  assert.match(ans('derivative of x cubed minus 3x').say, /3x squared minus 3/);
  near(ans('integral of x squared from 0 to 3').answer[0], 9, 1e-6);
});

test('ideas are explained whatever the wording, typos included', () => {
  const id = (q) => ans(q)?.concept?.id;
  assert.equal(id('distance formula'), 'distance-formula');
  assert.equal(id('distnace formula'), 'distance-formula');
  assert.equal(id('whats the mid point formula'), 'midpoint');
  assert.equal(id('explain the discriminat'), 'discriminant');
  assert.equal(id('what is a function'), 'function');
  assert.equal(id('pythagoras theorem'), 'pythagorean');
});

test('anything that is not math is recognized as off-topic', () => {
  for (const q of ['what is the capital of france', 'tell me about photosynthesis', 'how are you today']) {
    assert.equal(ans(q), null, q);
    assert.equal(soundsLikeMath(q), false, q);
  }
});

console.log(`\n${passed} tests passed${failed ? `, ${failed} failed` : ''}.`);
if (failed) process.exit(1);
