// tutor.js
// The tutor's conversation engine. It decides what to say, what to draw,
// which problem to give next, and how hard it should be. It works from what the
// learner says or types, and from what it notices on their shared screen.
//
// Conversation behavior:
//  - If the learner cuts in, everything stops and the place is remembered.
//  - "Wait" / "hold on" gets a short, natural acknowledgment, then it listens.
//  - Side questions ("slow down", "repeat that", "why?", "how am I doing?") are
//    answered, then the tutor picks up where it left off.
//  - A new request replaces the old one; outdated explanations are never resumed.

import { TOPICS, topicById, detectTopic, problemFromText, SUBJECTS, gradeLabel } from './curriculum.js';
import { reviewEssay, looksLikeEssay } from './subjects/essays.js';
import { STATUS_LABEL, MASTERY } from './progress.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const lowerFirst = (s) => (/^(I\b|I'|[A-Z]{2})/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
/** Put a short lead-in in front of a sentence, keeping the original for resuming later. */
const withLead = (step, lead) => ({ ...step, plain: step.plain ?? step.say, say: lead ? (/[.!?]\s*$/.test(lead) ? `${lead} ${step.plain ?? step.say}` : `${lead} ${lowerFirst(step.plain ?? step.say)}`) : (step.plain ?? step.say) });

const PRAISE = ['Nice!', "Yes, that's it.", 'Exactly right.', 'Perfect.', 'You got it.', 'Nailed it.', "That's right, nice work."];
const ENCOURAGE = ['Hmm, not quite.', 'Close, but not quite.', "Not yet, but that's okay.", "Not quite. Let's look again."];
const INTERRUPT_ACK = ['Sorry, go ahead.', 'Oh, sorry. What were you saying?', 'Yeah?', "Mm-hm, I'm listening.", 'Go for it.'];
const RESUME_LEAD = ['So, as I was saying,', 'Okay, where was I… right.', 'Anyway,', 'Picking up where we left off,'];
const LESSON_LEAD = ['Sure!', 'Okay, so', "Alright, let's do it.", 'Great choice.', ''];

