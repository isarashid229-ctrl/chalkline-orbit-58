// kit.js
// Building blocks for skills, so every subject works the same way in the tutor.
//
//  numericTopic: problems generated fresh every time, with a number answer
//                (math, physics, chemistry calculations…).
//  bankTopic:    hand-written questions (multiple choice or short answer)
//                for reading, writing, grammar, biology, test prep…

import { extractNumbers, close, pick } from './parse.js';

const plain = (s) => ` ${String(s).toLowerCase().replace(/[^a-z0-9.\-/ ]+/g, ' ').replace(/\s+/g, ' ').trim()} `;

/* ---------------- answers to multiple-choice questions ---------------- */
const SPOKEN_LETTER = { ay: 'a', eh: 'a', bee: 'b', be: 'b', see: 'c', sea: 'c', si: 'c', dee: 'd', the: null };
const ORDINAL = { first: 0, second: 1, third: 2, fourth: 3 };

/** Work out which choice (0–3) the learner picked, or null if they didn't pick one. */
const letters = (s) => ` ${String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()} `;

export function parseChoice(text, choices) {
  const t = letters(text);
  const toIdx = (l) => (l ? 'abcd'.indexOf(l) : -1);
  let m = t.match(/^ \(?([a-d])\)? $/);
  if (m) return toIdx(m[1]);
  m = t.match(/(?:answer|option|letter|choice|pick|choose|go with|it s|its|is|say|guess) \(?([a-d]|ay|bee|see|sea|dee)\)? $/);
  if (m) { const l = SPOKEN_LETTER[m[1]] ?? m[1]; if (toIdx(l) >= 0) return toIdx(l); }
  m = t.match(/^ (?:letter |option |choice )?(bee|see|sea|dee) $/);
  if (m) return toIdx(SPOKEN_LETTER[m[1]]);
  const words = t.trim().split(' ');
  if (words.length <= 6) {
    m = t.match(/\b(first|second|third|fourth|last)\b/);
    if (m) return m[1] === 'last' ? choices.length - 1 : ORDINAL[m[1]];
  }
  // They said the answer itself instead of the letter.
  const hits = choices.map((c, i) => [i, letters(c)]).filter(([, c]) => c.trim().length >= 2 && t.includes(c));
  if (hits.length === 1) return hits[0][0];
  if (hits.length > 1) return hits.sort((a, b) => b[1].length - a[1].length)[0][0];
  // A number answer that matches exactly one numeric choice ("265" for "265 g").
  const nums = (s) => (String(s).match(/-?\d+(\.\d+)?/g) || []).map(Number);
  const said = nums(text);
  if (said.length === 1) {
    const match = choices.map((c, i) => [i, nums(c)[0]]).filter(([, n]) => n === said[0]);
    if (match.length === 1) return match[0][0];
  }
  return null;
}

/* ---------------- generated number problems ---------------- */
/**
 * def.gen(level) returns { prompt, board, answer, tol?, rel?, answers?, steps: [[say, show], …], hints: […] }
 *   answers: several numbers expected in order (e.g. x and y).
 *   steps:   worked solution, each a spoken line and a line to write on the board.
 */
export function numericTopic(def) {
  return {
    kind: 'numeric',
    prereqs: [],
    benchmarkSeconds: 70,
    ...def,
    lesson() { return def.lesson; },
    generate(level) {
      const g = def.gen(level);
      const answerText = g.answerText ?? (g.answers ? g.answers.join(', ') : String(g.answer));
      return { topic: def.id, level, ...g, answerText };
    },
    check(p, text) {
      const nums = extractNumbers(text).map((n) => n.value);
      if (!nums.length) return { understood: false };
      const ok = (v, want) => !!(close(v, want, p.rel ? Math.abs(want) * p.rel : p.tol ?? 1e-6) || (p.percentOk && close(v / 100, want, 1e-6)));
      if (p.answers) {
        const got = nums.slice(-p.answers.length);
        if (got.length < p.answers.length) return { understood: true, correct: false, partial: p.answers.some((w) => ok(got[0], w)), needs: p.answers.length };
        return { understood: true, correct: p.answers.every((w, i) => ok(got[i], w)) };
      }
      return { understood: true, correct: ok(nums[nums.length - 1], p.answer) };
    },
    hints(p) { return p.hints?.length ? p.hints : ['Write down what you know and what you need to find.', 'Which formula connects those?', 'Plug in the numbers carefully and check your units.']; },
    solve(p) {
      const steps = p.steps.map(([say, show], i) => ({ say, draw: [{ t: 'formula', text: show, size: 36, color: i === p.steps.length - 1 ? 'green' : 'ink', box: i === p.steps.length - 1 }] }));
      if (steps.length) steps[0].draw.unshift({ t: 'para', text: p.board || p.prompt, color: 'blue', size: 28 });
      return steps;
    },
  };
}

