// essays.js — college application essays: craft lessons, practice, and a draft reviewer.
import { bankTopic, step, title, para, formula, bullets } from './kit.js';

export const WRITING = [
  bankTopic({
    id: 'essays', name: 'College Essays', subject: 'Writing', grade: 12, benchmarkSeconds: 60,
    keywords: ['college essay', 'college essays', 'personal statement', 'common app', 'application essay', 'supplemental essay', 'my essay', 'essay'],
    lesson: [
      step("A great college essay isn't a list of achievements. It's a story that shows who you are and how you think. Admissions readers want to finish it feeling like they've met you.", title('College Essays'), bullets(['Small, specific moment > big, general topic', 'Show, don\'t tell: details, dialogue, action', 'Reflection: what changed in how you think?', 'Your real voice, not a thesaurus'])),
      step("A simple structure that works: open in the middle of a moment, zoom out to give context, then spend the last third reflecting on what it means for who you are now and who you're becoming.", formula('Hook (a moment) → Context → Turning point → Reflection', 'blue')),
      step("The Common App personal statement has a six hundred fifty word limit. Paste a draft into the message box any time, and I'll review it: length, opening, clichés, showing versus telling, sentence variety, and reflection.", para('Tip: paste your draft and say "review my essay."', 'green')),
    ],
    questions: [
      { l: 1, q: 'Which opening line is strongest for a college essay?', c: ['Ever since I was young, I have always loved science.', 'Webster\'s Dictionary defines leadership as…', 'The beaker cracked the moment I lifted it, and twelve hours of work spilled across the lab bench.', 'I am a hardworking and dedicated student.'], a: 2, hint: 'Which one drops you into a specific moment?', why: 'It starts in a vivid, specific moment that makes the reader want to know what happens next. The others are clichés or generic claims.' },
      { l: 1, q: 'What is the word limit for the Common App personal statement?', c: ['250 words', '500 words', '650 words', '1,000 words'], a: 2, hint: 'It is a bit more than a page.', why: 'The Common App personal statement allows up to 650 words.' },
      { l: 2, q: 'Which sentence SHOWS rather than tells?', c: ['I was very nervous before my speech.', 'My hands shook so hard that my notecards rattled against the podium.', 'I felt really scared.', 'Public speaking makes me anxious.'], a: 1, hint: 'Which one lets you see it happening?', why: 'Shaking hands and rattling notecards let the reader see the nerves instead of being told about them.' },
      { l: 2, q: 'Which topic is most likely to produce a distinctive essay?', c: ['Winning the state championship', 'Teaching my grandmother to video call during lockdown', 'Why I want to be a doctor', 'My mission trip changed my life'], a: 1, hint: 'Small and specific beats big and common.', why: 'A small, specific, personal moment is more memorable than topics thousands of applicants write about.' },
      { l: 3, q: 'Which ending sentence shows the strongest reflection?', c: ['In conclusion, I learned a lot.', 'That is why I am a great fit for your university.', 'I still don\'t know how to fix every broken thing, but I\'ve stopped being afraid to take them apart.', 'This experience changed my life forever.'], a: 2, hint: 'Which one shows a specific change in thinking?', why: 'It reflects on a specific, honest change in mindset, without summarizing or flattering the college.' },
      { l: 3, q: 'A draft spends 600 of 650 words describing a robotics competition and one sentence on what it meant. What is the best revision?', c: ['Add more technical detail', 'Cut description to about two-thirds and expand reflection', 'Add a quote from a famous inventor', 'Change the topic to community service'], a: 1, hint: 'Readers want to know what it says about YOU.', why: 'Strong essays balance story and reflection. Trimming the play-by-play leaves room to show growth and thinking.' },
    ],
  }),
];

/* ------------------------------------------------------------------ */
/* Essay reviewer: rule-based feedback on a draft                       */
/* ------------------------------------------------------------------ */

const CLICHES = ['ever since i was', 'since i was young', 'since i was little', 'i have always', 'webster', 'dictionary defines', 'changed my life', 'comfort zone', 'make a difference', 'at the end of the day', 'in today\'s society', 'hard work pays off', 'everything happens for a reason', 'follow my dreams', 'follow my passion', 'think outside the box', 'it is what it is', 'i learned a lot', 'opened my eyes', 'step out of', 'in conclusion', 'the rest is history', 'a whole new world', 'life is a journey', 'never give up'];
const TELLING = ['i was very', 'i felt', 'i was so', 'i am passionate', 'i am a hardworking', 'i am dedicated', 'i learned that', 'it was amazing', 'it was hard', 'really', 'very'];
const REFLECT = ['realized', 'understand', 'learned', 'now i', 'taught me', 'i began to', 'i see', 'i wonder', 'i still', 'i\'ve come to', 'perspective', 'i no longer', 'changed how'];

