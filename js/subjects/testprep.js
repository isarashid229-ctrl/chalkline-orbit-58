// testprep.js — SAT and ACT practice in the style of the real sections.
import { rand, pick } from './parse.js';
import { numericTopic, bankTopic, step, title, para, formula, bullets } from './kit.js';

export const TEST_PREP = [
  numericTopic({
    id: 'satmath', name: 'SAT Math: Linear Models', subject: 'Test Prep', grade: 11, prereqs: ['linear'], benchmarkSeconds: 75,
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

  bankTopic({
    id: 'sattransitions', name: 'SAT Reading & Writing: Transitions', subject: 'Test Prep', grade: 11, prereqs: ['punctuation'],
    keywords: ['transition', 'transitions', 'sat reading', 'sat writing', 'sat english', 'however', 'therefore', 'logical transition'],
    lesson: [
      step("Transition questions test the relationship between two ideas. Decide the relationship first, then pick the word that signals it.", title('SAT Transitions'), bullets(['Contrast: however, nevertheless, by contrast', 'Cause / result: therefore, consequently, thus', 'Addition: moreover, furthermore, in addition', 'Example: for instance, for example'])),
      step("Cover the answer choices, read the sentence before and after the blank, and say the relationship in your own words: same direction, opposite direction, or result.", para('Same direction → addition.  Opposite → contrast.  Because of → result.', 'green')),
    ],
    questions: [
      { l: 1, q: 'The bakery\'s bread sold out every morning. ___, the owner decided to bake twice as much.', c: ['However', 'Consequently', 'For example', 'Similarly'], a: 1, hint: 'Is the second sentence a result of the first?', why: 'Doubling production is a result of selling out, so "Consequently."' },
      { l: 1, q: 'Many people think bats are blind. ___, most bats can see quite well.', c: ['In fact', 'Therefore', 'Moreover', 'For instance'], a: 0, hint: 'The second sentence corrects the first.', why: '"In fact" introduces a correction to the common belief.' },
      { l: 2, q: 'Octopuses can change color in milliseconds. ___, they can alter the texture of their skin to match rocks and coral.', c: ['However', 'Moreover', 'Instead', 'Nevertheless'], a: 1, hint: 'Both sentences describe disguise abilities.', why: 'The second adds a related ability, so "Moreover" (addition).' },
      { l: 2, q: 'The novel received poor reviews when first published. ___, it is now taught in schools across the country.', c: ['Thus', 'Today, however,', 'Similarly', 'For example'], a: 1, hint: 'Poor reviews then vs. widely taught now.', why: 'The ideas contrast across time, so "Today, however,".' },
      { l: 3, q: 'Researchers predicted the new fertilizer would increase crop yields. ___, yields in the test fields actually declined slightly.', c: ['Accordingly', 'Contrary to this prediction', 'Likewise', 'As a result'], a: 1, hint: 'Did the outcome match the prediction?', why: 'The result opposed the prediction, so "Contrary to this prediction."' },
      { l: 3, q: 'The city expanded its bus routes into outer neighborhoods. ___, ridership among residents of those areas tripled within a year.', c: ['Nonetheless', 'Subsequently', 'Conversely', 'Regardless'], a: 1, hint: 'Sequence and result: what happened after?', why: 'The ridership increase followed the expansion, so "Subsequently."' },
    ],
  }),

  bankTopic({
    id: 'satgrammar', name: 'SAT/ACT: Standard English Conventions', subject: 'Test Prep', grade: 11, prereqs: ['punctuation', 'sva'],
    keywords: ['act english', 'standard english', 'conventions', 'grammar', 'modifier', 'dangling modifier', 'pronoun agreement', 'parallel structure'],
    lesson: [
      step("Grammar questions on the SAT and ACT test a small set of rules again and again. Learn these and you'll recognize them fast.", title('Standard English Conventions'), bullets(['Sentence boundaries: no run-ons or comma splices', 'Subject–verb and pronoun agreement', 'Modifiers sit next to what they describe', 'Parallel structure in lists', 'Concise: shorter is usually better if it is correct'])),
      step("A dangling modifier is a classic trap. Walking to school, the rain soaked me, means the rain was walking. Fix it: Walking to school, I got soaked by the rain.", formula('Walking to school, the rain soaked me. ✗', 'red'), formula('Walking to school, I was soaked by the rain. ✓', 'green')),
    ],
    questions: [
      { l: 1, q: 'Which is correct?', c: ['The team celebrated their win, they had practiced for months.', 'The team celebrated its win; it had practiced for months.', 'The team celebrated it\'s win, it had practiced for months.'], a: 1, hint: 'Check the punctuation joining the clauses and "its" vs "it\'s."', why: 'A semicolon properly joins the clauses, and "its" (possessive, singular) agrees with "team."' },
      { l: 1, q: 'Choose the most concise correct option: "The reason why he was late was ___."', c: ['because of the fact that traffic was heavy', 'that traffic was heavy', 'due to the reason of heavy traffic'], a: 1, hint: 'Shorter is better when it keeps the meaning.', why: '"That traffic was heavy" is correct and concise; the others are wordy or redundant.' },
      { l: 2, q: 'Which sentence has parallel structure?', c: ['She likes hiking, to swim, and biking.', 'She likes hiking, swimming, and biking.', 'She likes to hike, swimming, and bikes.'], a: 1, hint: 'Each item in the list should have the same form.', why: 'All three items are -ing words: hiking, swimming, biking.' },
      { l: 2, q: 'Which fixes the modifier? "Covered in sprinkles, Ava ate the cupcake."', c: ['Ava ate the cupcake covered in sprinkles.', 'Covered in sprinkles, the cupcake was eaten, Ava.', 'Ava, covered in sprinkles, ate.'], a: 0, hint: 'What is actually covered in sprinkles?', why: 'The cupcake has sprinkles, so the modifier must sit next to "cupcake."' },
      { l: 3, q: 'Every one of the scientists, including the two who had doubted the results, ___ the paper.', c: ['have signed', 'has signed', 'are signing', 'were signing'], a: 1, hint: 'Cross out the interrupting phrase and find the subject.', why: 'The subject is "Every one," which is singular, so "has signed."' },
      { l: 3, q: 'Which is punctuated correctly?', c: ['The author—who grew up in Ohio, writes about small towns.', 'The author, who grew up in Ohio, writes about small towns.', 'The author who grew up in Ohio, writes about small towns.', 'The author, who grew up in Ohio writes about small towns.'], a: 1, hint: 'Nonessential clauses need matching punctuation on both sides.', why: 'The clause "who grew up in Ohio" is set off by a matching pair of commas.' },
    ],
  }),

  bankTopic({
    id: 'actscience', name: 'ACT Science: Data Interpretation', subject: 'Test Prep', grade: 11,
    keywords: ['act science', 'act', 'data interpretation', 'graph', 'table', 'experiment', 'variable', 'trend'],
    lesson: [
      step("ACT Science is mostly reading data quickly, not memorizing facts. Find the variables, check the units, and look for the trend.", title('ACT Science: Data'), bullets(['Independent variable: what the scientist changed', 'Dependent variable: what was measured', 'Trend: as X goes up, does Y go up, down, or stay the same?'])),
      step("Skim the passage, go straight to the question, and look up only the numbers you need. Many questions just ask you to read a value or extend a trend.", para('Question first → find the column or axis → read the value.', 'green')),
    ],
    questions: [
      { l: 1, q: 'Temperature (°C) vs. sugar dissolved (g): 20 → 200, 40 → 240, 60 → 290, 80 → 360. As temperature increases, the amount of sugar dissolved:', c: ['Decreases', 'Increases', 'Stays the same', 'Increases then decreases'], a: 1, hint: 'Follow the numbers as temperature goes up.', why: 'Every higher temperature dissolves more sugar: the trend is increasing.' },
      { l: 1, q: 'In an experiment, students change the amount of light a plant gets and measure its height. What is the dependent variable?', c: ['Amount of light', 'Plant height', 'Type of soil', 'The students'], a: 1, hint: 'What is being measured?', why: 'Height is measured in response to the light change, so it is the dependent variable.' },
      { l: 2, q: 'Temperature (°C) vs. sugar dissolved (g): 20 → 200, 40 → 240, 60 → 290, 80 → 360. About how much sugar would dissolve at 50 °C?', c: ['220 g', '265 g', '300 g', '330 g'], a: 1, hint: '50 is halfway between 40 and 60.', why: 'Halfway between 240 g and 290 g is about 265 g.' },
      { l: 2, q: 'A ball is dropped from different heights. Height (m) → bounce (m): 1 → 0.6, 2 → 1.2, 3 → 1.8. Predict the bounce from 5 m.', c: ['2.4 m', '3.0 m', '3.6 m', '5.0 m'], a: 1, hint: 'The bounce is always the same fraction of the height.', why: 'The bounce is 0.6 times the height, so 0.6 × 5 = 3.0 m.' },
      { l: 3, q: 'Study 1 kept water at 25 °C and varied salt; Study 2 kept salt constant and varied temperature. Which study tests the effect of temperature?', c: ['Study 1', 'Study 2', 'Both', 'Neither'], a: 1, hint: 'Which study changed temperature on purpose?', why: 'Study 2 varied temperature while holding salt constant, isolating temperature\'s effect.' },
      { l: 3, q: 'Scientist A says a lake\'s fish decline is due to warming water. Scientist B says it is due to pollution. Which finding would most support Scientist B?', c: ['Water temperature rose 3 °C', 'Fish declined only downstream of a factory outlet', 'Fish declined equally everywhere in the lake', 'Ice formed later each winter'], a: 1, hint: 'Which result points to a pollution source specifically?', why: 'Decline concentrated near a factory outlet points to pollution rather than lake-wide warming.' },
    ],
  }),
];
