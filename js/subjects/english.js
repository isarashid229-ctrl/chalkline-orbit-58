// english.js — grammar, reading, and language skills from early grades to AP level.
import { bankTopic, step, title, para, formula, bullets } from './kit.js';

export const ENGLISH = [
  bankTopic({
    id: 'partsofspeech', name: 'Parts of Speech', subject: 'English', grade: 2,
    keywords: ['parts of speech', 'noun', 'verb', 'adjective', 'adverb', 'pronoun', 'nouns', 'verbs', 'adjectives'],
    lesson: [
      step("Every word in a sentence has a job. Those jobs are called parts of speech.", title('Parts of Speech'), bullets(['Noun: a person, place, or thing (dog, park)', 'Verb: an action or state (run, is)', 'Adjective: describes a noun (fluffy, tall)', 'Adverb: describes a verb (quickly, softly)'])),
      step("In the sentence, the fluffy dog ran quickly: dog is the noun, ran is the verb, fluffy is the adjective, and quickly is the adverb.", formula('The fluffy dog ran quickly.'), para('adjective · noun · verb · adverb', 'blue')),
    ],
    questions: [
      { l: 1, q: 'In "The cat sleeps," which word is the verb?', c: ['The', 'cat', 'sleeps'], a: 2, hint: 'Which word is the action?', why: '"Sleeps" is what the cat does, so it is the verb.' },
      { l: 1, q: 'Which word is a noun?', c: ['happy', 'school', 'jump', 'slowly'], a: 1, hint: 'A noun is a person, place, or thing.', why: 'A school is a place, so it is a noun.' },
      { l: 2, q: 'In "She wore a bright red coat," which word is an adjective?', c: ['She', 'wore', 'bright', 'coat'], a: 2, hint: 'Which word describes the coat?', why: '"Bright" (and "red") describe the coat, so they are adjectives.' },
      { l: 2, q: 'In "He spoke softly," what part of speech is "softly"?', c: ['Noun', 'Verb', 'Adjective', 'Adverb'], a: 3, hint: 'It tells HOW he spoke.', why: '"Softly" describes the verb "spoke," so it is an adverb. Many adverbs end in -ly.' },
      { l: 3, q: 'In "They went to the park after lunch," which word is a pronoun?', c: ['They', 'went', 'park', 'after'], a: 0, hint: 'A pronoun replaces a noun.', why: '"They" stands in for the names of the people, so it is a pronoun.' },
      { l: 3, q: 'In "Running is fun," what part of speech is "Running"?', c: ['Verb', 'Noun', 'Adverb', 'Adjective'], a: 1, hint: 'What is the subject of the sentence?', why: 'Here "running" names an activity and is the subject, so it acts as a noun (a gerund).' },
    ],
  }),

  bankTopic({
    id: 'sva', name: 'Subject–Verb Agreement', subject: 'English', grade: 5, prereqs: ['partsofspeech'],
    keywords: ['subject verb agreement', 'subject-verb agreement', 'singular', 'plural', 'agreement'],
    lesson: [
      step("The verb has to match its subject. A singular subject takes a singular verb, and a plural subject takes a plural verb.", title('Subject–Verb Agreement'), formula('The dog barks.   The dogs bark.')),
      step("Watch out for phrases between the subject and verb. In, the box of crayons is on the table, the subject is box, not crayons, so the verb is is.", formula('The box (of crayons) is on the table.', 'blue'), para('Cross out the "of…" phrase to find the real subject.', 'green')),
      step("Words like each, everyone, and nobody are singular. Two subjects joined by and are plural.", bullets(['Each of the students has a book.', 'Maya and Leo are friends.'])),
    ],
    questions: [
      { l: 1, q: 'Choose the correct verb: "My brother ___ soccer."', c: ['play', 'plays'], a: 1, hint: 'Is "brother" one person or more?', why: '"Brother" is singular, so it takes the singular verb "plays."' },
      { l: 1, q: 'Choose the correct verb: "The birds ___ south in winter."', c: ['fly', 'flies'], a: 0, hint: '"Birds" is plural.', why: 'A plural subject takes a plural verb: the birds fly.' },
      { l: 2, q: 'Choose the correct verb: "The box of crayons ___ on the table."', c: ['is', 'are'], a: 0, hint: 'Cross out "of crayons."', why: 'The subject is "box," which is singular, so "is."' },
      { l: 2, q: 'Choose the correct verb: "Each of the players ___ a jersey."', c: ['have', 'has'], a: 1, hint: '"Each" means each one.', why: '"Each" is singular, so the verb is "has."' },
      { l: 3, q: 'Which sentence is correct?', c: ['Neither the teacher nor the students was ready.', 'Neither the teacher nor the students were ready.', 'Neither the teacher nor the students is ready.'], a: 1, hint: 'With "neither…nor," match the closer subject.', why: 'With neither/nor, the verb agrees with the nearer subject, "students," so "were."' },
      { l: 3, q: 'Which sentence is correct?', c: ['There is many reasons to stay.', 'There are many reasons to stay.', 'There be many reasons to stay.'], a: 1, hint: 'Find the real subject after "there."', why: 'The subject is "reasons," which is plural, so "there are."' },
    ],
  }),

  bankTopic({
    id: 'punctuation', name: 'Commas, Semicolons & Colons', subject: 'English', grade: 7, prereqs: ['sva'],
    keywords: ['comma', 'commas', 'semicolon', 'colon', 'punctuation', 'run-on', 'comma splice', 'apostrophe'],
    lesson: [
      step("A comma marks a short pause. Use one before and, but, or so when it joins two complete sentences, after an introductory phrase, and between items in a list.", title('Commas, Semicolons & Colons'), bullets(['I studied, so I passed.', 'After lunch, we left.', 'eggs, milk, and bread'])),
      step("A semicolon joins two complete sentences that are closely related, without a conjunction. Joining them with just a comma is an error called a comma splice.", formula('I was tired; I went to bed early.', 'green'), formula('I was tired, I went to bed early. ✗', 'red')),
      step("A colon introduces a list or explanation, but only after a complete sentence.", formula('Bring three things: a pen, paper, and water.', 'blue')),
    ],
    questions: [
      { l: 1, q: 'Which sentence uses commas correctly?', c: ['I bought apples, bananas and, grapes.', 'I bought apples, bananas, and grapes.', 'I bought, apples bananas and grapes.'], a: 1, hint: 'Commas separate items in a list.', why: 'Commas go between list items: apples, bananas, and grapes.' },
      { l: 1, q: 'Where does the comma go? "After the game we got pizza."', c: ['After, the game we got pizza.', 'After the game, we got pizza.', 'After the game we, got pizza.'], a: 1, hint: 'Find the introductory phrase.', why: 'A comma follows an introductory phrase: "After the game,".' },
      { l: 2, q: 'Which sentence is a comma splice?', c: ['It rained, so we stayed in.', 'It rained, we stayed in.', 'It rained; we stayed in.', 'Because it rained, we stayed in.'], a: 1, hint: 'Look for two complete sentences joined by only a comma.', why: '"It rained, we stayed in" joins two independent clauses with just a comma.' },
      { l: 2, q: 'Which is correct?', c: ['The test was hard; but I passed.', 'The test was hard; I passed anyway.', 'The test was; hard I passed.'], a: 1, hint: 'A semicolon joins two complete sentences without "but."', why: 'Each side of the semicolon is a complete sentence, with no conjunction.' },
      { l: 3, q: 'Which uses a colon correctly?', c: ['My favorite subjects are: math and art.', 'I have two favorite subjects: math and art.', 'I have: two favorite subjects.'], a: 1, hint: 'What comes before a colon must be a complete sentence.', why: '"I have two favorite subjects" is complete, so a colon can introduce the list.' },
      { l: 3, q: 'Choose the correct punctuation: "The museum was closed ___ however, the gift shop was open."', c: ['comma (,)', 'semicolon (;)', 'colon (:)', 'no punctuation'], a: 1, hint: '"However" here starts a new independent clause.', why: 'Use a semicolon before "however" when it joins two independent clauses, then a comma after it.' },
    ],
  }),

  bankTopic({
    id: 'figurative', name: 'Figurative Language', subject: 'English', grade: 8,
    keywords: ['figurative language', 'simile', 'metaphor', 'personification', 'hyperbole', 'alliteration', 'idiom', 'imagery', 'onomatopoeia'],
    lesson: [
      step("Figurative language says something in a non-literal way to create a picture or feeling.", title('Figurative Language'), bullets(['Simile: compares using like or as — "brave as a lion"', 'Metaphor: says one thing IS another — "time is a thief"', 'Personification: gives human traits to things — "the wind whispered"', 'Hyperbole: huge exaggeration — "I have a million chores"'])),
      step("When you see one on a test, ask: what is being compared, and what does the comparison suggest? Time is a thief suggests time steals moments from us without asking.", para('Ask: What two things are compared? What feeling does it create?', 'blue')),
    ],
    questions: [
      { l: 1, q: '"Her smile was as bright as the sun." What is this?', c: ['Simile', 'Metaphor', 'Hyperbole', 'Alliteration'], a: 0, hint: 'Look for "like" or "as."', why: 'It compares using "as," so it is a simile.' },
      { l: 1, q: '"The leaves danced in the wind." What is this?', c: ['Simile', 'Personification', 'Onomatopoeia', 'Idiom'], a: 1, hint: 'Can leaves really dance?', why: 'Dancing is a human action given to leaves, so it is personification.' },
      { l: 2, q: '"This backpack weighs a ton!" What is this?', c: ['Metaphor', 'Hyperbole', 'Simile', 'Personification'], a: 1, hint: 'Is it literally a ton?', why: 'It is an extreme exaggeration for effect: hyperbole.' },
      { l: 2, q: '"The classroom was a zoo." What does this metaphor suggest?', c: ['There were animals in class', 'The class was loud and chaotic', 'The class was learning about animals', 'The class was quiet'], a: 1, hint: 'Think about what a zoo is like.', why: 'Calling the classroom a zoo suggests it was wild, noisy, and out of control.' },
      { l: 3, q: '"Hope is the thing with feathers." Why might the poet compare hope to a bird?', c: ['Hope is easy to catch', 'Hope is light, lifts us up, and keeps singing', 'Birds are dangerous', 'Hope only appears in spring'], a: 1, hint: 'What qualities does a bird have?', why: 'A bird is light, can fly, and sings, suggesting hope lifts the spirit and endures.' },
      { l: 3, q: 'Which line uses alliteration?', c: ['The stars were diamonds.', 'Silent snow slowly settled.', 'He ran like the wind.', 'Buzz went the bee.'], a: 1, hint: 'Listen for repeated starting sounds.', why: '"Silent snow slowly settled" repeats the "s" sound at the start of words.' },
    ],
  }),

  bankTopic({
    id: 'vocab', name: 'Vocabulary in Context', subject: 'English', grade: 10,
    keywords: ['vocabulary', 'vocab', 'context clues', 'word meaning', 'definition', 'synonym', 'antonym'],
    lesson: [
      step("When you meet a hard word, use context clues: the words around it often explain it. Look for definitions, examples, contrasts, and the overall tone.", title('Vocabulary in Context'), bullets(['Definition: "…was frugal, careful never to waste money"', 'Contrast: "Unlike her gregarious sister, Ana was shy"', 'Example: "ephemeral things, like soap bubbles"'])),
      step("Then test your guess: put it into the sentence in place of the word. If the sentence still makes sense, you've got it.", para('Strategy: predict a meaning → plug it in → check the choices.', 'green')),
    ],
    questions: [
      { l: 1, q: '"Unlike her gregarious brother, Lena preferred to spend time alone." Gregarious most nearly means:', c: ['Sociable', 'Angry', 'Tall', 'Quiet'], a: 0, hint: '"Unlike" signals a contrast with preferring to be alone.', why: 'Lena likes being alone, and her brother is the opposite, so gregarious means sociable.' },
      { l: 1, q: '"The frugal shopper compared prices and never wasted a cent." Frugal means:', c: ['Wasteful', 'Careful with money', 'Rich', 'Rude'], a: 1, hint: 'What does someone who never wastes a cent do?', why: 'Never wasting money and comparing prices describe being thrifty, or frugal.' },
      { l: 2, q: '"The fame was ephemeral; within a month, no one remembered the video." Ephemeral means:', c: ['Lasting', 'Short-lived', 'Famous', 'Expensive'], a: 1, hint: 'How long did people remember it?', why: 'Forgotten within a month, so ephemeral means lasting a very short time.' },
      { l: 2, q: '"Her argument was cogent; even her critics agreed it was convincing." Cogent means:', c: ['Confusing', 'Persuasive', 'Lengthy', 'Emotional'], a: 1, hint: 'Even critics found it convincing.', why: 'Cogent means clear, logical, and convincing.' },
      { l: 3, q: '"The scientist was circumspect, refusing to announce results until every test was repeated." Circumspect most nearly means:', c: ['Reckless', 'Cautious', 'Excited', 'Dishonest'], a: 1, hint: 'She waits until every test is repeated.', why: 'Waiting for every test shows great caution: circumspect.' },
      { l: 3, q: '"The senator\'s speech was full of equivocal answers, leaving reporters unsure of her position." Equivocal means:', c: ['Clear', 'Ambiguous', 'Angry', 'Brief'], a: 1, hint: 'The reporters were left unsure.', why: 'Answers that leave people unsure are deliberately vague or ambiguous: equivocal.' },
    ],
  }),

  bankTopic({
    id: 'rhetoric', name: 'Rhetoric & Argument (AP Lang)', subject: 'English', grade: 11, prereqs: ['figurative'],
    keywords: ['rhetoric', 'rhetorical', 'ethos', 'pathos', 'logos', 'argument', 'claim', 'counterargument', 'ap lang', 'persuasive'],
    lesson: [
      step("Rhetoric is the art of persuasion. Aristotle described three main appeals.", title('Rhetoric & Argument'), bullets(['Ethos: credibility — "As a doctor for 20 years…"', 'Pathos: emotion — "Imagine a child alone in the cold…"', 'Logos: logic & evidence — "Studies show a 40% drop…"'])),
      step("A strong argument has a clear claim, evidence that supports it, reasoning that connects the two, and it answers the strongest counterargument instead of ignoring it.", formula('Claim → Evidence → Reasoning → Counterargument', 'blue')),
    ],
    questions: [
      { l: 1, q: '"As a firefighter for 15 years, I can tell you smoke alarms save lives." Which appeal is this?', c: ['Ethos', 'Pathos', 'Logos'], a: 0, hint: 'The speaker is establishing why we should trust them.', why: 'The speaker uses their experience to build credibility: ethos.' },
      { l: 1, q: '"Picture your grandmother, alone and afraid, unable to call for help." Which appeal is this?', c: ['Ethos', 'Pathos', 'Logos'], a: 1, hint: 'What does this make you feel?', why: 'It aims to make the audience feel fear and sympathy: pathos.' },
      { l: 2, q: '"Cities that added bike lanes saw traffic deaths fall 30% in five years." Which appeal is this?', c: ['Ethos', 'Pathos', 'Logos'], a: 2, hint: 'Look for data.', why: 'It relies on statistical evidence: logos.' },
      { l: 2, q: 'Which sentence best acknowledges a counterargument?', c: ['Everyone agrees school should start later.', 'Some argue later start times hurt sports schedules; however, schools that shifted kept full seasons.', 'Later start times are obviously better.', 'Sleep is important.'], a: 1, hint: 'Look for the sentence that presents and then answers the other side.', why: 'It states the opposing view and then responds with evidence, which strengthens the argument.' },
      { l: 3, q: '"Either we ban all phones in school, or students will never learn anything." What flaw is this?', c: ['Ad hominem', 'False dilemma', 'Appeal to authority', 'Red herring'], a: 1, hint: 'Are there really only two options?', why: 'It presents only two extreme choices when many middle options exist: a false dilemma.' },
      { l: 3, q: '"My opponent wants to raise taxes, but he can\'t even manage his own lawn." What flaw is this?', c: ['Ad hominem', 'Slippery slope', 'Straw man', 'Circular reasoning'], a: 0, hint: 'Is the attack on the argument or the person?', why: 'It attacks the person rather than the argument: ad hominem.' },
    ],
  }),
];