export function looksLikeEssay(text) {
  return (text.match(/\b[\w'’-]+\b/g) || []).length >= 80;
}

/** Review an essay draft. Returns word count, a score out of 100, and feedback items. */
export function reviewEssay(raw) {
  const text = raw.replace(/\s+/g, ' ').trim();
  const lower = text.toLowerCase();
  const words = text.match(/\b[\w'’-]+\b/g) || [];
  const wc = words.length;
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 2);
  const lens = sentences.map((s) => (s.match(/\b[\w'’-]+\b/g) || []).length);
  const avg = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length);
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - avg) ** 2, 0) / Math.max(1, lens.length));
  const first = (sentences[0] || '').toLowerCase();
  const items = [];

  // Length
  if (wc > 650) items.push({ ok: false, label: 'Length', detail: `${wc} words. That's ${wc - 650} over the 650-word Common App limit. Look for sentences that repeat an idea.` });
  else if (wc < 350) items.push({ ok: false, label: 'Length', detail: `${wc} words. You have room to grow; strong personal statements usually land between 500 and 650.` });
  else items.push({ ok: true, label: 'Length', detail: `${wc} words, a good length (limit 650).` });

  // Opening
  const flatOpen = CLICHES.some((c) => first.includes(c)) || /^(i am|my name is|hello|in this essay)/.test(first) || first.startsWith('"');
  items.push(flatOpen
    ? { ok: false, label: 'Opening', detail: 'Your first sentence starts in a very common way. Try opening inside a specific moment: a sound, an action, a line of dialogue.' }
    : { ok: true, label: 'Opening', detail: 'Your opening avoids the most common clichés.' });

  // Clichés
  const found = CLICHES.filter((c) => lower.includes(c));
  items.push(found.length
    ? { ok: false, label: 'Clichés', detail: `Watch for overused phrases: "${found.slice(0, 3).join('", "')}". Replace them with something only you could write.` }
    : { ok: true, label: 'Clichés', detail: 'No common clichés found.' });

  // Show vs tell
  const tells = TELLING.reduce((n, t) => n + (lower.split(t).length - 1), 0);
  const per100 = (tells / Math.max(1, wc)) * 100;
  items.push(per100 > 1.2
    ? { ok: false, label: 'Show, don\'t tell', detail: `I counted ${tells} "telling" phrases like "I felt" or "very". Pick one or two and show them through action or detail instead.` }
    : { ok: true, label: 'Show, don\'t tell', detail: 'You mostly show rather than tell.' });

  // Sentence variety
  items.push(sd < 4 && sentences.length >= 6
    ? { ok: false, label: 'Sentence variety', detail: `Most sentences are about ${Math.round(avg)} words long. Mix in a short punchy sentence and a longer flowing one for rhythm.` }
    : { ok: true, label: 'Sentence variety', detail: 'Good mix of sentence lengths.' });

  // Reflection in the final third
  const lastThird = lower.slice(Math.floor(lower.length * 0.66));
  const refl = REFLECT.filter((r) => lastThird.includes(r)).length;
  items.push(refl === 0
    ? { ok: false, label: 'Reflection', detail: 'The ending doesn\'t clearly reflect yet. In the last third, explain how this changed the way you think or act.' }
    : { ok: true, label: 'Reflection', detail: 'Your ending includes reflection. Make sure it is specific, not a summary.' });

  // Specificity: numbers, names, sensory details
  const specifics = (text.match(/\b\d+\b/g) || []).length + (text.match(/(?<!^|[.!?]\s)\b[A-Z][a-z]+/g) || []).length;
  items.push(specifics < Math.max(3, wc / 120)
    ? { ok: false, label: 'Specific details', detail: 'Add concrete details: names, places, numbers, what things looked, sounded, or smelled like.' }
    : { ok: true, label: 'Specific details', detail: 'You use concrete, specific details.' });

  // Passive voice
  const passive = (lower.match(/\b(was|were|been|being|is|are)\s+\w+ed\b/g) || []).length;
  if (passive >= 4) items.push({ ok: false, label: 'Passive voice', detail: `About ${passive} passive constructions. Active verbs make you the one acting: "I built" instead of "it was built".` });

  const score = Math.round((items.filter((i) => i.ok).length / items.length) * 100);
  return { wc, score, items };
}
