// curriculum.js
// The skill library: every topic Chalkline can teach.
// Each topic provides: a whiteboard lesson, a problem generator for three
// difficulty levels, an answer checker, hints, and a worked solution.

const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const nz = (a, b) => { let v; do { v = rand(a, b); } while (v === 0); return v; };
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };

export function simplify(n, d) {
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d);
  return [n / g, d / g];
}
export function fracText(n, d) {
  const [a, b] = simplify(n, d);
  return b === 1 ? `${a}` : `${a}/${b}`;
}
const signed = (v) => (v < 0 ? `- ${Math.abs(v)}` : `+ ${v}`);
const coef = (a) => (a === 1 ? '' : a === -1 ? '-' : `${a}`);

/* ---------- Answer parsing (shared) ---------- */

const SMALL = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const DENOM = { half: 2, halves: 2, third: 3, thirds: 3, fourth: 4, fourths: 4, quarter: 4, quarters: 4, fifth: 5, fifths: 5,
  sixth: 6, sixths: 6, seventh: 7, sevenths: 7, eighth: 8, eighths: 8, ninth: 9, ninths: 9, tenth: 10, tenths: 10, twelfth: 12, twelfths: 12 };

/** Turn spoken words ("negative three over four", "x equals twelve") into digits. */
export function wordsToDigits(text) {
  let words = text.toLowerCase().replace(/[-–—]/g, (m) => (m === '-' ? ' - ' : ' ')).split(/\s+/);
  const out = [];
  let num = null;
  const flush = () => { if (num !== null) { out.push(String(num)); num = null; } };
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/[^a-z0-9./-]/g, '');
    if (w in SMALL) { num = (num ?? 0) + SMALL[w]; }
    else if (w in TENS) { num = (num ?? 0) + TENS[w]; }
    else if (w === 'hundred' && num !== null) { num *= 100; }
    else if (w === 'thousand' && num !== null) { num *= 1000; }
    else if (w in DENOM && num !== null) { out.push(`${num}/${DENOM[w]}`); num = null; }
    else if (w === 'and' && num !== null) { /* "one hundred and five" */ }
    else {
      flush();
      if (w === 'negative' || w === 'minus') out.push('-');
      else if (w === 'over' || w === 'divided') out.push('/');
      else if (w === 'by' && out[out.length - 1] === '/') { /* "divided by" */ }
      else if (w === 'point') out.push('.');
      else out.push(words[i]);
    }
  }
  flush();
  return out.join(' ').replace(/-\s+(\d)/g, '-$1').replace(/(\d)\s*\/\s*(\d)/g, '$1/$2').replace(/(\d)\s*\.\s*(\d)/g, '$1.$2');
}

/** Extract every number (integer, decimal, or fraction) from an answer string. */
export function extractNumbers(text) {
  const clean = wordsToDigits(text).replace(/[−–]/g, '-');
  const matches = clean.match(/-?\d+(\.\d+)?(\/-?\d+)?/g) || [];
  return matches.map((m) => {
    if (m.includes('/')) { const [n, d] = m.split('/').map(Number); return { value: n / d, n, d, raw: m }; }
    return { value: Number(m), raw: m };
  });
}

const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

/* ---------- Topics ---------- */

