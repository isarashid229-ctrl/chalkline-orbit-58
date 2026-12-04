// tutor.js
// The tutor's conversation engine. It decides what to say, what to draw,
// which problem to give next, and how hard it should be.
// It works from what the learner says or types, and from what it notices on
// their shared screen.

import { TOPICS, topicById, detectTopic, problemFromText } from './curriculum.js';
import { STATUS_LABEL, MASTERY } from './progress.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const PRAISE = ['Nice work!', "That's it!", 'Exactly right.', 'Yes, you got it.', 'Perfect.', 'Great job, that is correct.'];
const ENCOURAGE = ['Not quite yet.', "Not quite. Let's look at it again.", 'Good try. Something is a little off.', "Hmm, that's not it yet."];

const RX = {
  yes: /^(yes|yeah|yep|yup|sure|ok(ay)?|please|go ahead|do it|let'?s do it|sounds good|alright)\b/i,
  no: /^(no|nope|nah|not now|no thanks|maybe later)\b/i,
  hint: /\b(hint|clue|help me|i'?m stuck|stuck|help)\b/i,
  solution: /\b(show (me )?(the )?(answer|solution|steps)|solve it|i give up|give up|walk me through|how do (i|you) solve)\b/i,
  teach: /\b(teach|explain|learn|lesson|what is|what are|what's|how does|how do|show me|go over|review)\b/i,
  practice: /\b(problem|question|practice|quiz|another|next one|try one|give me one|test me|one more)\b/i,
  progress: /\b(how am i doing|progress|my score|on track|behind|ahead|report|how (well|good) am i)\b/i,
  slower: /\b(slow(er)?( down)?|too fast)\b/i,
  faster: /\b(faster|speed up|quicker)\b/i,
  repeat: /\b(repeat( that)?|say (that|it) again|come again|pardon|what did you say)\b/i,
  screen: /\b(my screen|look at (this|my)|can you see|what do you see|read (this|my screen)|on my screen)\b/i,
  stop: /^(stop|be quiet|quiet|pause|hold on|wait)\b/i,
  confused: /\b(don'?t (get|understand)|confus|i'?m lost|makes no sense|what\?$|huh)\b/i,
  next: /\b(next topic|something else|move on|new topic|what should i (do|learn|work on)( next)?)\b/i,
  greet: /^(hi|hello|hey|good (morning|afternoon|evening))\b/i,
  thanks: /\b(thank(s| you)|appreciate)\b/i,
  clear: /\b(clear (the )?board|erase (the )?board|clean (the )?board)\b/i,
};

export class Tutor {
  constructor({ board, progress, say, onUpdate }) {
    this.board = board;
    this.progress = progress;
    this.sayOut = say;
    this.onUpdate = onUpdate || (() => {});
    this.topic = null;
    this.problem = null;
    this.mode = 'idle';        // idle | lesson | practice
    this.hintIndex = 0;
    this.attempted = false;
    this.startedAt = 0;
    this.pendingOffer = null; // { text, action }
    this.lastSaid = '';
    this.screenNotices = new Map();
    this.epoch = 0;          // bumps when the learner interrupts
    this.actionEpoch = 0;
  }

  /** Stop whatever the tutor is in the middle of (the learner started talking). */
  interrupt() { this.epoch++; this.board.halt(); }
  get stale() { return this.actionEpoch !== this.epoch; }
  begin() { this.actionEpoch = this.epoch; }

  /* ---------- output ---------- */
  async say(text) { if (this.stale) return; this.lastSaid = text; await this.sayOut(text); }

  /** Speak and draw at the same time, step by step. */
  async present(steps, { clear = true } = {}) {
    if (clear) this.board.clear();
    for (const step of steps) {
      if (this.stale) return;
      await Promise.all([this.say(step.say), this.board.run(step.draw || [])]);
    }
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
      ? `Hi${name}! I'm your tutor. Share your screen if you'd like me to follow along with your work, and just talk to me like you would a person. `
      : `Welcome back${name}! You're ${STATUS_LABEL[ov.status].toLowerCase()} overall. `;
    msg += `I'd suggest we work on ${rec.name}. Want to start with a quick lesson?`;
    this.board.clear();
    this.board.run([{ t: 'title', text: 'Ready when you are' }, { t: 'write', text: `Suggested: ${rec.name}`, x: 60, y: 160, size: 36, color: 'blue' },
      { t: 'write', text: 'Try saying: "teach me slope", "give me a problem",', x: 60, y: 240, size: 28 }, { t: 'write', text: '"I need a hint", or "how am I doing?"', x: 60, y: 285, size: 28 }]);
    await this.offer(msg, () => this.teach(rec));
  }

  /** Main handler for anything the learner says or types. */
  async hear(raw) {
    this.begin();
    const text = raw.trim();
    if (!text) return;

    if (RX.stop.test(text)) { this.pendingOffer = null; return 'stop'; }

    if (this.pendingOffer) {
      const { action } = this.pendingOffer;
      if (RX.yes.test(text)) { this.pendingOffer = null; return action(); }
      if (RX.no.test(text)) { this.pendingOffer = null; return this.say(pick(['No problem.', 'Okay.', 'Sure thing.']) + ' What would you like to do instead?'); }
    }
    this.pendingOffer = null;

    if (RX.clear.test(text)) { this.board.clear(); return this.say('Board cleared.'); }
    if (RX.repeat.test(text)) return this.say(this.lastSaid || "I haven't said anything yet!");
    if (RX.slower.test(text)) { this.onUpdate({ rate: -0.15 }); return this.say("Sure, I'll slow down."); }
    if (RX.faster.test(text)) { this.onUpdate({ rate: +0.15 }); return this.say("Okay, I'll speed up a bit."); }
    if (RX.progress.test(text)) return this.report();
    if (RX.screen.test(text)) { this.onUpdate({ readScreen: true }); return this.say('Let me take a look at your screen.'); }

    // Answers to the current problem come first, so "the answer is 4" isn't read as a request.
    if (this.mode === 'practice' && this.problem) {
      if (RX.solution.test(text)) return this.showSolution();
      if (RX.hint.test(text) || RX.confused.test(text)) return this.hint();
      const topic = topicById(this.problem.topic);
      const result = topic.check(this.problem, text);
      if (result.understood && !RX.practice.test(text) && !RX.teach.test(text)) return this.answer(result);
    }

    const topic = detectTopic(text);
    if (RX.next.test(text)) return this.suggestNext();
    if (topic && (RX.teach.test(text) || !RX.practice.test(text))) return this.teach(topic);
    if (RX.practice.test(text)) return this.practice(topic || this.topic);
    if (RX.confused.test(text)) return this.reteach();
    if (RX.hint.test(text)) return this.topic ? this.practice(this.topic) : this.suggestNext();
    if (RX.greet.test(text)) return this.say(pick(['Hey!', 'Hi there!', 'Hello!']) + ' What are you working on today?');
    if (RX.thanks.test(text)) return this.say(pick(["You're welcome!", 'Anytime.', 'Happy to help.']) + (this.topic ? ' Want to keep going?' : ''));

    return this.say(`I didn't quite catch that. You can ask me to explain a topic like ${pick(TOPICS).name.toLowerCase()}, say "give me a problem", ask for a hint, or ask how you're doing.`);
  }

  /* ---------- teaching ---------- */
  async teach(topic) {
    this.topic = topic;
    this.mode = 'lesson';
    this.problem = null;
    this.onUpdate({ topic: topic.id });
    await this.present(topic.lesson());
    await this.offer(`That's the big idea of ${topic.name.toLowerCase()}. Want to try a problem?`, () => this.practice(topic));
  }

  async reteach() {
    if (!this.topic) return this.say("No worries. Tell me what you're working on, or share your screen and I'll take a look.");
    const steps = this.topic.lesson();
    await this.say("That's okay, let's slow down and go through it one more time, step by step.");
    this.onUpdate({ rate: -0.1 });
    await this.present(steps);
    return this.offer('Does that make more sense? Want to try an easier one?', () => this.practice(this.topic, 1));
  }

  /* ---------- practice ---------- */
  async practice(topic, forceLevel) {
    topic = topic || this.progress.recommend();
    this.topic = topic;
    const level = forceLevel || this.progress.levelFor(topic.id);
    this.problem = topic.generate(level);
    this.mode = 'practice';
    this.hintIndex = 0;
    this.attempted = false;
    this.startedAt = Date.now();
    this.onUpdate({ topic: topic.id, problem: this.problem });
    this.board.clear();
    const draw = [{ t: 'title', text: `${topic.name} · Level ${level}` }];
    if (this.problem.code) draw.push({ t: 'code', x: 60, y: 130, lines: this.problem.code });
    else draw.push({ t: 'write', text: this.problem.board || this.problem.prompt, x: 60, y: 190, size: this.problem.board ? 52 : 30 });
    await Promise.all([this.board.run(draw), this.say(this.problem.prompt)]);
  }

  async answer(result) {
    const p = this.problem, topic = topicById(p.topic);
    const seconds = (Date.now() - this.startedAt) / 1000;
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
      this.board.run([{ t: 'write', text: '✓', x: 900, y: 120, size: 80, color: 'green' }]);
      let msg = result.note ? `${pick(PRAISE)} ${result.note}` : pick(PRAISE);
      const pace = this.progress.pace(p.topic);
      if (seconds < topic.benchmarkSeconds * 0.6 && this.hintIndex === 0) msg += ' And that was quick.';
      if (skill.mastery >= MASTERY && skill.streak >= 3) {
        const next = this.progress.recommend(p.topic);
        return this.offer(`${msg} You've mastered ${topic.name.toLowerCase()}, and you're ${pace.status === 'ahead' ? 'ahead of' : 'right on'} the typical pace. Ready to move on to ${next.name.toLowerCase()}?`, () => this.teach(next));
      }
      if (skill.streak === 2 && this.progress.levelFor(p.topic) > p.level) msg += " Let's make the next one a bit harder.";
      return this.offer(`${msg} Want another one?`, () => this.practice(topic));
    }

    if (result.partial) return this.say("You've got one of the solutions. There's a second one too. What is it?");

    if (skill.wrongStreak >= 2 && this.hintIndex === 0) {
      return this.offer(`${pick(ENCOURAGE)} Since this one is giving you trouble, want me to walk through it on the board?`, () => this.showSolution());
    }
    return this.say(`${pick(ENCOURAGE)} ${this.nextHintText()}`);
  }

  nextHintText() {
    const hints = topicById(this.problem.topic).hints(this.problem);
    const h = hints[Math.min(this.hintIndex, hints.length - 1)];
    this.hintIndex = Math.min(this.hintIndex + 1, hints.length);
    this.onUpdate({ hints: this.hintIndex });
    return h + (this.hintIndex >= hints.length ? ' If you want, say "show me the solution".' : '');
  }

  async hint() {
    if (!this.problem) return this.say('Ask me for a problem first, and I can give you hints on it.');
    const text = this.nextHintText();
    this.board.run([{ t: 'write', text: `Hint ${this.hintIndex}: ${text.split('. ')[0].slice(0, 60)}`, x: 60, y: Math.min(600, 520 + (this.hintIndex - 1) * 32), size: 24, color: 'purple' }]);
    return this.say(text);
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
    await this.present(topic.solve(p), { clear: false });
    return this.offer(p.fromScreen ? 'Want to try a similar one yourself?' : "Now that you've seen it, want to try one like it?", () => this.practice(topic, Math.max(1, p.level - (p.fromScreen ? 0 : 1))));
  }

  /* ---------- progress ---------- */
  async report() {
    const ov = this.progress.overview();
    if (ov.total === 0) return this.say("We haven't done any problems yet, so I don't have much to go on. Let's try a few and I'll keep track.");
    const parts = [`You've done ${ov.total} problem${ov.total === 1 ? '' : 's'}`];
    if (ov.accuracy !== null) parts.push(`with ${Math.round(ov.accuracy * 100)} percent correct`);
    let msg = parts.join(' ') + '. ';
    msg += `For grade ${ov.grade}, you've mastered ${ov.mastered.length} of ${ov.gradeTopics.length} skills. `;
    msg += { ahead: "Compared to a typical student, you're ahead of pace. ", 'on-track': "Compared to a typical student, you're right on track. ", behind: "Compared to a typical student, you're a little behind right now, which just means more practice will pay off. ", new: '' }[ov.status];
    if (ov.speed !== null) msg += ov.speed < 0.8 ? "You're also working faster than the benchmark time. " : ov.speed > 1.3 ? 'Take your time, but practicing will help your speed too. ' : '';
    const rec = this.progress.recommend();
    msg += `I'd focus on ${rec.name.toLowerCase()} next.`;
    this.onUpdate({ showProgress: true });
    return this.offer(msg + ' Want to start that now?', () => this.teach(rec));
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
    const problem = problemFromText(text);
    const now = Date.now();
    if (problem) {
      const key = `p:${problem.board}`;
      if (!forced && now - (this.screenNotices.get(key) || 0) < 180_000) return;
      this.screenNotices.set(key, now);
      return this.offer(`I can see ${problem.board.replace(/-/g, ' minus ').replace(/\//g, ' over ')} on your screen. Want me to walk through it on the whiteboard?`, () => { this.problem = problem; this.startedAt = Date.now(); this.attempted = true; return this.showSolution(); });
    }
    const topic = detectTopic(text);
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
    if (this.mode === 'practice' && this.problem) return this.offer("You've been on this one for a bit. Want a hint?", () => this.hint());
    return this.say("Still there? If you're stuck on something, just tell me what it is.");
  }
}
