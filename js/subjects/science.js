// science.js — from states of matter in early grades to college physics.
import { rand, pick } from './parse.js';
import { numericTopic, bankTopic, step, title, para, formula, bullets } from './kit.js';

const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

export const SCIENCE = [
  bankTopic({
    id: 'matter', name: 'States of Matter', subject: 'Science', grade: 2,
    keywords: ['states of matter', 'solid', 'liquid', 'gas', 'melting', 'freezing', 'evaporation', 'boiling', 'condensation'],
    lesson: [
      step("Everything around you is made of matter, and matter usually comes in three states: solid, liquid, and gas.", title('States of Matter'), bullets(['Solid: keeps its own shape (ice, a rock)', 'Liquid: takes the shape of its container (water, juice)', 'Gas: spreads out to fill any space (steam, air)'])),
      step("Adding heat can change the state. Ice melts into water, and water boils into steam. Taking heat away does the opposite: steam condenses, and water freezes.", formula('solid ⇄ liquid ⇄ gas', 'blue'), para('melting → , boiling → ;  ← freezing, ← condensing', 'ink', 26)),
    ],
    questions: [
      { l: 1, q: 'What state of matter is an ice cube?', c: ['Solid', 'Liquid', 'Gas'], a: 0, hint: 'Does it keep its own shape?', why: 'Ice keeps its own shape, so it is a solid.' },
      { l: 1, q: 'Which one is a gas?', c: ['Milk', 'Steam', 'A pencil'], a: 1, hint: 'Which one spreads out into the air?', why: 'Steam is water as a gas. It spreads out to fill the space.' },
      { l: 1, q: 'Juice poured into a cup takes the shape of the cup. What state is the juice?', c: ['Solid', 'Liquid', 'Gas'], a: 1, hint: 'Liquids take the shape of their container.', why: 'Liquids flow and take the shape of whatever holds them.' },
      { l: 2, q: 'What is it called when a liquid turns into a solid?', c: ['Melting', 'Boiling', 'Freezing', 'Condensing'], a: 2, hint: 'Think about water in the freezer.', why: 'Freezing is when a liquid loses heat and becomes a solid.' },
      { l: 2, q: 'Water droplets form on the outside of a cold glass. What is happening?', c: ['Melting', 'Condensation', 'Evaporation', 'Freezing'], a: 1, hint: 'Water vapor from the air touches something cold.', why: 'Water vapor in the air cools on the glass and turns back into liquid. That is condensation.' },
      { l: 3, q: 'A puddle disappears on a sunny day. Where did the water go?', c: ['It froze', 'It evaporated into the air as a gas', 'It turned into a solid', 'It melted'], a: 1, hint: 'The sun adds heat to the liquid.', why: 'Heat from the sun turns liquid water into water vapor, a gas. That is evaporation.' },
    ],
  }),

  bankTopic({
    id: 'photosynthesis', name: 'Photosynthesis & Plants', subject: 'Science', grade: 5,
    keywords: ['photosynthesis', 'chlorophyll', 'chloroplast', 'plants make food', 'glucose', 'carbon dioxide'],
    lesson: [
      step("Plants make their own food using sunlight. That process is called photosynthesis.", title('Photosynthesis'), formula('CO₂ + H₂O + light → sugar + O₂')),
      step("Leaves take in carbon dioxide from the air, roots bring up water, and the green chlorophyll in chloroplasts captures sunlight's energy. The plant makes sugar for energy and releases oxygen, which we breathe.", bullets(['Inputs: carbon dioxide, water, sunlight', 'Outputs: glucose (sugar) and oxygen', 'Where: chloroplasts, mostly in leaves'])),
    ],
    questions: [
      { l: 1, q: 'What do plants need from the sun to make food?', c: ['Light energy', 'Oxygen', 'Soil', 'Salt'], a: 0, hint: 'Photo- means light.', why: 'Plants capture light energy from the sun to power photosynthesis.' },
      { l: 1, q: 'Which gas do plants release during photosynthesis?', c: ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Helium'], a: 1, hint: "It's the gas we need to breathe.", why: 'Photosynthesis releases oxygen as a product.' },
      { l: 2, q: 'Which gas do plants take IN for photosynthesis?', c: ['Oxygen', 'Carbon dioxide', 'Hydrogen', 'Steam'], a: 1, hint: 'Animals breathe this gas out.', why: 'Leaves take in carbon dioxide through tiny pores called stomata.' },
      { l: 2, q: 'What green pigment captures sunlight in leaves?', c: ['Chlorophyll', 'Melanin', 'Hemoglobin', 'Keratin'], a: 0, hint: 'It starts with "chloro", meaning green.', why: 'Chlorophyll in chloroplasts absorbs light, which is why leaves look green.' },
      { l: 3, q: 'A plant is kept in a dark closet for two weeks. What happens first?', c: ['It makes more sugar', 'It can no longer make food through photosynthesis', 'It starts releasing more oxygen', 'Nothing changes'], a: 1, hint: 'What input is missing?', why: 'Without light, photosynthesis stops, so the plant cannot make new sugar.' },
      { l: 3, q: 'Which is the correct product side of the photosynthesis equation?', c: ['CO₂ + H₂O', 'Glucose + O₂', 'Light + CO₂', 'O₂ + H₂O'], a: 1, hint: 'Products are what the plant makes.', why: 'Photosynthesis produces glucose (C₆H₁₂O₆) and oxygen.' },
    ],
  }),

  numericTopic({
    id: 'density', name: 'Density', subject: 'Science', grade: 6, benchmarkSeconds: 60,
    keywords: ['density', 'mass', 'volume', 'float', 'sink', 'g/cm'],
    lesson: [
      step("Density tells you how much stuff is packed into a space. It's mass divided by volume.", title('Density'), formula('D = m / V', 'blue', true)),
      step("A block with a mass of twenty grams and a volume of ten cubic centimeters has a density of two grams per cubic centimeter. Water's density is one, so anything denser than one sinks in water.", formula('D = 20 g / 10 cm³ = 2 g/cm³'), para('Denser than water (1 g/cm³) → sinks.  Less dense → floats.', 'green')),
    ],
    gen(l) {
      if (l === 1) { const V = rand(2, 10), D = rand(1, 9), m = V * D; return { prompt: `An object has a mass of ${m} grams and a volume of ${V} cubic centimeters. What is its density in grams per cubic centimeter?`, board: `m = ${m} g, V = ${V} cm³, D = ?`, answer: D, steps: [['Density is mass over volume.', 'D = m / V'], [`${m} divided by ${V} is ${D} grams per cubic centimeter.`, `D = ${m}/${V} = ${D} g/cm³`]], hints: ['Density = mass ÷ volume.', `Divide ${m} by ${V}.`] }; }
      if (l === 2) { const V = rand(3, 20), D = pick([0.8, 1.5, 2.7, 7.9, 11.3]), m = round(D * V, 1); return { prompt: `A material has a density of ${D} grams per cubic centimeter. What is the mass of ${V} cubic centimeters of it, in grams?`, board: `D = ${D} g/cm³, V = ${V} cm³, m = ?`, answer: m, tol: 0.06, steps: [['Rearrange: mass is density times volume.', 'm = D × V'], [`${D} times ${V} is ${m} grams.`, `m = ${D} × ${V} = ${m} g`]], hints: ['Rearrange D = m/V to solve for m.', 'm = D × V'] }; }
      const D = pick([0.9, 2.5, 4, 8]), m = rand(20, 200), V = round(m / D, 1);
      return { prompt: `A rock has a mass of ${m} grams and a density of ${D} grams per cubic centimeter. What is its volume in cubic centimeters? Round to the nearest tenth.`, board: `m = ${m} g, D = ${D} g/cm³, V = ?`, answer: V, tol: 0.06, steps: [['Rearrange: volume is mass over density.', 'V = m / D'], [`${m} divided by ${D} is about ${V}.`, `V = ${m}/${D} ≈ ${V} cm³`]], hints: ['Rearrange D = m/V to solve for V.', 'V = m ÷ D'] };
    },
  }),

  bankTopic({
    id: 'cells', name: 'Cells & Organelles', subject: 'Science', grade: 7,
    keywords: ['cell', 'cells', 'organelle', 'mitochondria', 'nucleus', 'ribosome', 'cell membrane', 'cell wall'],
    lesson: [
      step("Cells are the basic units of life. Inside, tiny structures called organelles each do a job, like the departments of a factory.", title('Cells & Organelles'), bullets(['Nucleus: holds DNA, the control center', 'Mitochondria: release energy from food', 'Ribosomes: build proteins', 'Cell membrane: controls what goes in and out'])),
      step("Plant cells also have a cell wall for support, chloroplasts for photosynthesis, and a large central vacuole for storing water.", para('Plant only: cell wall, chloroplasts, large central vacuole', 'green')),
    ],
    questions: [
      { l: 1, q: 'Which organelle is known as the control center of the cell?', c: ['Nucleus', 'Ribosome', 'Vacuole', 'Cell wall'], a: 0, hint: 'It holds the DNA.', why: 'The nucleus contains the DNA that directs the cell.' },
      { l: 1, q: 'Which organelle releases energy from food?', c: ['Chloroplast', 'Mitochondria', 'Nucleus', 'Golgi body'], a: 1, hint: "It's called the powerhouse of the cell.", why: 'Mitochondria carry out cellular respiration, releasing energy as ATP.' },
      { l: 2, q: 'Which structure is found in plant cells but NOT animal cells?', c: ['Cell membrane', 'Mitochondria', 'Cell wall', 'Ribosomes'], a: 2, hint: 'It gives plants their stiff support.', why: 'Plant cells have a rigid cell wall made of cellulose; animal cells do not.' },
      { l: 2, q: 'Which organelle builds proteins?', c: ['Ribosome', 'Lysosome', 'Vacuole', 'Nucleus'], a: 0, hint: 'They are tiny and can sit on the rough ER.', why: 'Ribosomes read instructions from RNA and assemble proteins.' },
      { l: 3, q: 'A cell has a nucleus, mitochondria, and a cell wall, but no chloroplasts. What could it be?', c: ['A bacterium', 'A plant leaf cell', 'A fungus cell', 'A human cell'], a: 2, hint: 'Which organisms have cell walls but do not photosynthesize?', why: 'Fungi have a nucleus and cell walls (made of chitin) but no chloroplasts.' },
      { l: 3, q: 'Why does a muscle cell have many more mitochondria than a skin cell?', c: ['It needs more DNA', 'It uses much more energy', 'It makes more sugar', 'It stores more water'], a: 1, hint: 'What does mitochondria provide?', why: 'Muscle cells use lots of energy, so they need many mitochondria to supply ATP.' },
    ],
  }),

  numericTopic({
    id: 'newton', name: "Newton's Second Law", subject: 'Science', grade: 8, benchmarkSeconds: 70,
    keywords: ["newton's second law", 'newton', 'force', 'acceleration', 'f = ma', 'f=ma', 'net force', 'friction'],
    lesson: [
      step("Newton's second law says a force makes a mass accelerate. Force equals mass times acceleration.", title("Newton's Second Law"), formula('F = m · a', 'blue', true), para('Force in newtons (N), mass in kg, acceleration in m/s²')),
      step("Push a two kilogram cart with a net force of ten newtons, and it accelerates at five meters per second squared. Same push on a heavier cart, smaller acceleration.", formula('a = F / m = 10 / 2 = 5 m/s²', 'green')),
      step("Net force means all forces combined. If you push with thirty newtons and friction pushes back with ten, the net force is twenty.", formula('F_net = 30 − 10 = 20 N')),
    ],
    gen(l) {
      const m = rand(2, 12), a = rand(2, 9);
      if (l === 1) return { prompt: `A ${m} kilogram object accelerates at ${a} meters per second squared. What net force acts on it, in newtons?`, board: `m = ${m} kg, a = ${a} m/s², F = ?`, answer: m * a, steps: [['Force is mass times acceleration.', 'F = m · a'], [`${m} times ${a} is ${m * a} newtons.`, `F = ${m}·${a} = ${m * a} N`]], hints: ['Use F = m·a.', `Multiply ${m} by ${a}.`] };
      if (l === 2) return { prompt: `A net force of ${m * a} newtons acts on a ${m} kilogram object. What is its acceleration in meters per second squared?`, board: `F = ${m * a} N, m = ${m} kg, a = ?`, answer: a, steps: [['Rearrange: acceleration is force over mass.', 'a = F / m'], [`${m * a} divided by ${m} is ${a}.`, `a = ${a} m/s²`]], hints: ['Rearrange F = m·a for a.', 'a = F ÷ m'] };
      const f = rand(5, 20), push = m * a + f;
      return { prompt: `You push a ${m} kilogram box with ${push} newtons, and friction pushes back with ${f} newtons. What is the box's acceleration in meters per second squared?`, board: `push ${push} N, friction ${f} N, m = ${m} kg, a = ?`, answer: a, steps: [['First find the net force.', `F_net = ${push} − ${f} = ${push - f} N`], [`Then divide by the mass: ${a}.`, `a = ${push - f}/${m} = ${a} m/s²`]], hints: ['Friction works against your push.', 'Net force = push − friction. Then a = F_net ÷ m.'] };
    },
  }),

  numericTopic({
    id: 'ohm', name: "Electricity & Ohm's Law", subject: 'Science', grade: 9, benchmarkSeconds: 70,
    keywords: ["ohm's law", 'ohm', 'voltage', 'current', 'resistance', 'circuit', 'resistor', 'amps', 'volts'],
    lesson: [
      step("Ohm's law connects voltage, current, and resistance. Voltage equals current times resistance.", title("Ohm's Law"), formula('V = I · R', 'blue', true), para('V in volts, I in amps, R in ohms (Ω)')),
      step("Think of voltage as the push, current as the flow, and resistance as how hard it is for charge to get through. A twelve volt battery across a four ohm resistor drives three amps.", formula('I = V / R = 12 / 4 = 3 A', 'green')),
      step("Resistors in series simply add up.", formula('R_total = R₁ + R₂ + …')),
    ],
    gen(l) {
      const I = rand(1, 6), R = rand(2, 12);
      if (l === 1) return { prompt: `A current of ${I} amps flows through a ${R} ohm resistor. What is the voltage in volts?`, board: `I = ${I} A, R = ${R} Ω, V = ?`, answer: I * R, steps: [['Voltage is current times resistance.', 'V = I·R'], [`${I} times ${R} is ${I * R} volts.`, `V = ${I * R} V`]], hints: ['Use V = I·R.', `Multiply ${I} by ${R}.`] };
      if (l === 2) return { prompt: `A ${I * R} volt battery is connected to a ${R} ohm resistor. What current flows, in amps?`, board: `V = ${I * R} V, R = ${R} Ω, I = ?`, answer: I, steps: [['Rearrange for current.', 'I = V / R'], [`${I * R} divided by ${R} is ${I} amps.`, `I = ${I} A`]], hints: ['Rearrange V = I·R for I.', 'I = V ÷ R'] };
      const R1 = rand(2, 8), R2 = rand(2, 8), Rt = R1 + R2;
      return { prompt: `A ${Rt * I} volt battery powers a ${R1} ohm and a ${R2} ohm resistor in series. What current flows, in amps?`, board: `V = ${Rt * I} V, R₁ = ${R1} Ω, R₂ = ${R2} Ω (series), I = ?`, answer: I, steps: [['Series resistors add.', `R = ${R1} + ${R2} = ${Rt} Ω`], [`Current is ${Rt * I} divided by ${Rt}, which is ${I} amps.`, `I = ${Rt * I}/${Rt} = ${I} A`]], hints: ['In series, add the resistances first.', 'Then use I = V ÷ R_total.'] };
    },
  }),

  numericTopic({
    id: 'genetics', name: 'Genetics & Punnett Squares', subject: 'Science', grade: 9, benchmarkSeconds: 80,
    keywords: ['punnett', 'punnett square', 'genetics', 'allele', 'dominant', 'recessive', 'genotype', 'phenotype', 'heterozygous', 'homozygous'],
    lesson: [
      step("Each parent passes one allele for a trait. A capital letter is dominant, lowercase is recessive. A recessive trait only shows up if both alleles are recessive.", title('Punnett Squares'), para('Aa × Aa', 'blue', 40)),
      step("Set up a two by two grid: one parent's alleles across the top, the other's down the side. Fill each box with one from each.", { t: 'cells', x: 120, y: 330, values: ['', 'A', 'a'], size: 34, color: 'blue' }, { t: 'cells', x: 120, y: 395, values: ['A', 'AA', 'Aa'], size: 34 }, { t: 'cells', x: 120, y: 460, values: ['a', 'Aa', 'aa'], size: 34 }),
      step("Three of the four boxes have at least one big A, so seventy-five percent show the dominant trait, and twenty-five percent, the a-a box, show the recessive trait.", { t: 'write', text: '3/4 dominant  ·  1/4 recessive', x: 480, y: 420, size: 32, color: 'green' }),
    ],
    gen(l) {
      const crosses = [['Aa', 'Aa', 25, 75], ['Aa', 'aa', 50, 50], ['AA', 'aa', 0, 100], ['AA', 'Aa', 0, 100]];
      if (l < 3) {
        const [p1, p2, rec, dom] = pick(crosses), askRec = l === 1 || Math.random() < 0.5;
        const ans = askRec ? rec : dom;
        return { prompt: `Cross ${p1.split('').join(' ')} with ${p2.split('').join(' ')}. What percent of offspring show the ${askRec ? 'recessive' : 'dominant'} trait?`, board: `${p1} × ${p2}: % ${askRec ? 'recessive' : 'dominant'} = ?`, answer: ans, steps: [['Fill in the Punnett square with one allele from each parent.', `${p1} × ${p2}`], [`${ans / 25} of the 4 boxes ${askRec ? 'are lowercase a a' : 'have a capital A'}, so ${ans} percent.`, `${ans / 25}/4 = ${ans}%`]], hints: ['Draw the 2×2 grid.', askRec ? 'Only "aa" shows the recessive trait.' : 'Any box with a capital A shows the dominant trait.'] };
      }
      return { prompt: 'In a dihybrid cross, A a B b times A a B b, what percent of offspring show BOTH dominant traits? Round to the nearest tenth.', board: 'AaBb × AaBb: % showing both dominant traits = ?', answer: 56.3, tol: 0.1, steps: [['Each trait alone is three quarters dominant.', 'P(A_) = 3/4,  P(B_) = 3/4'], ['Multiply for both: nine sixteenths, about 56.3 percent.', '3/4 × 3/4 = 9/16 ≈ 56.3%']], hints: ['Treat each gene separately.', 'Multiply the two probabilities.'] };
    },
  }),

  numericTopic({
    id: 'moles', name: 'Moles & Molar Mass', subject: 'Science', grade: 10, benchmarkSeconds: 90,
    keywords: ['mole', 'moles', 'molar mass', 'stoichiometry', 'grams to moles', 'avogadro', 'g/mol', 'chemistry'],
    lesson: [
      step("A mole is a counting unit for atoms, like a dozen but much bigger: six point zero two times ten to the twenty-third.", title('Moles & Molar Mass'), formula('1 mol = 6.02 × 10²³ particles')),
      step("Molar mass is the mass of one mole, found by adding atomic masses from the periodic table. Water, H two O, is two hydrogens at one each plus one oxygen at sixteen: eighteen grams per mole.", formula('H₂O: 2(1) + 16 = 18 g/mol', 'blue')),
      step("To convert, divide grams by molar mass to get moles, or multiply moles by molar mass to get grams.", formula('moles = grams ÷ molar mass', 'green', true)),
    ],
    gen(l) {
      const c = pick([['H₂O', 'water', 18, '2(1) + 16'], ['CO₂', 'carbon dioxide', 44, '12 + 2(16)'], ['CH₄', 'methane', 16, '12 + 4(1)'], ['NH₃', 'ammonia', 17, '14 + 3(1)'], ['NaCl', 'sodium chloride', 58.5, '23 + 35.5'], ['O₂', 'oxygen gas', 32, '2(16)'], ['C₆H₁₂O₆', 'glucose', 180, '6(12) + 12(1) + 6(16)']]);
      const [f, name, M, work] = c;
      if (l === 1) return { prompt: `What is the molar mass of ${name}, ${f}, in grams per mole? Use H = 1, C = 12, N = 14, O = 16, Na = 23, Cl = 35.5.`, board: `Molar mass of ${f} = ?   (H 1, C 12, N 14, O 16, Na 23, Cl 35.5)`, answer: M, tol: 0.1, steps: [['Add up the atomic masses.', `${f}: ${work}`], [`That's ${M} grams per mole.`, `= ${M} g/mol`]], hints: ['Count how many of each atom are in the formula.', 'Multiply each by its atomic mass and add.'] };
      const n = pick([0.5, 1.5, 2, 2.5, 3, 4]);
      if (l === 2) return { prompt: `How many moles are in ${round(n * M, 2)} grams of ${name}? Its molar mass is ${M} grams per mole.`, board: `${round(n * M, 2)} g of ${f} (M = ${M} g/mol) → mol = ?`, answer: n, tol: 0.02, steps: [['Divide grams by molar mass.', 'n = m / M'], [`${round(n * M, 2)} over ${M} is ${n} moles.`, `n = ${n} mol`]], hints: ['moles = grams ÷ molar mass.', `Divide by ${M}.`] };
      return { prompt: `What is the mass of ${n} moles of ${name}, ${f}? Use H = 1, C = 12, N = 14, O = 16, Na = 23, Cl = 35.5.`, board: `${n} mol of ${f} → grams = ?`, answer: round(n * M, 2), tol: 0.06, steps: [['First find the molar mass.', `${f}: ${work} = ${M} g/mol`], [`Then multiply by ${n} moles: ${round(n * M, 2)} grams.`, `${n} × ${M} = ${round(n * M, 2)} g`]], hints: ['Find the molar mass first.', 'grams = moles × molar mass.'] };
    },
  }),

  numericTopic({
    id: 'kinematics', name: 'Kinematics (Motion)', subject: 'Science', grade: 11, prereqs: ['newton'], benchmarkSeconds: 100,
    keywords: ['kinematics', 'velocity', 'displacement', 'free fall', 'projectile', 'initial velocity', 'motion', 'speed'],
    lesson: [
      step("Kinematics describes motion with constant acceleration using a few key equations.", title('Kinematics'), bullets(['v = v₀ + a·t', 'd = v₀·t + ½·a·t²', 'v² = v₀² + 2·a·d'])),
      step("Pick the equation that has your three known values and the one unknown. A car starting at five meters per second, accelerating at two for three seconds, ends at eleven meters per second.", formula('v = 5 + 2·3 = 11 m/s', 'green', true)),
    ],
    gen(l) {
      const v0 = rand(0, 10), a = rand(1, 5), t = rand(2, 8);
      if (l === 1) return { prompt: `A car starts at ${v0} meters per second and accelerates at ${a} meters per second squared for ${t} seconds. What is its final velocity?`, board: `v₀ = ${v0} m/s, a = ${a} m/s², t = ${t} s, v = ?`, answer: v0 + a * t, steps: [['Use v equals v naught plus a t.', 'v = v₀ + a·t'], [`${v0} plus ${a} times ${t} is ${v0 + a * t} meters per second.`, `v = ${v0} + ${a}·${t} = ${v0 + a * t} m/s`]], hints: ['You know v₀, a, and t. Which equation has those and v?', 'v = v₀ + a·t'] };
      if (l === 2) { const d = v0 * t + 0.5 * a * t * t; return { prompt: `An object starts at ${v0} meters per second and accelerates at ${a} meters per second squared. How far does it travel in ${t} seconds, in meters?`, board: `v₀ = ${v0}, a = ${a}, t = ${t}, d = ?`, answer: d, tol: 0.01, steps: [['Use the displacement equation.', 'd = v₀t + ½at²'], [`${v0 * t} plus ${0.5 * a * t * t} is ${d} meters.`, `d = ${v0 * t} + ${0.5 * a * t * t} = ${d} m`]], hints: ['You need distance with time and acceleration known.', 'd = v₀·t + ½·a·t²'] }; }
      const d = rand(10, 60), v = round(Math.sqrt(v0 * v0 + 2 * a * d), 1);
      return { prompt: `An object starts at ${v0} meters per second and accelerates at ${a} meters per second squared over ${d} meters. What is its final speed? Round to the nearest tenth.`, board: `v₀ = ${v0}, a = ${a}, d = ${d}, v = ?`, answer: v, tol: 0.06, steps: [['No time given, so use v squared equals v naught squared plus 2 a d.', `v² = ${v0}² + 2·${a}·${d} = ${v0 * v0 + 2 * a * d}`], [`Square root: about ${v} meters per second.`, `v ≈ ${v} m/s`]], hints: ["Time isn't given. Which equation doesn't need t?", 'v² = v₀² + 2·a·d, then take the square root.'] };
    },
  }),

  bankTopic({
    id: 'equilibrium', name: 'Chemical Equilibrium (AP Chem)', subject: 'Science', grade: 12, prereqs: ['moles'],
    keywords: ['equilibrium', 'le chatelier', 'equilibrium constant', 'reversible reaction', 'ap chem', 'ap chemistry', 'keq'],
    lesson: [
      step("In a reversible reaction, equilibrium is reached when the forward and reverse rates are equal. Concentrations stop changing, but both reactions keep going.", title('Chemical Equilibrium'), formula('aA + bB ⇌ cC + dD'), formula('K = [C]ᶜ[D]ᵈ / [A]ᵃ[B]ᵇ', 'blue')),
      step("Le Chatelier's principle: if you disturb a system at equilibrium, it shifts to partly undo the change. Add reactant, it shifts right. Remove product, it also shifts right. Increase pressure, it shifts toward fewer gas molecules.", bullets(['Add reactant → shift right (toward products)', 'Remove product → shift right', 'Increase pressure → shift to fewer moles of gas', 'Temperature changes K itself'])),
    ],
    questions: [
      { l: 1, q: 'At equilibrium, which statement is true?', c: ['All reactions stop', 'Forward and reverse rates are equal', 'Only products remain', 'Concentrations are always equal'], a: 1, hint: 'Equilibrium is dynamic.', why: 'Both reactions continue at the same rate, so concentrations stay constant, though not necessarily equal.' },
      { l: 1, q: 'For N₂ + 3H₂ ⇌ 2NH₃, adding more N₂ shifts the equilibrium which way?', c: ['Toward reactants (left)', 'Toward products (right)', 'No shift', 'It stops the reaction'], a: 1, hint: 'The system tries to use up what you added.', why: 'Adding a reactant pushes the system to make more product, a shift to the right.' },
      { l: 2, q: 'For N₂(g) + 3H₂(g) ⇌ 2NH₃(g), increasing the pressure shifts the equilibrium:', c: ['Left, toward 4 moles of gas', 'Right, toward 2 moles of gas', 'No shift', 'It depends on the catalyst'], a: 1, hint: 'Count moles of gas on each side.', why: 'Higher pressure favors the side with fewer gas moles: 2 on the right vs 4 on the left.' },
      { l: 2, q: 'What does adding a catalyst do to a system at equilibrium?', c: ['Shifts it right', 'Shifts it left', 'Changes K', 'Nothing to the position; it only reaches equilibrium faster'], a: 3, hint: 'Catalysts speed up both directions equally.', why: 'A catalyst lowers activation energy for both directions, so it changes speed but not the equilibrium position or K.' },
      { l: 3, q: 'For an exothermic reaction, raising the temperature will:', c: ['Increase K and shift right', 'Decrease K and shift left', 'Not change K', 'Increase the rate of only the forward reaction'], a: 1, hint: 'Treat heat as a product of an exothermic reaction.', why: 'Heat acts like a product. Adding heat shifts left and lowers K.' },
      { l: 3, q: 'If Q < K for a reaction, what happens next?', c: ['It shifts left to make reactants', 'It shifts right to make products', 'It is already at equilibrium', 'K decreases'], a: 1, hint: 'Q < K means there is too little product right now.', why: 'When Q is less than K, there is too little product, so the reaction proceeds forward (right).' },
    ],
  }),

  numericTopic({
    id: 'photon', name: 'Quantum: Photon Energy (College Physics)', subject: 'Science', grade: 13, prereqs: ['kinematics'], benchmarkSeconds: 120,
    keywords: ['photon', 'quantum', 'planck', 'wavelength', 'frequency', 'photoelectric', 'electron volt', 'ev', 'modern physics'],
    lesson: [
      step("Light comes in packets of energy called photons. A photon's energy depends on its frequency: E equals h times f, where h is Planck's constant.", title('Photon Energy'), formula('E = h·f', 'blue', true), para('h = 6.626 × 10⁻³⁴ J·s')),
      step("Since c equals wavelength times frequency, you can also write E equals h c over lambda. Shorter wavelength means more energy. That's why ultraviolet light can burn and radio waves can't.", formula('E = hc / λ'), para('c = 3.00 × 10⁸ m/s,  1 eV = 1.602 × 10⁻¹⁹ J', 'ink', 26)),
    ],
    gen(l) {
      const h = 6.626e-34, c = 3e8, eV = 1.602e-19;
      if (l === 1) { const f = pick([4, 5, 6, 7.5]); const E = round((h * f * 1e14) / 1e-19, 2); return { prompt: `A photon has a frequency of ${f} times ten to the fourteenth hertz. What is its energy in units of ten to the negative nineteen joules?`, board: `f = ${f} × 10¹⁴ Hz.  E = ? × 10⁻¹⁹ J`, answer: E, rel: 0.02, steps: [['Use E equals h f.', 'E = (6.626 × 10⁻³⁴)(f)'], [`That's about ${E} times ten to the negative nineteen joules.`, `E ≈ ${E} × 10⁻¹⁹ J`]], hints: ['E = h·f', 'Multiply 6.626 × 10⁻³⁴ by the frequency, then express in 10⁻¹⁹ J.'] }; }
      const lam = pick([400, 450, 500, 550, 600, 650, 700]);
      const EJ = (h * c) / (lam * 1e-9);
      if (l === 2) { const E = round(EJ / 1e-19, 2); return { prompt: `What is the energy of a ${lam} nanometer photon, in units of ten to the negative nineteen joules?`, board: `λ = ${lam} nm.  E = ? × 10⁻¹⁹ J`, answer: E, rel: 0.02, steps: [['Use E equals h c over lambda, with lambda in meters.', `E = (6.626e-34)(3e8) / (${lam}e-9)`], [`About ${E} times ten to the negative nineteen joules.`, `E ≈ ${E} × 10⁻¹⁹ J`]], hints: ['Convert nanometers to meters: × 10⁻⁹.', 'E = h·c ÷ λ'] }; }
      const E = round(EJ / eV, 2);
      return { prompt: `What is the energy of a ${lam} nanometer photon in electron volts?`, board: `λ = ${lam} nm.  E = ? eV`, answer: E, rel: 0.02, steps: [['Find the energy in joules with h c over lambda.', `E = ${round(EJ / 1e-19, 2)} × 10⁻¹⁹ J`], [`Divide by 1.602 times ten to the negative nineteen: about ${E} electron volts.`, `E ≈ ${E} eV`]], hints: ['First find E in joules with E = hc/λ.', 'Then divide by 1.602 × 10⁻¹⁹ J per eV. (Shortcut: E ≈ 1240 / λ in nm.)'] };
    },
  }),
];