export const TOPICS = [
  /* ===== Fractions ===== */
  {
    id: 'fractions', name: 'Adding Fractions', subject: 'Math', grade: 5, prereqs: [], benchmarkSeconds: 60,
    keywords: ['fraction', 'denominator', 'numerator', 'common denominator', 'simplify'],
    lesson() {
      return [
        { say: "Let's talk about fractions. A fraction is part of a whole. The bottom number, the denominator, tells us how many equal pieces the whole is cut into. The top number, the numerator, tells us how many of those pieces we have.",
          draw: [
            { t: 'title', text: 'Adding Fractions' },
            { t: 'frac', n: 3, d: 4, x: 140, y: 230, size: 64 },
            { t: 'arrow', x1: 330, y1: 185, x2: 200, y2: 195, color: 'blue' },
            { t: 'write', text: 'numerator (how many)', x: 340, y: 195, size: 28, color: 'blue' },
            { t: 'arrow', x1: 330, y1: 285, x2: 200, y2: 275, color: 'red' },
            { t: 'write', text: 'denominator (equal parts)', x: 340, y: 295, size: 28, color: 'red' },
            { t: 'bar', x: 140, y: 360, w: 360, h: 60, parts: 4, filled: 3 },
          ] },
        { say: "To add fractions, the pieces have to be the same size. So first we find a common denominator. For one half plus one third, both two and three go into six.",
          draw: [
            { t: 'write', text: '1/2 + 1/3', x: 680, y: 200, size: 40 },
            { t: 'write', text: '×3     ×2', x: 680, y: 250, size: 26, color: 'green' },
            { t: 'write', text: '= 3/6 + 2/6', x: 680, y: 310, size: 40 },
          ] },
        { say: "Now the pieces match, so we add the tops and keep the bottom. Three sixths plus two sixths is five sixths. Last step, always check if you can simplify. Five sixths is already as simple as it gets.",
          draw: [
            { t: 'write', text: '= 5/6', x: 680, y: 380, size: 48, color: 'green' },
            { t: 'circle', x: 730, y: 368, r: 52 },
            { t: 'write', text: 'Add tops, keep the bottom, then simplify.', x: 140, y: 520, size: 30, color: 'blue' },
          ] },
      ];
    },
    generate(level) {
      let a, b, c, d;
      if (level === 1) { d = b = rand(3, 9); a = rand(1, b - 2); c = rand(1, b - a - 1 || 1); }
      else if (level === 2) { b = pick([2, 3, 4, 5]); d = b * pick([2, 3]); a = rand(1, b - 1); c = rand(1, d - 1); }
      else { b = pick([3, 4, 5, 6]); d = pick([4, 5, 7, 8].filter((x) => x !== b)); a = rand(1, b - 1); c = rand(1, d - 1); }
      const n = a * d + c * b, den = b * d;
      return { topic: 'fractions', level, a, b, c, d, answer: n / den, answerText: fracText(n, den),
        prompt: `What is ${a}/${b} + ${c}/${d}? Give your answer as a fraction in simplest form.`, board: `${a}/${b} + ${c}/${d} = ?` };
    },
    check(p, text) {
      const nums = extractNumbers(text);
      if (!nums.length) return { understood: false };
      const last = nums[nums.length - 1];
      if (!close(last.value, p.answer)) return { understood: true, correct: false };
      if (last.d) { const [sn, sd] = simplify(last.n, last.d); if (sn !== last.n || sd !== last.d) return { understood: true, correct: true, note: `That's the right amount! It simplifies to ${p.answerText}, so always check for a common factor.` }; }
      return { understood: true, correct: true };
    },
    hints(p) {
      const lcm = (p.b * p.d) / gcd(p.b, p.d);
      return [
        p.b === p.d ? 'The denominators already match, so you can add the numerators straight away.' : `The denominators are ${p.b} and ${p.d}. What is the smallest number they both divide into?`,
        p.b === p.d ? `Add ${p.a} and ${p.c}, and keep ${p.b} on the bottom.` : `Use ${lcm} as the common denominator. Rewrite each fraction out of ${lcm}.`,
        'Once you add the numerators, check whether the top and bottom share a factor you can divide out.',
      ];
    },
    solve(p) {
      const l = (p.b * p.d) / gcd(p.b, p.d), n1 = p.a * (l / p.b), n2 = p.c * (l / p.d);
      return [
        { say: `First get a common denominator. The least common multiple of ${p.b} and ${p.d} is ${l}.`, draw: [{ t: 'write', text: `${p.a}/${p.b} + ${p.c}/${p.d}`, x: 120, y: 170, size: 40 }, { t: 'write', text: `= ${n1}/${l} + ${n2}/${l}`, x: 120, y: 240, size: 40 }] },
        { say: `Add the numerators: ${n1} plus ${n2} is ${n1 + n2}. So we have ${n1 + n2} over ${l}.`, draw: [{ t: 'write', text: `= ${n1 + n2}/${l}`, x: 120, y: 310, size: 40 }] },
        { say: fracText(n1 + n2, l) === `${n1 + n2}/${l}` ? `That's already in simplest form, so the answer is ${p.answerText}.` : `Now simplify. That gives ${p.answerText}.`, draw: [{ t: 'write', text: `= ${p.answerText}`, x: 120, y: 380, size: 48, color: 'green' }, { t: 'underline', x: 120, y: 395, w: 200 }] },
      ];
    },
  },

  /* ===== Binary ===== */
  {
    id: 'binary', name: 'Binary Numbers', subject: 'Computer Science', grade: 6, prereqs: [], benchmarkSeconds: 50,
    keywords: ['binary', 'bit', 'bits', 'byte', 'base 2', 'base-2'],
    lesson() {
      return [
        { say: "Computers store everything using just two digits: zero and one. That's called binary, or base two. Each spot is worth double the spot to its right.",
          draw: [
            { t: 'title', text: 'Binary Numbers' },
            { t: 'cells', x: 160, y: 180, values: ['8', '4', '2', '1'], color: 'blue', size: 34 },
            { t: 'cells', x: 160, y: 260, values: ['1', '0', '1', '1'], size: 40 },
            { t: 'write', text: 'place values', x: 560, y: 220, size: 28, color: 'blue' },
            { t: 'write', text: 'bits', x: 560, y: 300, size: 28 },
          ] },
        { say: "To read a binary number, add up the place values where there's a one. Here we have an eight, no four, a two, and a one. Eight plus two plus one is eleven.",
          draw: [
            { t: 'write', text: '8 + 0 + 2 + 1 = 11', x: 160, y: 420, size: 44, color: 'green' },
            { t: 'circle', x: 520, y: 408, r: 40 },
          ] },
        { say: "Going the other way, start with the biggest place value that fits, write a one, subtract, and keep going. Practice a few and it becomes automatic.",
          draw: [{ t: 'write', text: 'Biggest place value that fits → 1, subtract, repeat', x: 160, y: 520, size: 28, color: 'blue' }] },
      ];
    },
    generate(level) {
      if (level === 3) {
        const v = rand(9, 60);
        return { topic: 'binary', level, mode: 'toBinary', value: v, answer: v.toString(2), answerText: v.toString(2),
          prompt: `Write the decimal number ${v} in binary.`, board: `${v} in binary = ?` };
      }
      const bits = level === 1 ? 4 : 8;
      const v = level === 1 ? rand(3, 15) : rand(20, 255);
      const b = v.toString(2).padStart(bits, '0');
      return { topic: 'binary', level, mode: 'toDecimal', value: v, bits: b, answer: v, answerText: String(v),
        prompt: `What is the binary number ${b} in decimal?`, board: `${b}₂ = ?` };
    },
    check(p, text) {
      if (p.mode === 'toBinary') {
        const m = wordsToDigits(text).replace(/\s+/g, '').match(/[01]{2,}/);
        if (!m) return { understood: false };
        return { understood: true, correct: parseInt(m[0], 2) === p.value };
      }
      const nums = extractNumbers(text);
      if (!nums.length) return { understood: false };
      return { understood: true, correct: close(nums[nums.length - 1].value, p.answer) };
    },
    hints(p) {
      if (p.mode === 'toBinary') return ['List the place values: 32, 16, 8, 4, 2, 1.', `Find the biggest place value that fits into ${p.value}, write a 1 there, and subtract.`, 'Keep going with what is left. Every place value you skip gets a 0.'];
      const n = p.bits.length;
      return [`Write the place values over each bit: ${Array.from({ length: n }, (_, i) => 2 ** (n - 1 - i)).join(', ')}.`, 'Only count the place values that sit above a 1.', 'Add those place values together.'];
    },
    solve(p) {
      if (p.mode === 'toBinary') {
        let rest = p.value; const parts = [];
        for (let pv = 32; pv >= 1; pv /= 2) if (pv <= rest) { parts.push(pv); rest -= pv; }
        return [
          { say: `Break ${p.value} into powers of two: ${parts.join(' plus ')}.`, draw: [{ t: 'write', text: `${p.value} = ${parts.join(' + ')}`, x: 120, y: 180, size: 40 }] },
          { say: `Put a one in each of those places and zeros everywhere else. That gives ${p.answerText}.`, draw: [{ t: 'write', text: `= ${p.answerText}₂`, x: 120, y: 260, size: 48, color: 'green' }] },
        ];
      }
      const n = p.bits.length, pvs = Array.from({ length: n }, (_, i) => 2 ** (n - 1 - i));
      const used = pvs.filter((_, i) => p.bits[i] === '1');
      return [
        { say: 'Write the place value above each bit.', draw: [{ t: 'cells', x: 100, y: 160, values: pvs.map(String), color: 'blue', size: n > 4 ? 26 : 34 }, { t: 'cells', x: 100, y: 230, values: p.bits.split(''), size: 34 }] },
        { say: `Add the place values that have a one: ${used.join(' plus ')} equals ${p.value}.`, draw: [{ t: 'write', text: `${used.join(' + ')} = ${p.value}`, x: 100, y: 360, size: 40, color: 'green' }] },
      ];
    },
  },

  /* ===== Linear equations ===== */
  {
    id: 'linear', name: 'Solving Linear Equations', subject: 'Math', grade: 7, prereqs: [], benchmarkSeconds: 75,
    keywords: ['equation', 'solve for x', 'solve', 'variable', 'isolate', 'linear'],
    lesson() {
      return [
        { say: "An equation is like a balanced scale. Whatever you do to one side, you have to do to the other so it stays balanced. Our goal is to get x by itself.",
          draw: [{ t: 'title', text: 'Solving Linear Equations' }, { t: 'write', text: '2x + 3 = 11', x: 300, y: 180, size: 52 }, { t: 'line', x1: 280, y1: 205, x2: 640, y2: 205, color: 'gray', width: 1 }] },
        { say: "Undo things in reverse order. Get rid of the plus three first by subtracting three from both sides. That leaves two x equals eight.",
          draw: [{ t: 'write', text: '−3      −3', x: 380, y: 245, size: 30, color: 'red' }, { t: 'write', text: '2x = 8', x: 360, y: 310, size: 52 }] },
        { say: "Now x is being multiplied by two, so divide both sides by two. x equals four.",
          draw: [{ t: 'write', text: '÷2     ÷2', x: 360, y: 355, size: 30, color: 'red' }, { t: 'write', text: 'x = 4', x: 380, y: 425, size: 56, color: 'green' }, { t: 'circle', x: 440, y: 410, r: 60 }] },
        { say: "Always check by plugging it back in. Two times four plus three is eleven. It works.",
          draw: [{ t: 'write', text: 'Check: 2(4) + 3 = 11 ✓', x: 300, y: 530, size: 34, color: 'blue' }] },
      ];
    },
    generate(level) {
      const x = nz(-9, 12);
      if (level === 1) { const b = nz(-15, 20), c = x + b; return { topic: 'linear', level, a: 1, b, c, x, answer: x, answerText: String(x), prompt: `Solve for x: x ${signed(b)} = ${c}`, board: `x ${signed(b)} = ${c}` }; }
      if (level === 2) { const a = pick([2, 3, 4, 5, 6, -2, -3]), b = nz(-12, 15), c = a * x + b; return { topic: 'linear', level, a, b, c, x, answer: x, answerText: String(x), prompt: `Solve for x: ${coef(a)}x ${signed(b)} = ${c}`, board: `${coef(a)}x ${signed(b)} = ${c}` }; }
      let a = rand(3, 8), c2 = rand(1, a - 1); const b = nz(-10, 10), d = (a - c2) * x + b;
      return { topic: 'linear', level, a, b, c2, d, x, answer: x, answerText: String(x), prompt: `Solve for x: ${a}x ${signed(b)} = ${coef(c2)}x ${signed(d)}`, board: `${a}x ${signed(b)} = ${coef(c2)}x ${signed(d)}` };
    },
    check(p, text) {
      const nums = extractNumbers(text.replace(/\bx\b\s*(=|equals|is)/i, ' '));
      if (!nums.length) return { understood: false };
      return { understood: true, correct: close(nums[nums.length - 1].value, p.answer) };
    },
    hints(p) {
      if (p.level === 3) return [`Get all the x terms on one side. Try subtracting ${p.c2}x from both sides.`, 'Then move the plain numbers to the other side.', 'Finally, divide by whatever is multiplying x.'];
      return [
        `What is being added to or subtracted from the x term? Undo that first: ${p.b > 0 ? 'subtract' : 'add'} ${Math.abs(p.b)} on both sides.`,
        p.a === 1 ? 'After that, x is already by itself.' : `Then x is multiplied by ${p.a}. Divide both sides by ${p.a}.`,
        'Plug your answer back into the original equation to check it.',
      ];
    },
    solve(p) {
      if (p.level === 3) {
        const a2 = p.a - p.c2, r = p.d - p.b;
        return [
          { say: `Subtract ${p.c2}x from both sides to collect the x terms.`, draw: [{ t: 'write', text: p.board, x: 100, y: 160, size: 40 }, { t: 'write', text: `${coef(a2)}x ${signed(p.b)} = ${p.d}`, x: 100, y: 230, size: 40 }] },
          { say: `${p.b > 0 ? 'Subtract' : 'Add'} ${Math.abs(p.b)} on both sides.`, draw: [{ t: 'write', text: `${coef(a2)}x = ${r}`, x: 100, y: 300, size: 40 }] },
          { say: a2 === 1 ? `So x equals ${p.x}.` : `Divide by ${a2}. x equals ${p.x}.`, draw: [{ t: 'write', text: `x = ${p.x}`, x: 100, y: 380, size: 52, color: 'green' }, { t: 'circle', x: 160, y: 365, r: 60 }] },
        ];
      }
      const steps = [{ say: `Start with ${p.board.replace('-', 'minus ')}. ${p.b > 0 ? 'Subtract' : 'Add'} ${Math.abs(p.b)} on both sides.`,
        draw: [{ t: 'write', text: p.board, x: 100, y: 160, size: 44 }, { t: 'write', text: `${p.b > 0 ? '−' : '+'}${Math.abs(p.b)}`, x: 100, y: 210, size: 28, color: 'red' }, { t: 'write', text: `${coef(p.a)}x = ${p.c - p.b}`, x: 100, y: 270, size: 44 }] }];
      if (p.a !== 1) steps.push({ say: `Divide both sides by ${p.a}.`, draw: [{ t: 'write', text: `÷${p.a}`, x: 100, y: 315, size: 28, color: 'red' }] });
      steps.push({ say: `x equals ${p.x}.`, draw: [{ t: 'write', text: `x = ${p.x}`, x: 100, y: 390, size: 52, color: 'green' }, { t: 'circle', x: 160, y: 375, r: 60 }] });
      return steps;
    },
  },

  /* ===== Loops ===== */
  {
    id: 'loops', name: 'Loops in Code', subject: 'Computer Science', grade: 7, prereqs: [], benchmarkSeconds: 80,
    keywords: ['for loop', 'for i in range', 'range(', 'while', 'loop', 'iteration', 'python'],
    lesson() {
      return [
        { say: "A loop repeats code so you don't have to write it over and over. In Python, a for loop with range counts through numbers for you.",
          draw: [{ t: 'title', text: 'Loops in Code' }, { t: 'code', x: 100, y: 150, lines: ['total = 0', 'for i in range(1, 5):', '    total += i', 'print(total)'] }] },
        { say: "Here's the tricky part. Range one to five starts at one and stops before five. So i takes the values one, two, three, and four. Five is never included.",
          draw: [{ t: 'write', text: 'range(1, 5) → 1, 2, 3, 4', x: 560, y: 190, size: 32, color: 'red' }, { t: 'write', text: '(stops BEFORE 5)', x: 560, y: 235, size: 26, color: 'red' }] },
        { say: "The best way to understand a loop is to trace it in a table. Each time through, add i to the total. One, then three, then six, then ten. So it prints ten.",
          draw: [
            { t: 'write', text: 'i:', x: 560, y: 320, size: 30, color: 'blue' }, { t: 'write', text: '1    2    3    4', x: 640, y: 320, size: 30 },
            { t: 'write', text: 'total:', x: 520, y: 380, size: 30, color: 'blue' }, { t: 'write', text: '1    3    6    10', x: 640, y: 380, size: 30 },
            { t: 'write', text: 'prints 10', x: 640, y: 460, size: 40, color: 'green' },
          ] },
      ];
    },
    generate(level) {
      if (level === 1) { const n = rand(3, 12); return { topic: 'loops', level, answer: n, answerText: String(n), code: ['count = 0', `for i in range(${n}):`, '    count += 1', 'print(count)'], prompt: `How many times does this loop run, and what does it print? for i in range(${n}): count += 1.` }; }
      if (level === 2) {
        const a = rand(1, 4), b = a + rand(3, 6), s = pick([1, 2]);
        let t = 0; for (let i = a; i < b; i += s) t += i;
        const rng = s === 1 ? `range(${a}, ${b})` : `range(${a}, ${b}, ${s})`;
        return { topic: 'loops', level, answer: t, answerText: String(t), a, b, s, code: ['total = 0', `for i in ${rng}:`, '    total += i', 'print(total)'], prompt: `What does this print? total starts at 0, then for i in ${rng}, add i to total.` };
      }
      const n = rand(2, 5), m = rand(2, 4);
      return { topic: 'loops', level, answer: n * m, answerText: String(n * m), n, m, code: ['count = 0', `for i in range(${n}):`, `    for j in range(${m}):`, '        count += 1', 'print(count)'], prompt: `Nested loops! What does this print? Outer loop range(${n}), inner loop range(${m}), count goes up by one each time.` };
    },
    check(p, text) {
      const nums = extractNumbers(text);
      if (!nums.length) return { understood: false };
      return { understood: true, correct: close(nums[nums.length - 1].value, p.answer) };
    },
    hints(p) {
      if (p.level === 1) return ['range(n) starts at 0 and stops before n.', 'Count the values: 0, 1, 2, … up to n − 1. How many is that?', 'range(n) always runs exactly n times.'];
      if (p.level === 2) return ['List every value i takes. Remember range stops before the end number.', p.s === 2 ? 'The third number in range is the step. It jumps by 2.' : 'The step is 1, so it goes up one at a time.', 'Add up all the values of i.'];
      return ['The inner loop runs completely for every single pass of the outer loop.', `The inner loop runs ${p.m} times each pass.`, `How many passes does the outer loop make? Multiply.`];
    },
    solve(p) {
      const draw = [{ t: 'code', x: 80, y: 140, lines: p.code }];
      if (p.level === 1) return [{ say: `range of ${p.answer} gives zero through ${p.answer - 1}. That's ${p.answer} values, so the loop runs ${p.answer} times and prints ${p.answer}.`, draw: [...draw, { t: 'write', text: `i = 0 … ${p.answer - 1}  → ${p.answer} times`, x: 560, y: 220, size: 32 }, { t: 'write', text: `prints ${p.answer}`, x: 560, y: 300, size: 44, color: 'green' }] }];
      if (p.level === 2) {
        const vals = []; for (let i = p.a; i < p.b; i += p.s) vals.push(i);
        return [
          { say: `List the values of i: ${vals.join(', ')}.`, draw: [...draw, { t: 'write', text: `i: ${vals.join(', ')}`, x: 560, y: 200, size: 32 }] },
          { say: `Add them up: ${vals.join(' plus ')} is ${p.answer}.`, draw: [{ t: 'write', text: `${vals.join(' + ')} = ${p.answer}`, x: 560, y: 270, size: 32, color: 'green' }] },
        ];
      }
      return [{ say: `The outer loop runs ${p.n} times, and each time the inner loop runs ${p.m} times. ${p.n} times ${p.m} is ${p.answer}.`, draw: [...draw, { t: 'write', text: `${p.n} × ${p.m} = ${p.answer}`, x: 560, y: 260, size: 44, color: 'green' }] }];
    },
  },

  /* ===== Slope ===== */
  {
    id: 'slope', name: 'Slope of a Line', subject: 'Math', grade: 8, prereqs: ['fractions'], benchmarkSeconds: 70,
    keywords: ['slope', 'rise over run', 'rise', 'run', 'y = mx', 'y=mx', 'gradient', 'rate of change'],
    lesson() {
      return [
        { say: "Slope measures how steep a line is. It's the rise over the run. How far up the line goes, divided by how far across it goes.",
          draw: [{ t: 'title', text: 'Slope of a Line' }, { t: 'axes', x: 80, y: 110, w: 420, h: 420, min: -1, max: 9 }, { t: 'point', gx: 1, gy: 2, label: '(1, 2)' }, { t: 'point', gx: 4, gy: 8, label: '(4, 8)' }, { t: 'plot', fn: 'x=>2*x', color: 'blue' }] },
        { say: "Going from the first point to the second, we move across three and up six.",
          draw: [{ t: 'gline', x1: 1, y1: 2, x2: 4, y2: 2, color: 'red' }, { t: 'gline', x1: 4, y1: 2, x2: 4, y2: 8, color: 'green' }, { t: 'glabel', gx: 2.5, gy: 1.3, text: 'run = 3', color: 'red' }, { t: 'glabel', gx: 4.3, gy: 5, text: 'rise = 6', color: 'green' }] },
        { say: "So the slope is six over three, which is two. The formula is change in y over change in x. A positive slope goes up to the right, a negative one goes down.",
          draw: [{ t: 'write', text: 'm = (y₂ − y₁) / (x₂ − x₁)', x: 560, y: 220, size: 32 }, { t: 'write', text: '= (8 − 2) / (4 − 1)', x: 560, y: 290, size: 32 }, { t: 'write', text: '= 6/3 = 2', x: 560, y: 360, size: 44, color: 'green' }] },
      ];
    },
    generate(level) {
      let x1 = rand(-5, 5), y1 = rand(-5, 5), dx, dy;
      if (level === 1) { dx = rand(1, 4); dy = dx * nz(-3, 3); }
      else if (level === 2) { dx = rand(2, 5); dy = nz(-7, 7); if (dy % dx === 0) dy += 1; }
      else { dx = nz(-6, 6); dy = nz(-9, 9); }
      const x2 = x1 + dx, y2 = y1 + dy;
      return { topic: 'slope', level, x1, y1, x2, y2, answer: dy / dx, answerText: fracText(dy, dx), prompt: `Find the slope of the line through (${x1}, ${y1}) and (${x2}, ${y2}).`, board: `(${x1}, ${y1}) and (${x2}, ${y2})` };
    },
    check(p, text) {
      const nums = extractNumbers(text);
      if (!nums.length) return { understood: false };
      return { understood: true, correct: close(nums[nums.length - 1].value, p.answer, 0.011) };
    },
    hints(p) {
      return [`Slope is change in y over change in x.`, `Change in y: ${p.y2} minus ${p.y1}. Change in x: ${p.x2} minus ${p.x1}.`, 'Divide, then simplify. Watch your negative signs.'];
    },
    solve(p) {
      const dy = p.y2 - p.y1, dx = p.x2 - p.x1;
      return [
        { say: 'Use the slope formula: change in y over change in x.', draw: [{ t: 'write', text: 'm = (y₂ − y₁) / (x₂ − x₁)', x: 100, y: 170, size: 36 }] },
        { say: `That's ${p.y2} minus ${p.y1} over ${p.x2} minus ${p.x1}, which is ${dy} over ${dx}.`, draw: [{ t: 'write', text: `= (${p.y2} − ${p.y1}) / (${p.x2} − ${p.x1}) = ${dy}/${dx}`, x: 100, y: 240, size: 36 }] },
        { say: `Simplified, the slope is ${p.answerText.replace('-', 'negative ')}.`, draw: [{ t: 'write', text: `m = ${p.answerText}`, x: 100, y: 320, size: 52, color: 'green' }] },
      ];
    },
  },

  /* ===== Pythagorean theorem ===== */
  {
    id: 'pythagorean', name: 'Pythagorean Theorem', subject: 'Math', grade: 8, prereqs: [], benchmarkSeconds: 80,
    keywords: ['pythagorean', 'hypotenuse', 'right triangle', 'a² + b²', 'a^2 + b^2', 'leg'],
    lesson() {
      return [
        { say: "In any right triangle, the two shorter sides are called legs, and the long side across from the right angle is the hypotenuse.",
          draw: [{ t: 'title', text: 'Pythagorean Theorem' }, { t: 'tri', x: 120, y: 480, w: 300, h: 225, labels: ['a = 3', 'b = 4', 'c = 5'] }] },
        { say: "The Pythagorean theorem says a squared plus b squared equals c squared. The legs squared add up to the hypotenuse squared.",
          draw: [{ t: 'write', text: 'a² + b² = c²', x: 560, y: 200, size: 52, color: 'blue' }, { t: 'underline', x: 560, y: 215, w: 300 }] },
        { say: "With legs three and four, that's nine plus sixteen, which is twenty-five. The square root of twenty-five is five, so the hypotenuse is five.",
          draw: [{ t: 'write', text: '3² + 4² = c²', x: 560, y: 290, size: 38 }, { t: 'write', text: '9 + 16 = 25', x: 560, y: 350, size: 38 }, { t: 'write', text: 'c = √25 = 5', x: 560, y: 420, size: 44, color: 'green' }] },
      ];
    },
    generate(level) {
      const [a0, b0, c0] = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [6, 8, 10], [7, 24, 25], [9, 12, 15]]);
      const k = level === 1 ? 1 : pick([1, 2]);
      const a = a0 * k, b = b0 * k, c = c0 * k;
      if (level === 1) return { topic: 'pythagorean', level, mode: 'hyp', a, b, answer: c, answerText: String(c), prompt: `A right triangle has legs ${a} and ${b}. How long is the hypotenuse?` };
      if (level === 2) return { topic: 'pythagorean', level, mode: 'leg', a, c, answer: b, answerText: String(b), prompt: `A right triangle has a hypotenuse of ${c} and one leg of ${a}. How long is the other leg?` };
      const x = rand(2, 9), y = rand(2, 9), h = Math.round(Math.sqrt(x * x + y * y) * 10) / 10;
      return { topic: 'pythagorean', level, mode: 'hyp', a: x, b: y, answer: h, answerText: String(h), prompt: `A right triangle has legs ${x} and ${y}. Find the hypotenuse, rounded to the nearest tenth.` };
    },
    check(p, text) {
      const nums = extractNumbers(text);
      if (!nums.length) return { understood: false };
      return { understood: true, correct: close(nums[nums.length - 1].value, p.answer, 0.051) };
    },
    hints(p) {
      if (p.mode === 'leg') return ['You know the hypotenuse, so c is given. You need a leg.', `Rearrange: b² = c² − a² = ${p.c}² − ${p.a}².`, 'Take the square root at the end.'];
      return ['Square each leg.', `${p.a}² + ${p.b}² = c². Add those two squares.`, 'Take the square root of the total to get c.'];
    },
    solve(p) {
      if (p.mode === 'leg') return [
        { say: `Start with a squared plus b squared equals c squared, and solve for b squared.`, draw: [{ t: 'write', text: `b² = ${p.c}² − ${p.a}²`, x: 100, y: 170, size: 40 }] },
        { say: `${p.c * p.c} minus ${p.a * p.a} is ${p.c * p.c - p.a * p.a}. The square root is ${p.answer}.`, draw: [{ t: 'write', text: `b² = ${p.c * p.c} − ${p.a * p.a} = ${p.c * p.c - p.a * p.a}`, x: 100, y: 240, size: 40 }, { t: 'write', text: `b = ${p.answer}`, x: 100, y: 320, size: 52, color: 'green' }] },
      ];
      const s = p.a * p.a + p.b * p.b;
      return [
        { say: `Square both legs and add: ${p.a * p.a} plus ${p.b * p.b} is ${s}.`, draw: [{ t: 'write', text: `${p.a}² + ${p.b}² = ${p.a * p.a} + ${p.b * p.b} = ${s}`, x: 100, y: 170, size: 40 }] },
        { say: `The hypotenuse is the square root of ${s}, which is ${p.answerText}.`, draw: [{ t: 'write', text: `c = √${s} ${Number.isInteger(p.answer) ? '=' : '≈'} ${p.answerText}`, x: 100, y: 250, size: 52, color: 'green' }] },
      ];
    },
  },

  /* ===== Quadratics ===== */
  {
    id: 'quadratics', name: 'Factoring Quadratics', subject: 'Math', grade: 9, prereqs: ['linear'], benchmarkSeconds: 110,
    keywords: ['quadratic', 'factor', 'x²', 'x^2', 'parabola', 'roots', 'zeros'],
    lesson() {
      return [
        { say: "A quadratic has an x squared term. To solve one equal to zero, we can often factor it into two brackets.",
          draw: [{ t: 'title', text: 'Factoring Quadratics' }, { t: 'write', text: 'x² + 5x + 6 = 0', x: 100, y: 180, size: 48 }] },
        { say: "Look for two numbers that multiply to the last number, six, and add to the middle number, five. Two and three work: two times three is six, two plus three is five.",
          draw: [{ t: 'write', text: '× → 6', x: 120, y: 250, size: 32, color: 'blue' }, { t: 'write', text: '+ → 5', x: 280, y: 250, size: 32, color: 'blue' }, { t: 'write', text: '2 and 3', x: 440, y: 250, size: 36, color: 'green' }, { t: 'write', text: '(x + 2)(x + 3) = 0', x: 100, y: 330, size: 48 }] },
        { say: "If two things multiply to zero, one of them has to be zero. So x plus two is zero or x plus three is zero. That gives x equals negative two or negative three. Those are where the parabola crosses the x axis.",
          draw: [{ t: 'write', text: 'x = −2  or  x = −3', x: 100, y: 420, size: 44, color: 'green' }, { t: 'axes', x: 600, y: 140, w: 340, h: 340, min: -6, max: 4 }, { t: 'plot', fn: 'x=>x*x+5*x+6', color: 'blue' }, { t: 'point', gx: -2, gy: 0 }, { t: 'point', gx: -3, gy: 0 }] },
      ];
    },
    generate(level) {
      let r1, r2;
      if (level === 1) { r1 = rand(1, 6); r2 = rand(1, 6); }
      else { r1 = nz(-7, 7); r2 = nz(-7, 7); }
      const b = -(r1 + r2), c = r1 * r2;
      const bt = b === 0 ? '' : ` ${b < 0 ? '-' : '+'} ${Math.abs(b) === 1 ? '' : Math.abs(b)}x`;
      const eq = `x²${bt} ${signed(c)} = 0`;
      return { topic: 'quadratics', level, r1, r2, b, c, answer: [r1, r2], answerText: r1 === r2 ? `${r1}` : `${r1} and ${r2}`, prompt: `Solve by factoring: ${eq}. What are the two solutions?`, board: eq };
    },
    check(p, text) {
      const nums = extractNumbers(text.replace(/x\s*=/gi, ' '));
      if (!nums.length) return { understood: false };
      const vals = nums.map((n) => n.value);
      const want = [...new Set(p.answer)];
      const hasAll = want.every((w) => vals.some((v) => close(v, w)));
      if (hasAll) return { understood: true, correct: true };
      if (want.length === 2 && vals.length === 1 && want.some((w) => close(w, vals[0]))) return { understood: true, correct: false, partial: true };
      return { understood: true, correct: false };
    },
    hints(p) {
      return [`Find two numbers that multiply to ${p.c} and add to ${p.b}.`, `Write it as (x ${signed(-p.r1)})(x ${signed(-p.r2)}) once you find them, and check by expanding.`, 'Set each bracket equal to zero. The solutions have the opposite sign of the numbers in the brackets.'];
    },
    solve(p) {
      const m1 = -p.r1, m2 = -p.r2;
      return [
        { say: `We need two numbers that multiply to ${p.c} and add to ${p.b}. Those are ${m1} and ${m2}.`, draw: [{ t: 'write', text: p.board, x: 100, y: 170, size: 44 }, { t: 'write', text: `${m1} × ${m2} = ${p.c},  ${m1} + ${m2} = ${p.b}`, x: 100, y: 240, size: 32, color: 'blue' }] },
        { say: 'Factor, then set each bracket to zero.', draw: [{ t: 'write', text: `(x ${signed(m1)})(x ${signed(m2)}) = 0`, x: 100, y: 320, size: 44 }] },
        { say: `So x equals ${p.r1}${p.r1 === p.r2 ? '' : ` or x equals ${p.r2}`}.`, draw: [{ t: 'write', text: p.r1 === p.r2 ? `x = ${p.r1}` : `x = ${p.r1}  or  x = ${p.r2}`, x: 100, y: 410, size: 48, color: 'green' }] },
      ];
    },
  },
];