const RX = {
  yes: /^(yes|yeah|yep|yup|sure|ok(ay)?|please|go ahead|do it|let'?s do it|let'?s go|sounds good|alright|definitely|of course|why not)\b/i,
  no: /^(no|nope|nah|not now|no thanks|maybe later|not really)\b/i,
  hold: /^(wait|hold on|hang on|sorry|excuse me|um+|uh+|hey|actually|one sec(ond)?|no wait|wait a (sec|second|minute))[\s,.!?…]*$/i,
  stop: /^(stop|be quiet|quiet|shh+|pause|stop talking|that'?s enough|okay stop)[\s,.!?]*$/i,
  resume: /\b(keep going|go on|continue|carry on|where were we|you were saying|as you were saying|finish (what you were saying|that))\b/i,
  hint: /\b(hint|clue|help me|i'?m stuck|stuck)\b/i,
  solution: /\b(show (me )?(the )?(answer|solution|steps)|solve it|i give up|give up|walk me through|how do (i|you) solve|what'?s the answer)\b/i,
  teach: /\b(teach|explain|learn|lesson|what is|what are|what's|how does|how do|show me|go over|review|help (me )?(with|understand)|tell me about|refresher)\b/i,
  practice: /\b(problem|question|practice|quiz|another|next one|try one|give me one|test me|one more|exercise)\b/i,
  progress: /\b(how am i doing|my progress|progress report|my score|am i (on track|behind|ahead)|report card|how (well|good) am i)\b/i,
  slower: /\b(slow(er)?( down)?|too fast)\b/i,
  faster: /\b(faster|speed (it )?up|quicker|too slow)\b/i,
  repeat: /\b(repeat( that)?|say (that|it) again|come again|pardon|what did you (just )?say|one more time)\b/i,
  why: /^(but |wait,? |so )?(why|how come)\b|\bwhy (is|does|do|did|would|can'?t)\b|\bi don'?t see why\b/i,
  screen: /\b(my screen|look at (this|my)|can you see|what do you see|read (this|my screen)|on my screen)\b/i,
  confused: /\b(don'?t (get|understand)|confus|i'?m lost|makes no sense|huh)\b/i,
  next: /\b(next topic|something else|move on|new topic|what should i (do|learn|study|work on)( next)?)\b/i,
  list: /\b(what (can|do) you (teach|know|help|cover)|what subjects|which subjects|list (the )?(topics|subjects|skills)|what topics)\b/i,
  essay: /\b(review|check|read|look at|grade|feedback|edit)\b.*\b(essay|draft|personal statement|writing)\b/i,
  greet: /^(hi|hello|hey there|hey|good (morning|afternoon|evening)|what'?s up|yo)\b/i,
  thanks: /\b(thank(s| you)|appreciate it|that helped)\b/i,
  clear: /\b(clear|erase|clean|wipe) (the )?board\b/i,
};

// Subjects without a full lesson yet: honest, useful study coaching instead.
const GENERAL = [
  [/\b(history|historical|civil war|revolution|civilization|government|civics|apush|world war)\b/i, 'history', ['Build a timeline: key events in order, one line each on why it mattered.', 'For every event, ask what caused it and what it changed.', 'Quiz yourself on cause and effect, not just dates.']],
  [/\b(spanish|french|german|chinese|mandarin|japanese|latin|arabic|korean|italian|conjugat\w*)\b/i, 'languages', ['Study vocabulary in short daily sessions with spaced repetition.', 'Say every new word out loud in a full sentence.', 'Learn verb patterns as groups, not one verb at a time.']],
  [/\b(economics|econ|supply and demand|inflation|gdp|macroeconomics|microeconomics)\b/i, 'economics', ['Draw the graph every time: most econ ideas are shifts of a curve.', 'Explain each concept with a real example from your life.', 'Practice predicting: if this changes, what happens to price and quantity?']],
  [/\b(literature|novel|poem|poetry|shakespeare|book report|literary analysis|theme of)\b/i, 'literature', ['Track one idea (a symbol, a character change) as you read.', 'For every claim, find a short quote that proves it.', 'Ask what the author wants you to feel, and how the language does that.']],
  [/\b(psychology|sociology|philosophy|art history|music theory|geography)\b/i, 'that subject', ['Turn headings into questions and answer them from memory.', 'Teach it out loud as if to a friend; gaps show up fast.', 'Mix old and new material when you review.']],
];

export class Tutor {
  constructor({ board, progress, say, onUpdate, screenText }) {
    this.board = board;
    this.progress = progress;
    this.sayOut = say;
    this.onUpdate = onUpdate || (() => {});
    this.screenText = screenText || (() => '');
    this.topic = null;
    this.problem = null;
    this.mode = 'idle';         // idle | lesson | practice
    this.hintIndex = 0;
    this.tries = 0;
    this.attempted = false;
    this.startedAt = 0;
    this.pendingOffer = null;  // { action }
    this.lastSaid = '';
    this.speakingText = '';
    this.presenting = null;    // { steps, index, after } while a lesson is running
    this.resumePoint = null;   // what to pick back up after an interruption
    this.lastStep = null;
    this.screenNotices = new Map();
    this.epoch = 0;
    this.actionEpoch = 0;
  }

  /* ---------- interruption ---------- */
  /** The learner cut in. Stop speaking and drawing, and remember where we were. */
  interrupt(spokenIndex = 0) {
    this.epoch++;
    this.board.halt();
    if (this.presenting) {
      const { steps, index, after } = this.presenting;
      this.resumePoint = { steps: steps.slice(index), after };
      this.presenting = null;
    } else if (this.speakingText && spokenIndex < this.speakingText.length - 4) {
      const t = this.speakingText;
      const start = Math.max(t.lastIndexOf('. ', spokenIndex), t.lastIndexOf('? ', spokenIndex), t.lastIndexOf('! ', spokenIndex));
      const rest = t.slice(start >= 0 ? start + 2 : 0).trim();
      this.resumePoint = rest ? { text: rest } : null;
    }
    this.speakingText = '';
  }
  get stale() { return this.actionEpoch !== this.epoch; }
  begin() { this.actionEpoch = this.epoch; }

  async resume() {
    const r = this.resumePoint;
    this.resumePoint = null;
    if (!r) return this.say("I think I'd finished, actually. What's next?");
    if (r.steps) {
      const [first, ...rest] = r.steps;
      return this.present([withLead(first, pick(RESUME_LEAD)), ...rest], { clear: false, after: r.after });
    }
    return this.say(`${pick(RESUME_LEAD)} ${lowerFirst(r.text)}`);
  }

  /** After a side question, either continue automatically or offer to. */
  afterAside(auto) {
    if (!this.resumePoint || this.stale) return;
    if (auto) return this.resume();
    return this.offer(pick(['Anyway, want me to pick up where I left off?', 'Should I keep going with what I was saying?']), () => this.resume());
  }

  /* ---------- output ---------- */
  async say(text) {
    if (this.stale || !text) return;
    this.lastSaid = text;
    this.speakingText = text;
    await this.sayOut(text);
    if (this.speakingText === text) this.speakingText = '';
  }

  /** Speak and draw at the same time, step by step. Remembers progress so it can resume. */
  async present(steps, { clear = true, after } = {}) {
    if (this.stale) return;
    if (clear) this.board.clear();
    this.presenting = { steps, index: 0, after };
    for (let i = 0; i < steps.length; i++) {
      if (this.stale) return;
      this.presenting.index = i;
      this.lastStep = steps[i];
      await Promise.all([this.say(steps[i].say), this.board.run(steps[i].draw || [])]);
    }
    if (this.stale) return;
    this.presenting = null;
    if (after) return after();
  }

  offer(text, action) { if (this.stale) return; this.pendingOffer = { action }; return this.say(text); }

  /* ---------- entry points ---------- */
  async greet() {
    this.begin();
    const p = this.progress.profile;
    const rec = this.progress.recommend();
    const ov = this.progress.overview();
    const name = p?.name ? `, ${p.name}` : '';
    let msg = ov.total === 0
      ? `Hey${name}! I'm your tutor. Share your screen if you want me to follow along, and just talk to me like you would to a person. You can cut me off any time. `
      : `Welcome back${name}! You're ${STATUS_LABEL[ov.status].toLowerCase()} overall. `;
    msg += `I'd suggest ${rec.name}. Want to start with a quick lesson?`;
    this.board.clear();
    this.board.run([{ t: 'title', text: 'Ready when you are' }, { t: 'formula', text: `Suggested: ${rec.name}`, color: 'blue', size: 36 },
      { t: 'para', text: 'Try saying:', size: 26 },
      { t: 'bullets', items: ['"Teach me photosynthesis"  ·  "Explain derivatives"', '"Give me an SAT problem"  ·  "Quiz me on commas"', '"I need a hint"  ·  "Why?"  ·  "Slow down"', '"Review my essay"  ·  "How am I doing?"'], size: 25 }]);
    await this.offer(msg, () => this.teach(rec));
  }

  /** Main handler for anything the learner says or types. */
  async hear(raw, { interrupted = false } = {}) {
    this.begin();
    const text = raw.trim();
    if (!text) return;

    // A pasted essay draft.
    if (looksLikeEssay(text)) { this.resumePoint = null; return this.reviewEssayText(text); }

    if (RX.stop.test(text)) { this.pendingOffer = null; return 'stop'; }
    if (interrupted && RX.hold.test(text)) return this.say(pick(INTERRUPT_ACK));
    if (RX.resume.test(text) && this.resumePoint) return this.resume();

    if (this.pendingOffer) {
      const { action } = this.pendingOffer;
      if (RX.yes.test(text) && text.split(' ').length <= 5) { this.pendingOffer = null; this.resumePoint = null; return action(); }
      if (RX.no.test(text)) { this.pendingOffer = null; this.resumePoint = null; return this.say(pick(['No problem.', 'Okay.', 'Sure thing.', 'All good.']) + ' ' + pick(['What would you like to do instead?', 'What do you want to work on?'])); }
    }
    this.pendingOffer = null;

    // Side questions: answer, then continue what we were doing.
    if (RX.slower.test(text)) { this.onUpdate({ rate: -0.15 }); await this.say(pick(["Sure, I'll slow down.", 'Okay, slower.'])); return this.afterAside(true); }
    if (RX.faster.test(text)) { this.onUpdate({ rate: +0.15 }); await this.say(pick(["Okay, I'll pick up the pace.", 'Sure, faster.'])); return this.afterAside(true); }
    if (RX.repeat.test(text)) { if (this.resumePoint) return this.resume(); return this.say(this.lastSaid || "I haven't said anything yet!"); }
    if (RX.progress.test(text)) { await this.report(!!this.resumePoint); return; }
    if (RX.clear.test(text)) { this.board.clear(); return this.say('Board cleared.'); }
    if (RX.list.test(text)) { await this.listSubjects(); return this.afterAside(false); }
    if (RX.essay.test(text)) {
      const screen = this.screenText();
      if (looksLikeEssay(screen)) return this.reviewEssayText(screen);
      this.topic = topicById('essays');
      return this.say("I'd love to. Paste your draft into the message box, or open it on your shared screen, and I'll go through it with you.");
    }
    if (RX.screen.test(text)) { this.onUpdate({ readScreen: true }); return this.say(pick(['Let me take a look.', 'Sure, one sec, let me look at your screen.'])); }

    // Answers to the current problem come first, so "the answer is 4" isn't read as a request.
    const switching = (detectTopic(text, 2) && detectTopic(text, 2).id !== this.problem?.topic) || GENERAL.some(([re]) => re.test(text));
    if (this.mode === 'practice' && this.problem && !switching) {
      if (RX.solution.test(text)) { this.resumePoint = null; return this.showSolution(); }
      if (RX.hint.test(text) || RX.confused.test(text) || RX.why.test(text)) return this.hint();
      const topic = topicById(this.problem.topic);
      const result = topic.check(this.problem, text);
      if (result.understood && !RX.practice.test(text) && !(RX.teach.test(text) && detectTopic(text, 2))) { this.resumePoint = null; return this.answer(result); }
    }

    // "Why?" during an explanation: explain the current step again, slower, then continue.
    if (RX.why.test(text) && (this.resumePoint || this.lastStep) && !detectTopic(text, 2)) {
      const stepNow = this.resumePoint?.steps?.[0] || this.lastStep;
      this.onUpdate({ rate: -0.08 });
      await this.say(`${pick(['Good question.', 'Great question.', 'Yeah, fair question.'])} ${pick(["Here's the idea again, a little slower.", 'Let me put it another way.'])} ${stepNow.plain ?? stepNow.say}`);
      if (this.resumePoint?.steps) this.resumePoint.steps = this.resumePoint.steps.slice(1);
      if (this.resumePoint?.steps && !this.resumePoint.steps.length) { const after = this.resumePoint.after; this.resumePoint = null; return after?.(); }
      return this.afterAside(true);
    }

    // From here on it's a new request, so the interrupted explanation is outdated.
    const topic = detectTopic(text);
    this.resumePoint = null;
    if (RX.next.test(text)) return this.suggestNext();
    if (!detectTopic(text, 2)) for (const [re, name, tips] of GENERAL) if (re.test(text)) return this.coach(name, tips);
    if (topic && (RX.teach.test(text) || !RX.practice.test(text))) return this.teach(topic);
    if (RX.practice.test(text)) return this.practice(topic || this.topic);
    if (RX.confused.test(text)) return this.reteach();
    if (RX.hint.test(text)) return this.topic ? this.practice(this.topic) : this.suggestNext();


    if (RX.greet.test(text)) return this.say(pick(['Hey!', 'Hi there!', 'Hello!']) + ' ' + pick(['What are we working on today?', "What's on your plate today?"]));
    if (RX.thanks.test(text)) return this.say(pick(["You're welcome!", 'Anytime.', 'Happy to help.', 'Of course!']) + (this.topic ? ' ' + pick(['Want to keep going?', 'Ready for another?']) : ''));

    return this.say(pick(["Hmm, I didn't quite catch that.", "Sorry, I'm not sure what you mean."]) + ` You could ask me to explain something, like ${pick(TOPICS).name.toLowerCase()}, say "quiz me", ask for a hint, or ask what subjects I can help with.`);
  }

  /* ---------- teaching ---------- */
  async teach(topic) {
    this.topic = topic;
    this.mode = 'lesson';
    this.problem = null;
    this.onUpdate({ topic: topic.id });
    const steps = topic.lesson();
    const first = withLead(steps[0], pick(LESSON_LEAD));
    await this.present([first, ...steps.slice(1)], {
      after: () => this.offer(pick([`That's the big idea of ${topic.name.toLowerCase()}. Want to try one?`, 'Make sense so far? Want to try a problem?', 'Ready to try one yourself?']), () => this.practice(topic)),
    });
  }

  async reteach() {
    if (!this.topic) return this.say("No worries. Tell me what you're working on, or share your screen and I'll take a look.");
    this.onUpdate({ rate: -0.1 });
    await this.say(pick(["That's okay, this one's tricky. Let's slow down and go through it again.", "No problem at all. Let's take it step by step."]));
    await this.present(this.topic.lesson(), { after: () => this.offer('Does that make more sense? Want to try an easier one?', () => this.practice(this.topic, 1)) });
  }

  async listSubjects() {
    const bySubject = SUBJECTS.map((s) => [s, TOPICS.filter((t) => t.subject === s)]).filter(([, l]) => l.length);
    this.board.clear();
    await Promise.all([
      this.board.run([{ t: 'title', text: 'What we can work on' }, { t: 'bullets', size: 22, items: bySubject.map(([s, l]) => `${s}: ${l.map((t) => t.name).join(', ')}`) }]),
      this.say(`Quite a bit! ${bySubject.map(([s, l]) => {
        const lo = Math.min(...l.map((t) => t.grade)), hi = Math.max(...l.map((t) => t.grade));
        return lo === hi ? `${s} at the ${gradeLabel(hi).toLowerCase()} level` : `${s}, from ${gradeLabel(lo).toLowerCase()} up to ${gradeLabel(hi).toLowerCase()}`;
      }).join('; ')}. Everything's on the board. What sounds good?`),
    ]);
  }

  async coach(name, tips) {
    this.board.clear();
    const related = detectTopic(name);
    await Promise.all([
      this.board.run([{ t: 'title', text: `Study plan: ${name}` }, { t: 'bullets', items: tips }]),
      this.say(`I don't have full lessons for ${name} yet, but here's how I'd tackle it. ${tips.join(' ')}`),
    ]);
    if (related) return this.offer(`We could also work on ${related.name.toLowerCase()}, which I can teach in depth. Want to?`, () => this.teach(related));
  }

  /* ---------- practice ---------- */
  async practice(topic, forceLevel) {
    topic = topic || this.progress.recommend();
    this.topic = topic;
    const level = forceLevel || this.progress.levelFor(topic.id);
    const p = (this.problem = topic.generate(level));
    this.mode = 'practice';
    this.hintIndex = 0;
    this.tries = 0;
    this.attempted = false;
    this.startedAt = Date.now();
    this.onUpdate({ topic: topic.id, problem: p });
    this.board.clear();
    const draw = [{ t: 'title', text: `${topic.name} · Level ${p.level}` }];
    if (p.code) draw.push({ t: 'code', x: 60, y: 130, lines: p.code });
    else if (p.choices) draw.push({ t: 'qa', question: p.question, choices: p.choices });
    else if (p.board) draw.push({ t: 'formula', text: p.board, size: p.board.length > 42 ? 32 : 46 });
    else draw.push({ t: 'para', text: p.prompt });
    await Promise.all([this.board.run(draw), this.say(p.prompt)]);
  }

  async answer(result) {
    const p = this.problem, topic = topicById(p.topic);
    const seconds = (Date.now() - this.startedAt) / 1000;
    this.tries++;
    if (!this.attempted) {
      this.attempted = true;
      if (!p.fromScreen) {
        this.progress.record({ topic: p.topic, correct: result.correct, seconds, hints: this.hintIndex, level: p.level });
        this.onUpdate({ recorded: true });
      }
    }
    const skill = this.progress.skill(p.topic);

    if (result.correct) {
      this.mode = 'idle';
      this.board.run([{ t: 'write', text: '✓', x: 920, y: 74, size: 64, color: 'green' }]);
      let msg = result.note ? `${pick(PRAISE)} ${result.note}` : pick(PRAISE);
      if (p.why && p.choices) msg += ` ${p.why}`;
      const pace = this.progress.pace(p.topic);
      if (seconds < topic.benchmarkSeconds * 0.6 && this.hintIndex === 0 && this.tries === 1) msg += pick([' And that was quick.', ' Fast, too.']);
      if (skill.mastery >= MASTERY && skill.streak >= 3) {
        const next = this.progress.recommend(p.topic);
        return this.offer(`${msg} You've mastered ${topic.name.toLowerCase()}, and you're ${pace.status === 'ahead' ? 'ahead of' : 'right on'} the typical pace. Ready to move on to ${next.name.toLowerCase()}?`, () => this.teach(next));
      }
      if (skill.streak === 2 && this.progress.levelFor(p.topic) > p.level) msg += " Let's make the next one a bit harder.";
      return this.offer(`${msg} ${pick(['Want another one?', 'Another?', 'Ready for the next one?'])}`, () => this.practice(topic));
    }

    if (result.partial) return this.say(p.answers ? `That's part of it. I need ${p.answers.length} answers here, in order.` : "You've got one of them. There's a second one too. What is it?");

    if ((skill.wrongStreak >= 2 && this.hintIndex === 0) || this.tries >= 3) {
      return this.offer(`${pick(ENCOURAGE)} ${pick(['This one is being stubborn.', "Let's not get stuck."])} Want me to walk through it on the board?`, () => this.showSolution());
    }
    return this.say(`${pick(ENCOURAGE)} ${this.nextHintText()}`);
  }

  nextHintText() {
    const hints = topicById(this.problem.topic).hints(this.problem);
    const h = hints[Math.min(this.hintIndex, hints.length - 1)];
    this.hintIndex = Math.min(this.hintIndex + 1, hints.length);
    this.onUpdate({ hints: this.hintIndex });
    return h + (this.hintIndex >= hints.length ? ' If you want, just say "show me the solution."' : '');
  }

  async hint() {
    if (!this.problem) return this.say('Ask me for a problem first, and I can give you hints on it.');
    const text = this.nextHintText();
    this.board.run([{ t: 'para', text: `Hint ${this.hintIndex}: ${text.replace(/ If you want.*$/, '')}`, size: 24, color: 'purple' }]);
    return this.say(`${pick(['Okay, here\'s a nudge.', 'Sure.', 'Here\'s a hint.', ''])} ${text}`.trim());
  }

  async showSolution() {
    const p = this.problem;
    if (!p) return this.say("There's no problem on the board right now.");
    if (!this.attempted && !p.fromScreen) {
      this.attempted = true;
      this.progress.record({ topic: p.topic, correct: false, seconds: (Date.now() - this.startedAt) / 1000, hints: 3, level: p.level });
      this.onUpdate({ recorded: true });
    }
    this.mode = 'idle';
    const topic = topicById(p.topic);
    this.board.clear();
    await this.board.run([{ t: 'title', text: 'Worked solution' }]);
    await this.present(topic.solve(p), {
      clear: false,
      after: () => this.offer(p.fromScreen ? 'Want to try a similar one yourself?' : "Now that you've seen it, want to try one like it?", () => this.practice(topic, Math.max(1, p.level - (p.fromScreen ? 0 : 1)))),
    });
  }

  /* ---------- essays ---------- */
  async reviewEssayText(text) {
    const r = reviewEssay(text);
    this.topic = topicById('essays');
    this.mode = 'idle';
    this.problem = null;
    this.onUpdate({ topic: 'essays' });
    const fixes = r.items.filter((i) => !i.ok), good = r.items.filter((i) => i.ok);
    this.board.clear();
    const draw = [{ t: 'title', text: `Essay review · ${r.wc} words · ${r.score}/100` },
      { t: 'bullets', size: 21, items: r.items.map((i) => `${i.ok ? '✓' : '✗'} ${i.label}: ${i.detail}`) }];
    let msg = pick(["Okay, I read through it.", 'Alright, I went through your draft.']) + ' ';
    if (!fixes.length) msg += "Honestly, it's in great shape. It checks every box I look for. Read it out loud once more to catch anything that sounds stiff.";
    else {
      if (good.length) msg += `First, the good stuff: ${good.slice(0, 2).map((g) => g.label.toLowerCase()).join(' and ')} ${good.length > 1 ? 'look' : 'looks'} solid. `;
      msg += `The biggest thing I'd work on is ${lowerFirst(fixes[0].label)}. ${fixes[0].detail}`;
      if (fixes[1]) msg += ` After that, ${lowerFirst(fixes[1].label)}: ${lowerFirst(fixes[1].detail)}`;
      msg += ' The full checklist is on the board.';
    }
    await Promise.all([this.board.run(draw), this.say(msg)]);
    return this.offer('Want to practice a quick essay-craft question while you revise?', () => this.practice(topicById('essays')));
  }

  /* ---------- progress ---------- */
  async report(thenResume = false) {
    const ov = this.progress.overview();
    if (ov.total === 0) { await this.say("We haven't done any problems yet, so I don't have much to go on. Let's try a few and I'll keep track."); return this.afterAside(false); }
    let msg = `You've done ${ov.total} problem${ov.total === 1 ? '' : 's'}`;
    if (ov.accuracy !== null) msg += ` with ${Math.round(ov.accuracy * 100)} percent correct`;
    msg += `. For ${gradeLabel(ov.grade).toLowerCase()}${ov.focus ? ` in ${ov.focus.toLowerCase()}` : ''}, you've mastered ${ov.mastered.length} of ${ov.gradeTopics.length} skills. `;
    msg += { ahead: "Compared to a typical student, you're ahead of pace. ", 'on-track': "Compared to a typical student, you're right on track. ", behind: "Compared to a typical student, you're a little behind right now, which just means some extra practice will pay off. ", new: '' }[ov.status];
    if (ov.speed !== null) msg += ov.speed < 0.8 ? "You're also working faster than the benchmark time. " : ov.speed > 1.3 ? 'Take your time. Speed comes with practice. ' : '';
    this.onUpdate({ showProgress: true });
    if (thenResume) { await this.say(msg); return this.afterAside(false); }
    const rec = this.progress.recommend();
    return this.offer(`${msg}I'd focus on ${rec.name.toLowerCase()} next. Want to start that now?`, () => this.teach(rec));
  }

  async suggestNext() {
    const rec = this.progress.recommend(this.topic?.id);
    const m = Math.round(this.progress.skill(rec.id).mastery * 100);
    return this.offer(`Based on your progress, ${rec.name.toLowerCase()} is the best next step. Your mastery there is ${m} percent. Want a quick lesson?`, () => this.teach(rec));
  }

  /* ---------- screen awareness ---------- */
  noticeScreen(text, forced) {
    this.begin();
    if (!text) return;
    const now = Date.now();
    if (looksLikeEssay(text) && detectTopic(text)?.id === 'essays') {
      if (forced || now - (this.screenNotices.get('essay') || 0) > 600_000) {
        this.screenNotices.set('essay', now);
        return this.offer("Looks like you're working on an essay. Want me to read it and give you feedback?", () => this.reviewEssayText(text));
      }
    }
    const problem = problemFromText(text);
    if (problem) {
      const key = `p:${problem.board}`;
      if (!forced && now - (this.screenNotices.get(key) || 0) < 180_000) return;
      this.screenNotices.set(key, now);
      return this.offer(`I can see ${problem.board.replace(/-/g, ' minus ').replace(/\//g, ' over ')} on your screen. Want me to walk through it on the whiteboard?`, () => { this.problem = problem; this.startedAt = Date.now(); this.attempted = true; return this.showSolution(); });
    }
    const topic = detectTopic(text, 2);
    if (topic) {
      const key = `t:${topic.id}`;
      if (!forced && (now - (this.screenNotices.get(key) || 0) < 300_000 || this.topic?.id === topic.id)) return;
      this.screenNotices.set(key, now);
      return this.offer(`It looks like you're working on ${topic.name.toLowerCase()}. Want a quick refresher on the board?`, () => this.teach(topic));
    }
    if (forced) return this.say("I can see your screen, but I don't recognize a topic I can help with yet. Tell me what you're working on.");
  }

  noticeIdle() {
    this.begin();
    if (this.mode === 'practice' && this.problem) return this.offer(pick(["You've been on this one for a bit. Want a hint?", 'Need a nudge on this one?']), () => this.hint());
    return this.say(pick(["Still there? If you're stuck on something, just tell me.", "Everything okay? I'm here if you want help."]));
  }
}
