// Automated tests for the curriculum module.
// Run with:  node tests/curriculum.test.mjs
import assert from 'node:assert/strict';
import { TOPICS, wordsToDigits, extractNumbers, problemFromText, detectTopic } from '../js/curriculum.js';
import { parseChoice } from '../js/subjects/kit.js';

globalThis.window = { isSecureContext: true };
const { Voice } = await import('../js/voice.js');

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`  ✓ ${name}`); };

console.log('Curriculum tests');

test(`${TOPICS.length * 600} generated problems across ${TOPICS.length} skills accept their own answers`, () => {
  for (const t of TOPICS) {
    t.lesson();
    for (const level of [1, 2, 3]) {
      for (let i = 0; i < 200; i++) {
        const p = t.generate(level);
        const answer = Array.isArray(p.answer) ? p.answer.join(' and ') : p.answers ? p.answers.join(', ') : p.choices ? 'ABCD'[p.answer] : p.answerText;
        const r = t.check(p, answer);
        assert.ok(r.correct, `${t.id} L${level}: "${p.prompt}" rejected "${answer}"`);
        assert.ok(t.hints(p).length >= 2);
        assert.ok(t.solve(p).length >= 1);
      }
    }
  }
});

test('wrong answers are rejected', () => {
  for (const t of TOPICS) {
    const p = t.generate(2);
    const wrong = p.choices ? 'ABCD'[(p.answer + 1) % p.choices.length]  : '99999';
    assert.notEqual(t.check(p, wrong).correct, true, t.id); // wrong, or not understood as an answer
  }
});

test('spoken numbers become digits', () => {
  assert.equal(wordsToDigits('negative three over four'), '-3/4');
  assert.match(wordsToDigits('x equals twenty five'), /25/);
  assert.equal(extractNumbers('three fourths')[0].value, 0.75);
  assert.equal(extractNumbers('one hundred and five')[0].value, 105);
});

test('problems are recognized from screen text', () => {
  assert.equal(problemFromText('Solve 3x + 5 = 20').answer, 5);
  assert.deepEqual(problemFromText('x^2 + 5x + 6 = 0').answer.sort((a, b) => a - b), [-3, -2]);
  assert.equal(problemFromText('1/2 + 1/3').answerText, '5/6');
  assert.equal(problemFromText('hello world'), null);
});

test('topics are detected from text', () => {
  assert.equal(detectTopic('find the slope of the line').id, 'slope');
  assert.equal(detectTopic('distance formula').id, 'distance');
  assert.equal(detectTopic('pythagorean theorum').id, 'pythagorean'); // misspelled
  assert.equal(detectTopic('photosynthesis'), null); // math only
});

test('unsimplified fractions are accepted with a reminder', () => {
  const f = TOPICS.find((t) => t.id === 'fractions');
  const p = { a: 1, b: 4, c: 1, d: 4, answer: 0.5, answerText: '1/2' };
  const r = f.check(p, '2/4');
  assert.ok(r.correct && r.note);
});

test('math only, spanning first grade to college, in every area', () => {
  const areas = ['Numbers', 'Algebra', 'Geometry', 'Graphs', 'Calculus'];
  for (const t of TOPICS) assert.ok(areas.includes(t.subject), `${t.id} is in ${t.subject}`);
  for (const a of areas) assert.ok(TOPICS.some((t) => t.subject === a), `no skills in ${a}`);
  const grades = TOPICS.map((t) => t.grade);
  assert.ok(Math.min(...grades) <= 1 && Math.max(...grades) >= 13);
});

test('multiple-choice answers are understood however they are said', () => {
  const c = ['Parabola', 'Hyperbola', 'Straight line', 'Circle'];
  assert.equal(parseChoice('B', c), 1);
  assert.equal(parseChoice('I think the answer is c.', c), 2);
  assert.equal(parseChoice('bee', c), 1);
  assert.equal(parseChoice("it's a hyperbola", c), 1);
  assert.equal(parseChoice('the last one', c), 3);
  assert.equal(parseChoice('265', ['220 g', '265 g', '300 g', '330 g']), 1);
  assert.equal(parseChoice('give me another question', c), null);
});

test('voice ignores its own echo and backchannel, but not real interruptions', () => {
  const v = new Voice();
  v.recentSpeech = [{ text: 'To add fractions, the pieces have to be the same size.', until: Date.now() + 10000 }];
  assert.equal(v.isEcho('the pieces have to be the same size'), true);
  assert.equal(v.isEcho('wait why do they have to match'), false);
  assert.equal(v.ownWords('the pieces wait'), 'wait');
});

console.log(`\n${passed} tests passed`);
