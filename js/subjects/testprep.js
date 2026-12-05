// testprep.js — SAT-style math practice (linear models in context).
import { rand, pick } from './parse.js';
import { numericTopic, bankTopic, step, title, para, formula, bullets } from './kit.js';

export const TEST_PREP = [
  numericTopic({
    id: 'satmath', name: 'SAT Math: Linear Models', subject: 'Algebra', grade: 11, prereqs: ['linear'], benchmarkSeconds: 75,
    keywords: ['sat math', 'sat', 'psat', 'linear model', 'word problem', 'act math', 'heart of algebra'],
    lesson: [
      step("A huge share of SAT math is linear models: a starting amount plus a constant rate. Turn the words into y equals m x plus b.", title('SAT Math: Linear Models'), formula('total = (rate) · (amount) + (starting fee)', 'blue')),
      step("For example, a plumber charges a sixty dollar visit fee plus forty-five dollars per hour. Total cost is forty-five h plus sixty. The slope is the rate per hour, and the y-intercept is the fixed fee.", formula('C = 45h + 60'), bullets(['slope 45 → dollars per hour', 'intercept 60 → the flat visit fee'])),
      step("SAT tip: when a question asks what a number means in context, match its units. A number multiplied by hours is a per-hour rate.", para('Read the units: they tell you what each number means.', 'green')),
    ],
    gen(l) {
      const fee = pick([25, 40, 60, 75]), rate = pick([15, 20, 35, 45]), hrs = rand(2, 8), total = fee + rate * hrs;
      if (l === 1) return { prompt: `A plumber charges a ${fee} dollar visit fee plus ${rate} dollars per hour. What is the total cost, in dollars, for a ${hrs} hour job?`, board: `C = ${rate}h + ${fee}.  h = ${hrs}.  C = ?`, answer: total, steps: [['Write the model.', `C = ${rate}h + ${fee}`], [`Plug in ${hrs} hours: ${total} dollars.`, `C = ${rate}(${hrs}) + ${fee} = ${total}`]], hints: ['Total = rate × hours + fee.', `Multiply ${rate} by ${hrs}, then add ${fee}.`] };
      if (l === 2) return { prompt: `A plumber charges a ${fee} dollar visit fee plus ${rate} dollars per hour. A job cost ${total} dollars. How many hours did it take?`, board: `${rate}h + ${fee} = ${total}.  h = ?`, answer: hrs, steps: [['Set up the equation.', `${rate}h + ${fee} = ${total}`], [`Subtract ${fee}, then divide by ${rate}: ${hrs} hours.`, `h = (${total} − ${fee})/${rate} = ${hrs}`]], hints: ['Set the model equal to the total.', `Subtract the fee first, then divide by ${rate}.`] };
      const start = pick([200, 350, 500]), drop = pick([4, 5, 8, 12]), weeks = rand(5, 20);
      return { prompt: `A phone's battery health starts at ${start} units and drops by ${drop} units per week. The model is H equals ${start} minus ${drop} w. After how many weeks will it reach ${start - drop * weeks} units?`, board: `H = ${start} − ${drop}w.  H = ${start - drop * weeks}.  w = ?`, answer: weeks, steps: [['Set the model equal to the target.', `${start} − ${drop}w = ${start - drop * weeks}`], [`Solve: ${drop}w equals ${drop * weeks}, so w is ${weeks}.`, `w = ${weeks}`]], hints: ['Plug the target into H and solve for w.', `${start} − ${drop}w = ${start - drop * weeks}`] };
    },
  }),

];