export const topicById = (id) => TOPICS.find((t) => t.id === id);

/** Find a topic mentioned in free text (speech, typing, or text read from the screen). */
export function detectTopic(text) {
  const t = ` ${text.toLowerCase()} `;
  let best = null, bestScore = 0;
  for (const topic of TOPICS) {
    let score = 0;
    for (const k of topic.keywords) if (t.includes(k)) score += k.length > 6 ? 2 : 1;
    if (t.includes(topic.name.toLowerCase())) score += 3;
    if (score > bestScore) { best = topic; bestScore = score; }
  }
  return best;
}

/** Look for a concrete problem the learner has on their screen and turn it into one Chalkline can walk through. */
export function problemFromText(raw) {
  const text = raw.replace(/[−–—]/g, '-').replace(/\s+/g, ' ');
  // Quadratic: x^2 + bx + c = 0
  let m = text.match(/x\s*(?:\^2|²)\s*([+-])\s*(\d*)\s*x\s*([+-])\s*(\d+)\s*=\s*0/i);
  if (m) {
    const b = (m[1] === '-' ? -1 : 1) * (m[2] ? Number(m[2]) : 1), c = (m[3] === '-' ? -1 : 1) * Number(m[4]);
    const disc = b * b - 4 * c, s = Math.sqrt(disc);
    if (disc >= 0 && Number.isInteger(s)) {
      const r1 = (-b + s) / 2, r2 = (-b - s) / 2;
      if (Number.isInteger(r1)) return { topic: 'quadratics', level: 2, r1, r2, b, c, answer: [r1, r2], answerText: `${r1} and ${r2}`, prompt: `Solve ${m[0]}`, board: m[0], fromScreen: true };
    }
  }
  // Linear: ax + b = c
  m = text.match(/(-?\d*)\s*x\s*([+-])\s*(\d+)\s*=\s*(-?\d+)(?!\s*x)/i);
  if (m) {
    const a = m[1] === '' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
    const b = (m[2] === '-' ? -1 : 1) * Number(m[3]), c = Number(m[4]);
    if (a !== 0) {
      const x = (c - b) / a;
      if (Number.isInteger(x)) return { topic: 'linear', level: a === 1 ? 1 : 2, a, b, c, x, answer: x, answerText: String(x), prompt: `Solve ${m[0]}`, board: `${coef(a)}x ${signed(b)} = ${c}`, fromScreen: true };
    }
  }
  // Fractions: a/b + c/d
  m = text.match(/(\d+)\s*\/\s*(\d+)\s*\+\s*(\d+)\s*\/\s*(\d+)/);
  if (m) {
    const [a, b, c, d] = m.slice(1).map(Number);
    if (b && d && b < 100 && d < 100) { const n = a * d + c * b, den = b * d; return { topic: 'fractions', level: 2, a, b, c, d, answer: n / den, answerText: fracText(n, den), prompt: `What is ${a}/${b} + ${c}/${d}?`, board: `${a}/${b} + ${c}/${d}`, fromScreen: true }; }
  }
  return null;
}
