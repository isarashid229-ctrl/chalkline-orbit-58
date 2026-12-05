// geometry.js — coordinate geometry practice: the distance formula and midpoints.
import { rand, pick } from './parse.js';
import { numericTopic, step, title, para, formula } from './kit.js';

const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const pt = (x, y) => `(${x}, ${y})`;
const sayPt = (x, y) => `${x < 0 ? `negative ${-x}` : x} comma ${y < 0 ? `negative ${-y}` : y}`;
const neg = (v) => (v < 0 ? `negative ${-v}` : String(v));

// Pythagorean triples keep level 1 answers whole numbers.
const TRIPLES = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15]];

export const GEOMETRY_MORE = [
  numericTopic({
    id: 'distance', name: 'Distance & Midpoint', subject: 'Geometry', grade: 8, prereqs: ['pythagorean'], benchmarkSeconds: 80,
    keywords: ['distance formula', 'distance', 'midpoint', 'mid point', 'midpoint formula', 'how far apart', 'length of a segment', 'between two points', 'between the points'],
    lesson: [
      step("The distance formula tells you how far apart two points are. It's really the Pythagorean theorem in disguise. Going from one point to the other, you move some amount left or right, and some amount up or down. Those two moves are the legs of a right triangle, and the straight-line distance is the hypotenuse.",
        title('The Distance Formula'), formula('d = √((x₂ − x₁)² + (y₂ − y₁)²)', 'blue', true)),
      step("So: subtract the x's, subtract the y's, square both, add them, and take the square root. For 1 comma 2 and 4 comma 6: the x's differ by 3, the y's differ by 4. Three squared plus four squared is 25, and the square root of 25 is 5.",
        formula('(1, 2) to (4, 6)'), formula('Δx = 3,  Δy = 4'), formula('d = √(9 + 16) = √25 = 5', 'green', true)),
      step("The midpoint is the point exactly halfway between. Average the x's and average the y's. Halfway between 1 comma 2 and 4 comma 6 is 2.5 comma 4.",
        formula('M = ((x₁ + x₂)/2, (y₁ + y₂)/2)', 'blue'), formula('M = (2.5, 4)', 'green'), para('Signs matter: subtracting a negative means adding.', 'red')),
    ],
    gen(l) {
      if (l === 3 && Math.random() < 0.5) {
        const x1 = rand(-8, 8), y1 = rand(-8, 8), x2 = rand(-8, 8), y2 = rand(-8, 8);
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        return {
          prompt: `What is the midpoint between ${sayPt(x1, y1)} and ${sayPt(x2, y2)}? Give the x and then the y.`,
          board: `M of ${pt(x1, y1)} and ${pt(x2, y2)} = ?`, answers: [mx, my], answerText: `${mx} comma ${my}`,
          steps: [[`Average the x's: ${neg(x1)} plus ${neg(x2)}, divided by 2, is ${neg(mx)}.`, `x = (${x1} + ${x2})/2 = ${mx}`], [`Average the y's: ${neg(y1)} plus ${neg(y2)}, divided by 2, is ${neg(my)}. So the midpoint is ${sayPt(mx, my)}.`, `M = ${pt(mx, my)}`]],
          hints: ['The midpoint is the average of the two points.', `Add the x's, ${neg(x1)} and ${neg(x2)}, and divide by 2. Then do the same for the y's.`],
        };
      }
      let dx, dy;
      if (l === 1) { const [a, b] = pick(TRIPLES); [dx, dy] = Math.random() < 0.5 ? [a, b] : [b, a]; }
      else { dx = rand(1, 9); dy = rand(1, 9); }
      if (Math.random() < 0.5) dx = -dx;
      if (Math.random() < 0.5) dy = -dy;
      const x1 = rand(l === 1 ? 0 : -6, 6), y1 = rand(l === 1 ? 0 : -6, 6), x2 = x1 + dx, y2 = y1 + dy;
      const d2 = dx * dx + dy * dy, d = Math.sqrt(d2), exact = Number.isInteger(d);
      return {
        prompt: `What is the distance between ${sayPt(x1, y1)} and ${sayPt(x2, y2)}?${exact ? '' : ' Round to two decimal places.'}`,
        board: `d from ${pt(x1, y1)} to ${pt(x2, y2)} = ?`, answer: exact ? d : round(d), tol: exact ? 1e-6 : 0.011,
        answerText: String(exact ? d : round(d)),
        steps: [
          [`Subtract the x's: ${neg(x2)} minus ${neg(x1)} is ${neg(dx)}. Subtract the y's: ${neg(y2)} minus ${neg(y1)} is ${neg(dy)}.`, `Δx = ${dx},  Δy = ${dy}`],
          [`Square them and add: ${dx * dx} plus ${dy * dy} is ${d2}.`, `${dx}² + ${dy}² = ${d2}`],
          [`Take the square root: ${exact ? d : `about ${round(d)}`}.`, `d = √${d2} ${exact ? '=' : '≈'} ${exact ? d : round(d)}`],
        ],
        hints: ['Find how far apart the x values are, and how far apart the y values are.', `The x's differ by ${Math.abs(dx)} and the y's by ${Math.abs(dy)}. Those are the legs of a right triangle.`, `Square ${Math.abs(dx)} and ${Math.abs(dy)}, add them, then take the square root.`],
      };
    },
  }),
];
