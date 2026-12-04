// math.js — math from first-grade arithmetic up to college calculus.
import { rand, pick, nz, gcd, fracText, signed } from './parse.js';
import { numericTopic, step, title, para, formula, bullets } from './kit.js';

const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

export const MORE_MATH = [
  numericTopic({
    id: 'arithmetic', name: 'Addition & Subtraction', subject: 'Math', grade: 1, benchmarkSeconds: 25,
    keywords: ['addition', 'subtraction', 'add', 'subtract', 'plus', 'minus', 'carry', 'borrow', 'regroup'],
    lesson: [
      step("Adding means putting groups together. If you have three apples and get two more, count on from three: four, five. So three plus two is five.", title('Adding & Subtracting'), formula('3 + 2 = 5'), para('Start at the bigger number and count on.', 'blue')),
      step("Subtracting means taking away. Eight take away three: count back three from eight. Seven, six, five.", formula('8 − 3 = 5')),
      step("For bigger numbers, line up the ones and the tens. Add the ones first. If they make ten or more, carry the ten over to the tens column.", formula('  47 + 28'), formula('ones: 7 + 8 = 15 → write 5, carry 1', 'blue'), formula('tens: 4 + 2 + 1 = 7  →  75', 'green', true)),
    ],
    gen(l) {
      if (l === 1) { const a = rand(1, 9), b = rand(1, 9); const sub = Math.random() < 0.4 && a !== b; const [x, y] = sub ? [Math.max(a, b), Math.min(a, b)] : [a, b];
        const ans = sub ? x - y : x + y; return { prompt: `What is ${x} ${sub ? 'minus' : 'plus'} ${y}?`, board: `${x} ${sub ? '−' : '+'} ${y} = ?`, answer: ans, steps: [[`${sub ? 'Count back' : 'Count on'} ${y} from ${x}.`, `${x} ${sub ? '−' : '+'} ${y}`], [`That gives ${ans}.`, `= ${ans}`]], hints: [sub ? `Start at ${x} and count backward ${y}.` : `Start at ${x} and count forward ${y}.`, 'Use your fingers or draw dots if it helps.'] }; }
      const a = rand(l === 2 ? 11 : 25, l === 2 ? 44 : 89), b = rand(l === 2 ? 11 : 15, l === 2 ? 44 : 69);
      if (l === 3 && Math.random() < 0.5) { const [x, y] = a > b ? [a, b] : [b, a]; return { prompt: `What is ${x} minus ${y}?`, board: `${x} − ${y} = ?`, answer: x - y, steps: [['Subtract the ones first, borrowing a ten if you need to.', `${x} − ${y}`], [`The answer is ${x - y}.`, `= ${x - y}`]], hints: ['Line up the ones and tens.', `Can you take ${y % 10} from ${x % 10}? If not, borrow a ten.`] }; }
      return { prompt: `What is ${a} plus ${b}?`, board: `${a} + ${b} = ?`, answer: a + b, steps: [[`Add the ones: ${a % 10} plus ${b % 10} is ${(a % 10) + (b % 10)}.`, `ones: ${a % 10} + ${b % 10} = ${(a % 10) + (b % 10)}`], [`Then the tens, plus anything carried. Total: ${a + b}.`, `= ${a + b}`]], hints: ['Add the ones column first.', 'If the ones make 10 or more, carry 1 to the tens.'] };
    },
  }),

  numericTopic({
    id: 'multiplication', name: 'Multiplication', subject: 'Math', grade: 3, benchmarkSeconds: 25,
    keywords: ['multiplication', 'multiply', 'times tables', 'times table', 'product', 'times'],
    lesson: [
      step("Multiplication is a fast way to add equal groups. Three groups of four is four plus four plus four, which is twelve.", title('Multiplication'), formula('3 × 4 = 4 + 4 + 4 = 12')),
      step("You can picture it as an array: three rows of four dots. Count them, twelve.", para('●●●●\n●●●●\n●●●●', 'blue', 34)),
      step("For bigger numbers, break one apart. Twenty-three times four is twenty times four plus three times four. Eighty plus twelve, ninety-two.", formula('23 × 4 = 20×4 + 3×4'), formula('= 80 + 12 = 92', 'green', true)),
    ],
    gen(l) {
      const a = l === 1 ? rand(2, 5) : l === 2 ? rand(6, 9) : rand(12, 49), b = l === 3 ? rand(3, 9) : rand(2, 10);
      const steps = l === 3 ? [[`Split ${a} into ${a - (a % 10)} and ${a % 10}.`, `${a} × ${b} = ${a - (a % 10)}×${b} + ${a % 10}×${b}`], [`That's ${(a - (a % 10)) * b} plus ${(a % 10) * b}, which is ${a * b}.`, `= ${a * b}`]] : [[`${a} groups of ${b}.`, `${a} × ${b}`], [`${a} times ${b} is ${a * b}.`, `= ${a * b}`]];
      return { prompt: `What is ${a} times ${b}?`, board: `${a} × ${b} = ?`, answer: a * b, steps, hints: [`Think of ${a} groups of ${b}.`, l === 3 ? `Break ${a} into tens and ones, multiply each, then add.` : `Skip count by ${b}, ${a} times.`] };
    },
  }),

  numericTopic({
    id: 'percent', name: 'Percentages', subject: 'Math', grade: 6, prereqs: ['fractions'], benchmarkSeconds: 60,
    keywords: ['percent', 'percentage', '%', 'discount', 'sale', 'tax', 'tip', 'percent change'],
    lesson: [
      step("Percent means per hundred. Twenty-five percent is twenty-five out of a hundred, which is the same as one quarter.", title('Percentages'), formula('25% = 25/100 = 0.25 = 1/4')),
      step("To find a percent of a number, turn the percent into a decimal and multiply. Thirty percent of eighty is point three times eighty, which is twenty-four.", formula('30% of 80 = 0.30 × 80 = 24', 'green', true)),
      step("Percent change compares the change to where you started. New minus old, divided by old, times a hundred.", formula('% change = (new − old) / old × 100', 'blue')),
    ],
    gen(l) {
      if (l === 1) { const p = pick([10, 25, 50, 20]), n = pick([40, 80, 120, 60, 200, 300]); const a = (p * n) / 100; return { prompt: `What is ${p} percent of ${n}?`, board: `${p}% of ${n} = ?`, answer: a, steps: [[`${p} percent is ${p / 100} as a decimal.`, `${p}% = ${p / 100}`], [`${p / 100} times ${n} is ${a}.`, `${p / 100} × ${n} = ${a}`]], hints: [`${p}% means ${p} out of every 100.`, `Multiply ${n} by ${p / 100}.`] }; }
      if (l === 2) { const p = pick([15, 35, 45, 12, 8, 65]), n = pick([40, 60, 80, 120, 250, 90]); const a = round((p * n) / 100, 2); return { prompt: `A jacket costs ${n} dollars and is ${p} percent off. How many dollars is the discount?`, board: `${p}% off $${n}: discount = ?`, answer: a, tol: 0.01, steps: [[`Change ${p} percent to ${p / 100}.`, `${p}% = ${p / 100}`], [`Multiply: ${p / 100} times ${n} is ${a} dollars.`, `${p / 100} × ${n} = $${a}`]], hints: ['The discount is the percent of the original price.', `Multiply ${n} by ${p / 100}.`] }; }
      const old = pick([40, 50, 80, 120, 200]), ch = pick([-25, -10, 15, 20, 35, 50]), nw = old + (old * ch) / 100;
      return { prompt: `A price goes from ${old} dollars to ${nw} dollars. What is the percent change? Use a negative number for a decrease.`, board: `$${old} → $${nw}: % change = ?`, answer: ch, tol: 0.1, steps: [[`The change is ${nw} minus ${old}, which is ${nw - old}.`, `${nw} − ${old} = ${nw - old}`], [`Divide by the original ${old} and multiply by 100: ${ch} percent.`, `${nw - old} / ${old} × 100 = ${ch}%`]], hints: ['Find how much it changed first.', 'Divide the change by the ORIGINAL price, then multiply by 100.'] };
    },
  }),

  numericTopic({
    id: 'exponents', name: 'Exponent Rules', subject: 'Math', grade: 8, benchmarkSeconds: 50,
    keywords: ['exponent', 'exponents', 'power', 'powers', 'squared', 'cubed', 'scientific notation'],
    lesson: [
      step("An exponent tells you how many times to multiply a number by itself. Two to the third is two times two times two, which is eight.", title('Exponent Rules'), formula('2³ = 2 · 2 · 2 = 8')),
      step("When you multiply powers with the same base, add the exponents. When you divide, subtract them. And a power of a power multiplies them.", bullets(['xᵃ · xᵇ = xᵃ⁺ᵇ   (multiply → add)', 'xᵃ / xᵇ = xᵃ⁻ᵇ   (divide → subtract)', '(xᵃ)ᵇ = xᵃᵇ   (power of a power → multiply)'])),
      step("So x cubed times x to the fifth is x to the eighth. Three plus five.", formula('x³ · x⁵ = x⁸', 'green', true)),
    ],
    gen(l) {
      const a = rand(2, 9), b = rand(2, 9);
      if (l === 1) return { prompt: `Simplify x to the ${a} times x to the ${b}. What is the exponent?`, board: `x^${a} · x^${b} = x^?`, answer: a + b, steps: [['Same base, multiplying, so add the exponents.', `${a} + ${b}`], [`The exponent is ${a + b}.`, `x^${a + b}`]], hints: ['The bases are the same, so you only work with the exponents.', 'When multiplying, add the exponents.'] };
      if (l === 2) return { prompt: `Simplify the quantity x to the ${a}, all raised to the ${b}. What is the exponent?`, board: `(x^${a})^${b} = x^?`, answer: a * b, steps: [['A power of a power: multiply the exponents.', `${a} × ${b}`], [`The exponent is ${a * b}.`, `x^${a * b}`]], hints: ['This is a power raised to another power.', 'Multiply the exponents.'] };
      const c = rand(2, 6), d = rand(5, 12);
      return { prompt: `Simplify x to the ${a} times x to the ${c}, divided by x to the ${d}. What is the exponent? It might be negative.`, board: `x^${a} · x^${c} / x^${d} = x^?`, answer: a + c - d, steps: [[`Multiply first: add ${a} and ${c} to get ${a + c}.`, `x^${a + c} / x^${d}`], [`Then divide: subtract ${d}. The exponent is ${a + c - d}.`, `x^${a + c - d}`]], hints: ['Handle the top first: add exponents.', 'Then subtract the bottom exponent.'] };
    },
  }),

  numericTopic({
    id: 'systems', name: 'Systems of Equations', subject: 'Math', grade: 9, prereqs: ['linear'], benchmarkSeconds: 120,
    keywords: ['system of equations', 'systems of equations', 'elimination', 'substitution', 'two equations', 'simultaneous'],
    lesson: [
      step("A system is two equations that are both true at the same time. We want the one x and y that work in both.", title('Systems of Equations'), formula('x + y = 10'), formula('x − y = 4')),
      step("With elimination, add or subtract the equations so one variable disappears. Adding these, the y's cancel: two x equals fourteen, so x is seven.", formula('2x = 14  →  x = 7', 'blue')),
      step("Then plug x back in to find y. Seven plus y equals ten, so y is three. Always check it in both equations.", formula('7 + y = 10  →  y = 3', 'green', true), para('Answer as an ordered pair: (7, 3)', 'blue')),
    ],
    gen(l) {
      const x = nz(-6, 9), y = nz(-6, 9);
      if (l === 1) { const s = x + y, d = x - y; return { prompt: `Solve the system: x plus y equals ${s}, and x minus y equals ${d}. Give x, then y.`, board: `x + y = ${s}\nx − y = ${d}`, answers: [x, y], steps: [['Add the equations so y cancels.', `2x = ${s + d}  →  x = ${x}`], [`Plug in to find y.`, `${x} + y = ${s}  →  y = ${y}`], [`So x is ${x} and y is ${y}.`, `(${x}, ${y})`]], hints: ['Try adding the two equations together.', 'The y terms cancel. Solve for x, then plug it back in.'] }; }
      const a = rand(2, 4), b = rand(1, 3), c = rand(1, 3), d = rand(2, 5);
      const e1 = a * x + b * y, e2 = c * x - d * y;
      return { prompt: `Solve the system: ${a}x plus ${b}y equals ${e1}, and ${c}x minus ${d}y equals ${e2}. Give x, then y.`, board: `${a}x + ${b}y = ${e1}\n${c}x − ${d}y = ${e2}`, answers: [x, y], steps: [[`Multiply to line up the y terms: the first by ${d}, the second by ${b}.`, `${a * d}x + ${b * d}y = ${e1 * d}\n${c * b}x − ${d * b}y = ${e2 * b}`], [`Add them: ${a * d + c * b}x equals ${e1 * d + e2 * b}, so x is ${x}.`, `x = ${x}`], [`Substitute back to get y equals ${y}.`, `(${x}, ${y})`]], hints: ['Make the y coefficients match so they cancel when you add.', `Multiply the first equation by ${d} and the second by ${b}.`, 'Solve for x, then plug into either equation for y.'] };
    },
  }),

  numericTopic({
    id: 'trig', name: 'Right-Triangle Trigonometry', subject: 'Math', grade: 10, prereqs: ['pythagorean'], benchmarkSeconds: 80,
    keywords: ['trigonometry', 'trig', 'sine', 'cosine', 'tangent', 'sohcahtoa', 'sin', 'cos', 'tan'],
    lesson: [
      step("In a right triangle, the trig ratios compare sides relative to an angle. Remember SOH CAH TOA.", title('Right-Triangle Trig'), bullets(['sin θ = Opposite / Hypotenuse', 'cos θ = Adjacent / Hypotenuse', 'tan θ = Opposite / Adjacent'])),
      step("Opposite is across from the angle, adjacent is next to it, and the hypotenuse is always the longest side, across from the right angle.", { t: 'tri', x: 560, y: 560, w: 320, h: 200, labels: ['opp = 3', 'adj = 4', 'hyp = 5'] }),
      step("If the opposite side is three and the hypotenuse is five, sine is three fifths.", formula('sin θ = 3/5 = 0.6', 'green', true)),
    ],
    gen(l) {
      const [o, a, h] = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]]);
      if (l <= 2) {
        const fn = l === 1 ? pick(['sin', 'cos']) : 'tan';
        const [n, d] = fn === 'sin' ? [o, h] : fn === 'cos' ? [a, h] : [o, a];
        const name = { sin: 'sine', cos: 'cosine', tan: 'tangent' }[fn];
        return { prompt: `A right triangle has opposite side ${o}, adjacent side ${a}, and hypotenuse ${h}. What is the ${name} of the angle? A fraction is fine.`, board: `opp ${o}, adj ${a}, hyp ${h}: ${fn} θ = ?`, answer: n / d, answerText: fracText(n, d), tol: 0.006, steps: [[`${name} is ${fn === 'sin' ? 'opposite over hypotenuse' : fn === 'cos' ? 'adjacent over hypotenuse' : 'opposite over adjacent'}.`, `${fn} θ = ${n}/${d}`], [`So it's ${fracText(n, d)}.`, `= ${fracText(n, d)} ≈ ${round(n / d, 3)}`]], hints: ['Remember SOH CAH TOA.', `${name} uses ${fn === 'sin' ? 'opposite and hypotenuse' : fn === 'cos' ? 'adjacent and hypotenuse' : 'opposite and adjacent'}.`] };
      }
      const ang = pick([30, 60]), hyp = pick([8, 10, 12, 20]);
      const opp = ang === 30 ? hyp / 2 : round(hyp * Math.sqrt(3) / 2, 1);
      return { prompt: `A right triangle has a hypotenuse of ${hyp} and an angle of ${ang} degrees. How long is the side opposite that angle? Round to the nearest tenth.`, board: `hyp = ${hyp}, θ = ${ang}°: opposite = ?`, answer: opp, tol: 0.06, steps: [['Opposite and hypotenuse means sine.', `sin ${ang}° = opp / ${hyp}`], [`sin ${ang} degrees is ${ang === 30 ? 'one half' : 'about 0.866'}, so the opposite side is ${opp}.`, `opp = ${hyp} × sin ${ang}° ≈ ${opp}`]], hints: ['Which ratio uses opposite and hypotenuse?', `Multiply the hypotenuse by sin ${ang}°.`] };
    },
  }),

  numericTopic({
    id: 'logs', name: 'Logarithms', subject: 'Math', grade: 11, prereqs: ['exponents'], benchmarkSeconds: 70,
    keywords: ['logarithm', 'logarithms', 'log', 'natural log', 'ln'],
    lesson: [
      step("A logarithm asks a question: what power do I raise the base to, to get this number? Log base two of eight asks: two to what power is eight? The answer is three.", title('Logarithms'), formula('log₂ 8 = 3   because   2³ = 8')),
      step("Logs turn multiplication into addition, and division into subtraction. And a power inside comes out front as a multiplier.", bullets(['log(ab) = log a + log b', 'log(a/b) = log a − log b', 'log(aⁿ) = n · log a'])),
    ],
    gen(l) {
      const b = pick([2, 3, 5, 10]), k = rand(2, b === 2 ? 7 : b === 10 ? 5 : 4);
      if (l === 1) return { prompt: `What is log base ${b} of ${b ** k}?`, board: `log_${b} ${b ** k} = ?`, answer: k, steps: [[`Ask: ${b} to what power gives ${b ** k}?`, `${b}^? = ${b ** k}`], [`${b} to the ${k} is ${b ** k}, so the answer is ${k}.`, `= ${k}`]], hints: [`Ask yourself: ${b} to what power equals ${b ** k}?`, `Try multiplying ${b} by itself until you hit ${b ** k}.`] };
      if (l === 2) { const j = rand(1, 3); return { prompt: `What is log base ${b} of ${b ** k} plus log base ${b} of ${b ** j}?`, board: `log_${b} ${b ** k} + log_${b} ${b ** j} = ?`, answer: k + j, steps: [[`Each log on its own: ${k} and ${j}.`, `${k} + ${j}`], [`Add them: ${k + j}.`, `= ${k + j}`]], hints: ['Evaluate each log separately.', 'Or combine them: log a + log b = log(ab).'] }; }
      const x = rand(2, 5);
      return { prompt: `Solve for x: ${b} to the power x equals ${b ** x}.`, board: `${b}^x = ${b ** x}`, answer: x, steps: [[`Take log base ${b} of both sides.`, `x = log_${b} ${b ** x}`], [`So x is ${x}.`, `x = ${x}`]], hints: ['Rewrite as a logarithm.', `x = log base ${b} of ${b ** x}.`] };
    },
  }),

  numericTopic({
    id: 'derivatives', name: 'Derivatives (Calculus)', subject: 'Math', grade: 12, prereqs: ['exponents'], benchmarkSeconds: 100,
    keywords: ['derivative', 'derivatives', 'differentiate', 'calculus', 'power rule', 'chain rule', "f'(x)", 'rate of change', 'ap calc'],
    lesson: [
      step("A derivative measures how fast something is changing at a single instant. It's the slope of the curve at one point.", title('Derivatives'), formula("f'(x) = slope of f at x")),
      step("The power rule does most of the work: bring the exponent down in front, then lower the exponent by one.", formula('d/dx [ xⁿ ] = n·xⁿ⁻¹', 'blue', true), formula('d/dx [ 3x⁴ ] = 12x³')),
      step("For a function inside another, use the chain rule: derivative of the outside, times the derivative of the inside.", formula('d/dx [ (2x+1)³ ] = 3(2x+1)² · 2')),
    ],
    gen(l) {
      const k = rand(1, 3);
      if (l === 1) { const a = rand(2, 6), n = rand(2, 5); const v = a * n * k ** (n - 1); return { prompt: `If f of x equals ${a}x to the ${n}, what is f prime of ${k}?`, board: `f(x) = ${a}x^${n}.  f'(${k}) = ?`, answer: v, steps: [['Power rule: bring down the exponent, subtract one.', `f'(x) = ${a * n}x^${n - 1}`], [`Plug in ${k}: ${v}.`, `f'(${k}) = ${a * n}·${k}^${n - 1} = ${v}`]], hints: ['Use the power rule on the term.', 'Find the derivative first, then plug in.'] }; }
      if (l === 2) { const a = rand(1, 4), n = rand(3, 4), b = nz(-6, 6), c = rand(1, 9); const v = a * n * k ** (n - 1) + b; return { prompt: `If f of x equals ${a}x to the ${n}, ${b < 0 ? 'minus' : 'plus'} ${Math.abs(b)}x, plus ${c}, what is f prime of ${k}?`, board: `f(x) = ${a}x^${n} ${signed(b)}x + ${c}.  f'(${k}) = ?`, answer: v, steps: [['Differentiate term by term. The constant disappears.', `f'(x) = ${a * n}x^${n - 1} ${signed(b)}`], [`Plug in ${k}: ${v}.`, `f'(${k}) = ${v}`]], hints: ['Take the derivative of each term separately.', 'The derivative of a constant is 0.'] }; }
      const a = rand(1, 3), b = nz(-3, 3), n = rand(2, 3); const inner = a * k + b; const v = n * inner ** (n - 1) * a;
      return { prompt: `If f of x equals the quantity ${a}x ${b < 0 ? 'minus' : 'plus'} ${Math.abs(b)}, raised to the ${n}, what is f prime of ${k}?`, board: `f(x) = (${a}x ${signed(b)})^${n}.  f'(${k}) = ?`, answer: v, steps: [['Chain rule: outside derivative times inside derivative.', `f'(x) = ${n}(${a}x ${signed(b)})^${n - 1} · ${a}`], [`At x equals ${k}, the inside is ${inner}, so f prime is ${v}.`, `f'(${k}) = ${n}·${inner}^${n - 1}·${a} = ${v}`]], hints: ['This needs the chain rule.', `Derivative of the outside, n·(inside)^(n−1), times the derivative of the inside, ${a}.`] };
    },
  }),

  numericTopic({
    id: 'integrals', name: 'Integrals (College Calculus)', subject: 'Math', grade: 13, prereqs: ['derivatives'], benchmarkSeconds: 120,
    keywords: ['integral', 'integrals', 'integrate', 'antiderivative', 'area under', 'definite integral', 'calculus 2'],
    lesson: [
      step("Integration is the reverse of differentiation. A definite integral adds up area under a curve between two points.", title('Integrals'), formula('∫ₐᵇ f(x) dx = area under f from a to b')),
      step("The reverse power rule: raise the exponent by one, then divide by the new exponent.", formula('∫ xⁿ dx = xⁿ⁺¹ / (n+1) + C', 'blue', true)),
      step("For a definite integral, find the antiderivative, plug in the top bound, and subtract what you get at the bottom bound.", formula('∫₀² 3x² dx = [x³]₀² = 8 − 0 = 8', 'green')),
    ],
    gen(l) {
      const n = rand(1, 3), a = (n + 1) * rand(1, 3), top = rand(1, 3), bot = l === 1 ? 0 : rand(0, top - 1 >= 0 ? top - 1 : 0);
      const F = (x) => (a / (n + 1)) * x ** (n + 1);
      if (l < 3) { const v = F(top) - F(bot); return { prompt: `Evaluate the integral from ${bot} to ${top} of ${a}x to the ${n}, d x.`, board: `∫ from ${bot} to ${top} of ${a}x^${n} dx = ?`, answer: v, steps: [['Reverse power rule: raise the exponent, divide by it.', `F(x) = ${a / (n + 1)}x^${n + 1}`], [`Top minus bottom: ${F(top)} minus ${F(bot)} is ${v}.`, `F(${top}) − F(${bot}) = ${v}`]], hints: ['Find the antiderivative first.', 'Then compute F(top) − F(bottom).'] }; }
      const c = rand(1, 5), v = F(top) - F(bot) + c * (top - bot);
      return { prompt: `Evaluate the integral from ${bot} to ${top} of ${a}x to the ${n}, plus ${c}, d x.`, board: `∫ from ${bot} to ${top} of (${a}x^${n} + ${c}) dx = ?`, answer: v, steps: [['Integrate each term.', `F(x) = ${a / (n + 1)}x^${n + 1} + ${c}x`], [`Evaluate from ${bot} to ${top}: ${v}.`, `F(${top}) − F(${bot}) = ${v}`]], hints: ['Integrate term by term. The integral of a constant c is cx.', 'Evaluate at the top bound, then subtract the bottom.'] };
    },
  }),
];