/* ---------------- hand-written question banks ---------------- */
const recent = new Map();

/**
 * def.questions: [{ l: 1|2|3, q, c?: [choices], a: index | number | 'text', accept?: [alternatives], hint, why }]
 */
export function bankTopic(def) {
  return {
    kind: 'bank',
    prereqs: [],
    benchmarkSeconds: 45,
    ...def,
    lesson() { return def.lesson; },
    generate(level) {
      let pool = def.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.l === level);
      for (let d = 1; !pool.length && d < 3; d++) pool = def.questions.map((q, i) => ({ q, i })).filter(({ q }) => Math.abs(q.l - level) === d);
      const seen = recent.get(def.id) || [];
      const fresh = pool.filter(({ i }) => !seen.includes(i));
      const { q, i } = pick(fresh.length ? fresh : pool);
      recent.set(def.id, [...seen, i].slice(-Math.max(1, Math.floor(def.questions.length / 2))));
      const mc = Array.isArray(q.c);
      const answerText = mc ? `${'ABCD'[q.a]}, ${q.c[q.a]}` : String(q.a);
      const longChoices = mc && q.c.some((c) => c.length > 40 || /[.!?]$/.test(c.trim()));
      // Every choice is read aloud, so nothing depends on seeing the board.
      const spoken = mc
        ? longChoices ? `${q.say || q.q} Here are the choices. ${q.c.map((c, k) => `Choice ${'ABCD'[k]}: ${c.replace(/[.!?]+$/, '')}.`).join(' ')} Which one is it?`
          : `${q.say || q.q} Is it… ${q.c.map((c, k) => `${k === q.c.length - 1 ? 'or ' : ''}${'ABCD'[k]}, ${c.replace(/[.,;:!?]+$/, '')}`).join('; ')}?`
        : q.say || q.q;
      return { topic: def.id, level: q.l, qi: i, question: q.q, choices: q.c, answer: q.a, accept: q.accept, answerText, why: q.why, hint: q.hint, prompt: spoken.replace(/_{2,}/g, 'blank') };
    },
    check(p, text) {
      if (p.choices) {
        const idx = parseChoice(text, p.choices);
        if (idx === null || idx < 0) return { understood: false };
        return { understood: true, correct: idx === p.answer, picked: idx };
      }
      if (typeof p.answer === 'number') {
        const nums = extractNumbers(text);
        if (!nums.length) return { understood: false };
        return { understood: true, correct: close(nums[nums.length - 1].value, p.answer, 0.011) };
      }
      const t = plain(text);
      const all = [p.answer, ...(p.accept || [])].map((a) => plain(a).trim());
      if (all.some((a) => t.includes(` ${a} `) || t.trim() === a)) return { understood: true, correct: true };
      return { understood: t.trim().split(' ').length <= 6, correct: false };
    },
    hints(p) {
      return [
        p.choices ? 'Read the question once more and focus on exactly what it asks.' : 'Read the question once more. What is it really asking?',
        p.hint || 'Think about the main rule from the lesson.',
        p.choices ? 'Rule out the choices you know are wrong, then compare the ones left.' : 'Say your best guess. A guess is a great way to learn.',
      ];
    },
    solve(p) {
      const draw = p.choices
        ? [{ t: 'qa', question: p.question, choices: p.choices, highlight: p.answer }]
        : [{ t: 'para', text: p.question }, { t: 'formula', text: String(p.answer), color: 'green', box: true }];
      return [
        { say: `The answer is ${p.choices ? `${'ABCD'[p.answer]}, ${p.choices[p.answer]}` : p.answer}.`, draw },
        { say: p.why, draw: [{ t: 'para', text: p.why, color: 'blue', size: 26 }] },
      ];
    },
  };
}

/** Lesson step helper: say something while writing a few lines on the board. */
export const step = (say, ...draw) => ({ say, draw });
export const title = (text) => ({ t: 'title', text });
export const para = (text, color, size) => ({ t: 'para', text, color, size });
export const formula = (text, color, box) => ({ t: 'formula', text, color, box });
export const bullets = (items, color) => ({ t: 'bullets', items, color });
