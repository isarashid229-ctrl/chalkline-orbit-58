// Automated tests for the curriculum module.
// Run with:  node tests/curriculum.test.mjs
import assert from 'node:assert/strict';
import { TOPICS, wordsToDigits, extractNumbers, problemFromText, detectTopic } from '../js/curriculum.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`  ✓ ${name}`); };

console.log('Curriculum tests');

test('4,200 generated problems accept their own answers', () => {
  for (const t of TOPICS) {
    t.lesson();
    for (const level of [1, 2, 3]) {
      for (let i = 0; i < 200; i++) {
        const p = t.generate(level);
        const answer = Array.isArray(p.answer) ? p.answer.join(' and ') : p.answerText;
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
    const wrong = t.id === 'binary' && p.mode === 'toBinary' ? '1' : '99999';
    assert.equal(t.check(p, wrong).correct, false, t.id);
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
  assert.equal(detectTopic('convert this binary number').id, 'binary');
  assert.equal(detectTopic('for i in range(10):').id, 'loops');
});

test('unsimplified fractions are accepted with a reminder', () => {
  const f = TOPICS.find((t) => t.id === 'fractions');
  const p = { a: 1, b: 4, c: 1, d: 4, answer: 0.5, answerText: '1/2' };
  const r = f.check(p, '2/4');
  assert.ok(r.correct && r.note);
});

console.log(`\n${passed} tests passed`);
