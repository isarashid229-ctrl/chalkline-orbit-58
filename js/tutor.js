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
import { answerMath, soundsLikeMath, sayFormula } from './math/ask.js';
import { STATUS_LABEL, MASTERY, CONCEPT_NAMES } from './progress.js';
import { parseMathCommand } from './math/commands.js';
import { buildQuadraticLesson } from './lessons/graphing.js';
import { numericMisconception, tip as misconceptionTip, label as misconceptionLabel } from './misconceptions.js';
import { extractNumbers } from './subjects/parse.js';
import { speakable } from './math/expr.js';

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
  greet: /^(hi|hello|hey there|hey|good (morning|afternoon|evening)|what'?s up|yo)\b/i,
  thanks: /\b(thank(s| you)|appreciate it|that helped)\b/i,
  clear: /\b(clear|erase|clean|wipe) (the )?board\b/i,
  skip: /\b(skip( it| this)?|i (don'?t|do not) know|no idea|just tell me|tell me the answer|give up|i give up|show me the answer|what'?s the answer)\b/i,
  endLesson: /\b(stop|end|quit|exit|leave|cancel) (the )?(lesson|demo|exploration)\b/i,
};

const GRAPH_HELP = 'In the graph explorer, the left and right arrow keys move along the graph; hold Shift for small steps. The right and left bracket keys jump between roots, the vertex, and intercepts. Space plays the whole graph as sound. Enter tells you exactly where you are. D describes the graph, and up or down arrow switches between graphs. You can also just say things like: graph y equals x squared, go to the vertex, what is the slope here, shift it up 2, make it wider, play it slower, also graph y equals 2 x, compare them, or draw a right triangle with legs 3 and 4.';


const listWords = (w) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);

export class Tutor {
  constructor({ board, progress, say, onUpdate, screenText, graphsense }) {
    this.board = board;
    this.gs = graphsense;      // GraphSense: graphs, shapes, sound (shared with the keyboard explorer)
    this.guided = null;        // the guided lesson in progress, if any
    this.moreDetail = null;    // () => text: what "tell me more" means right now
    this.worksheet = [];       // items found on an uploaded worksheet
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
    const ov = this.progress.overview();
    const name = p?.name ? `, ${p.name}` : '';
    const rec = this.progress.recommend();
    let msg;
    if (ov.total === 0) {
      msg = `Hi${name}! I'm your math tutor. Talk to me or type, and cut in any time. We can graph functions and explore them by sound: higher pitch means higher on the graph. Press G to jump into the graph explorer, or question mark to hear every shortcut. Want to start with the parabola lesson, where you'll find a graph's vertex and roots by ear?`;
      this.board.clear();
      this.board.run([{ t: 'title', text: 'Math you can hear' }, { t: 'para', text: 'Try saying or typing:', size: 26 },
        { t: 'bullets', items: ['"Start the parabola lesson"', '"Graph y equals x squared minus 4"', '"Go to the vertex"  ·  "What\'s the slope here?"', '"Draw a right triangle with legs 3 and 4"', '"How am I doing?"'], size: 25 }]);
      return this.offer(msg, () => this.startGuided());
    }
    msg = `Welcome back${name}! You're ${STATUS_LABEL[ov.status].toLowerCase()} overall. `;
    const work = this.progress.needsPractice()[0];
    if (work) msg += `Last time, ${work.name.toLowerCase()} needed some work: ${work.reason.split('.')[0]}. `;
    msg += `I'd suggest ${rec.name}. Want to start?`;
    this.board.clear();
    this.board.run([{ t: 'title', text: 'Welcome back' }, { t: 'formula', text: `Suggested: ${rec.name}`, color: 'blue', size: 36 },
      { t: 'bullets', items: ['"Start the parabola lesson"', '"Graph y equals ..."  ·  "Quiz me"', '"Tell me more"  ·  "Say that more simply"'], size: 25 }]);
    await this.offer(msg, () => this.teach(rec));
  }

  /* ---------- graph and shape context ---------- */
  /** After a graph command, remember what "tell me more" should mean. */
  afterMath(cmd) {
    this.onUpdate({ scene: true });
    if (['graph', 'shape', 'describe', 'transform', 'scale', 'shapeChange', 'info', 'whySlope', 'compare'].includes(cmd.type)) {
      this.moreDetail = () => (cmd.type === 'whySlope' ? this.gs.whySlope('detailed') : this.gs.describe('detailed')).join(' ');
    }
  }

  /** "Say that more simply" / "tell me more". */
  async changeDetail(dir) {
    this.progress.noteRequest(dir > 0 ? 'detail' : 'simpler');
    this.gs.settings.verbosity = this.progress.explanationLevel();
    const inGraph = !!this.gs.active && (this.board.sceneShown || this.guided);
    if (dir > 0) {
      if (this.moreDetail) return this.say(this.moreDetail());
      if (inGraph) return this.say(this.gs.describe('detailed').join(' '));
      if (this.topic && !this.topic.guided) {
        const p = this.topic.generate(1);
        await this.say(`Sure. Here's a worked example.`);
        return this.present(this.topic.solve(p), { clear: true });
      }
      return this.say('Tell me what you want to go deeper on, and I will.');
    }
    if (this.guided?.q) return this.say(`Okay, more simply. ${this.guided.q.hints[0]}`);
    if (inGraph) return this.say(this.gs.describe('brief').join(' '));
    if (this.topic && !this.topic.guided) {
      this.onUpdate({ rate: -0.1 });
      await this.say("Okay, let's take it more slowly, one idea at a time.");
      return this.present(this.topic.lesson().slice(0, 2), { after: () => this.offer('Want to try an easy one?', () => this.practice(this.topic, 1)) });
    }
    return this.say('Okay. I\'ll keep my explanations shorter.');
  }

  /* ---------- the guided parabola lesson ---------- */
  async startGuided() {
    const plan = this.progress.teachingPlan('quadratic-graphs');
    const lesson = buildQuadraticLesson(plan);
    this.gs.settings.verbosity = plan.explanation;
    this.topic = topicById('quadratic-graphs');
    this.mode = 'guided';
    this.problem = null;
    this.guided = { lesson, plan, i: -1, q: null, tries: 0, hints: 0, results: [], misc: [] };
    this.onUpdate({ topic: 'quadratic-graphs' });
    if (plan.misconceptions.length) await this.say(`Before we start: last time, ${plan.misconceptions[0].label.toLowerCase()} tripped you up. ${plan.misconceptions[0].tip}`);
    return this.guidedNext();
  }

  async guidedNext() {
    const g = this.guided;
    if (!g || this.stale) return;
    g.i++;
    const step = g.lesson.steps[g.i];
    if (!step) return this.guidedFinish();
    if (step.act) { step.act(this.gs); this.onUpdate({ scene: true }); }
    if (step.ask) {
      const a = step.ask;
      Object.assign(g, { q: a, tries: 0, hints: 0, misc: [], started: Date.now() });
      g.method = g.plan.method === 'explain' || g.plan.weak.includes(a.concept) ? 'explain' : 'explore';
      this.moreDetail = () => a.explain;
      return this.say(g.method === 'explain' ? `${a.explain} ${a.prompt}` : a.prompt);
    }
    await this.say(step.say);
    if (this.stale) return;
    if (step.play) {
      await this.gs.play();
      if (this.stale) return;
      if (g.i === 0) await this.say('Press G any time to explore the graph yourself.');
    }
    if (this.stale) return;
    return this.guidedNext();
  }

  /** Returns null if the text wasn't meant for the lesson question. */
  async guidedHear(text, cmd) {
    const g = this.guided, a = g.q;
    if (RX.repeat.test(text)) return this.say(a.prompt);
    if (RX.hint.test(text) || RX.confused.test(text) || (RX.why.test(text) && !cmd)) return this.guidedHint();
    if (RX.skip.test(text)) return this.guidedResolve(false, `No problem. ${a.reveal}`);
    if (cmd && cmd.type !== 'detail') {
      // Asking for the very thing the question is about: nudge instead of giving it away.
      const giveaway = cmd.type === 'info' && ((cmd.what === 'vertex' && a.concept === 'vertex') || (cmd.what === 'roots' && a.concept === 'roots') || (cmd.what === 'y-intercept' && a.concept === 'y-intercept'));
      if (giveaway) return this.guidedHint('Try finding it by ear first.');
      if (cmd.type === 'lesson' || cmd.type === 'help' || cmd.type === 'worksheet') return null;
      const out = this.gs.run(cmd);
      if (cmd.type === 'feature' || cmd.type === 'goto') g.usedJump = true;
      this.onUpdate({ scene: true });
      return out ? this.say(out) : undefined;
    }
    const r = a.check(text, { cursorX: this.gs.active?.cursorX });
    if (!r.understood) return null;
    g.tries++;
    if (r.correct) return this.guidedResolve(true, `${pick(PRAISE)} ${a.reveal}`);
    this.gs.audio.earcon('wrong');
    if (r.misconception) { g.misc.push(r.misconception); this.progress.recordMisconception(r.misconception, 'quadratic-graphs'); }
    if (r.partial === 'one') return this.say("That's one of them! There's another one. Keep listening for the second tick.");
    if (r.partial === 'x') return this.say(`Yes, x equals ${r.single} is right. Now what's the height, the y value, there?`);
    if (r.partial === 'y') return this.say("That's the right height. What's the x value there?");
    if (g.tries >= 3) return this.guidedResolve(false, `${pick(ENCOURAGE)} ${a.reveal} Let's keep going.`);
    if (r.misconception) return this.say(`${pick(ENCOURAGE)} ${misconceptionTip(r.misconception)} Try again.`);
    return this.guidedHint(pick(ENCOURAGE));
  }

  guidedHint(lead = '') {
    const g = this.guided, a = g.q;
    const h = a.hints[Math.min(g.hints, a.hints.length - 1)];
    g.hints++;
    return this.say(`${lead} ${h}`.trim());
  }

  async guidedResolve(correct, message) {
    const g = this.guided, a = g.q;
    const firstTry = correct && g.tries === 1 && g.hints === 0;
    this.gs.audio.earcon(correct ? 'correct' : 'wrong');
    this.gs.haptics?.pulse(correct ? 'correct' : 'wrong');
    g.results.push({ concept: a.concept, correct, firstTry, hints: g.hints, tries: g.tries, method: g.method, misc: [...g.misc] });
    this.progress.recordConcept({ concept: a.concept, correct, firstTry, hints: g.hints, method: g.method });
    this.progress.record({ topic: 'quadratic-graphs', correct: firstTry || (correct && g.hints < 2), seconds: (Date.now() - g.started) / 1000, hints: g.hints, level: g.plan.level });
    this.onUpdate({ recorded: true });
    g.q = null;
    await this.say(message);
    if (this.stale) return;
    return this.guidedNext();
  }

  /** Personal feedback at the end of the lesson, based on what actually happened. */
  async guidedFinish() {
    const g = this.guided;
    this.guided = null;
    this.mode = 'idle';
    const res = g.results, first = res.filter((r) => r.firstTry);
    const strong = first.map((r) => CONCEPT_NAMES[r.concept].toLowerCase());
    const work = res.filter((r) => !r.firstTry);
    const misc = [...new Set(res.flatMap((r) => r.misc))];
    let msg = `That's the whole parabola! You got ${first.length} of ${res.length} on your first try. `;
    if (strong.length) msg += `You were strongest at ${listWords(strong.slice(0, 3))}. `;
    if (work.length) msg += `The one to practice is ${CONCEPT_NAMES[work[0].concept].toLowerCase()}. `;
    if (misc.length) msg += `I noticed ${misconceptionLabel(misc[0]).toLowerCase()} came up. ${misconceptionTip(misc[0])} `;
    const nextLevel = this.progress.levelFor('quadratic-graphs');
    if (nextLevel > g.plan.level) msg += nextLevel === 2 ? 'Next time I\'ll give you a parabola that opens down or is stretched. ' : 'Next time the roots won\'t be whole numbers, so you\'ll need to listen closely. ';
    else if (work.length >= 3) msg += 'Next time I\'ll explain each idea before you explore, and keep the numbers simple. ';
    const method = this.progress.preferredMethod();
    if (method !== g.plan.method) msg += method === 'explain' ? 'You seem to do better when I explain first, so I\'ll do that from now on. ' : 'You do well exploring on your own first, so I\'ll keep letting you find things before I explain. ';
    this.onUpdate({ recorded: true, showProgress: true });
    this.moreDetail = () => res.map((r) => `${CONCEPT_NAMES[r.concept]}: ${r.correct ? (r.firstTry ? 'first try' : `got it after ${r.tries} tries`) : 'not yet'}${r.hints ? `, ${r.hints} hint${r.hints > 1 ? 's' : ''}` : ''}.`).join(' ');
    return this.offer(`${msg}Want to try another parabola?`, () => this.startGuided());
  }

  /* ---------- uploaded worksheets ---------- */
  loadWorksheet(items) { this.worksheet = items; }

  async openWorksheetItem(n) {
    const item = this.worksheet[n - 1];
    if (!item) return this.say(this.worksheet.length ? `There are only ${this.worksheet.length} items on the worksheet.` : 'Upload a worksheet first, and I\'ll find the math on it.');
    if (item.kind === 'equation') return this.say(this.gs.run({ type: 'graph', input: item.expr, keep: false }));
    if (item.kind === 'shape') return this.say(this.gs.run({ type: 'shape', spec: item.spec }));
    if (item.kind === 'problem') {
      this.problem = item.problem; this.mode = 'practice'; this.startedAt = Date.now(); this.attempted = true; this.hintIndex = 0; this.tries = 0;
      this.topic = topicById(item.problem.topic);
      return this.say(`${speakable(item.problem.prompt)}. Give it a try, or say "show me the solution".`);
    }
    return this.say(`Item ${n} says: ${speakable(item.text)}`);
  }

  /** Main handler for anything the learner says or types. */
  async hear(raw, { interrupted = false } = {}) {
    this.begin();
    const text = raw.trim();
    if (!text) return;

    if (RX.stop.test(text)) { this.pendingOffer = null; this.gs?.stop(); return 'stop'; }
    if (interrupted && RX.hold.test(text)) return this.say(pick(INTERRUPT_ACK));
    if (this.guided && RX.endLesson.test(text)) { this.guided = null; this.mode = 'idle'; return this.say('Okay, we can stop the lesson there. The graph is still here to explore whenever you like.'); }
    if (this.guided && RX.resume.test(text)) { this.resumePoint = null; return this.guided.q ? this.say(this.guided.q.prompt) : (this.guided.i--, this.guidedNext()); }
    if (RX.resume.test(text) && this.resumePoint) return this.resume();

    // Explanation length: remember the preference and act on it now.
    const mathCmd = this.gs ? parseMathCommand(text) : null;
    if (mathCmd?.type === 'detail') return this.changeDetail(mathCmd.dir);

    // A guided lesson question is waiting: commands still work (exploring IS the point),
    // and anything else is checked as an answer first.
    if (this.guided?.q) {
      const handled = await this.guidedHear(text, mathCmd);
      if (handled !== null) return handled;
    }

    if (this.pendingOffer) {
      const { action } = this.pendingOffer;
      if (RX.yes.test(text) && text.split(' ').length <= 5) { this.pendingOffer = null; this.resumePoint = null; return action(); }
      if (RX.no.test(text)) { this.pendingOffer = null; this.resumePoint = null; return this.say(pick(['No problem.', 'Okay.', 'Sure thing.', 'All good.']) + ' ' + pick(['What would you like to do instead?', 'What do you want to work on?'])); }
    }
    this.pendingOffer = null;

    // Side questions: answer, then continue what we were doing.
    if (RX.slower.test(text) && !mathCmd) { this.progress.noteRequest('slower'); this.onUpdate({ rate: -0.15 }); await this.say(pick(["Sure, I'll slow down.", 'Okay, slower.'])); return this.afterAside(true); }
    if (RX.faster.test(text) && !mathCmd) { this.progress.noteRequest('faster'); this.onUpdate({ rate: +0.15 }); await this.say(pick(["Okay, I'll pick up the pace.", 'Sure, faster.'])); return this.afterAside(true); }
    if (RX.repeat.test(text)) { if (this.resumePoint) return this.resume(); return this.say(this.lastSaid || "I haven't said anything yet!"); }
    if (RX.progress.test(text)) { await this.report(!!this.resumePoint); return; }
    if (RX.clear.test(text)) { this.board.clear(); return this.say('Board cleared.'); }
    if (RX.list.test(text)) { await this.listSubjects(); return this.afterAside(false); }
    if (RX.screen.test(text)) { this.onUpdate({ readScreen: true }); return this.say(pick(['Let me take a look.', 'Sure, one sec, let me look at your screen.'])); }

    // Graph and shape commands: "graph y equals x squared", "go to the vertex", "make it wider"…
    // "m = 2" could be an answer to a practice problem, and most commands need something on the graph.
    const sceneFree = ['graph', 'shape', 'lesson', 'help', 'worksheet'].includes(mathCmd?.type);
    const ambiguous = mathCmd?.type === 'transform' && mathCmd.op.type === 'coef' && this.mode === 'practice' && this.problem;
    if (mathCmd && (sceneFree || this.gs.active) && !ambiguous) {
      if (mathCmd.type === 'lesson') { this.resumePoint = null; return this.startGuided(); }
      if (mathCmd.type === 'help') return this.say(GRAPH_HELP);
      if (mathCmd.type === 'worksheet') return this.openWorksheetItem(mathCmd.n);
      const out = this.gs.run(mathCmd);
      if (out !== null && out !== undefined) {
        this.resumePoint = null;
        this.afterMath(mathCmd);
        return out ? this.say(out) : undefined;
      }
    }

    // Answers to the current problem come first, so "the answer is 4" isn't read as a request.
    const switching = (detectTopic(text, 2) && detectTopic(text, 2).id !== this.problem?.topic) ;
    if (this.mode === 'practice' && this.problem && !switching) {
      if (RX.solution.test(text)) { this.resumePoint = null; return this.showSolution(); }
      if (RX.hint.test(text) || RX.confused.test(text) || RX.why.test(text)) return this.hint();
      const topic = topicById(this.problem.topic);
      const result = topic.check(this.problem, text, { cursorX: this.gs?.active?.cursorX });
      if (result.understood && !RX.practice.test(text) && !(RX.teach.test(text) && detectTopic(text, 2))) { this.resumePoint = null; return this.answer(result, text); }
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
    // Any math question: a calculation it can do exactly, or an idea to explain.
    // No special wording needed; see math/ask.js.
    const asked = answerMath(text);
    if (asked?.kind === 'answer') return this.explainAnswer(asked);
    // A specific idea ("the quadratic formula") gets its own explanation, unless it's exactly
    // what a full lesson covers ("distance formula") and we're not already on that lesson.
    const specific = asked?.kind === 'concept' && (!topic || this.topic?.id === topic.id || !topic.keywords.concat(topic.name.toLowerCase()).includes(asked.concept.matched));
    if (specific && !RX.practice.test(text)) return this.explainConcept(asked.concept);
    if (topic && (RX.teach.test(text) || !RX.practice.test(text)) && detectTopic(text, 2)) return this.teach(topic);
    if (asked?.kind === 'concept' && !RX.practice.test(text)) return this.explainConcept(asked.concept);
    if (topic && (RX.teach.test(text) || !RX.practice.test(text))) return this.teach(topic);
    if (RX.practice.test(text)) return this.practice(topic || this.topic);
    if (RX.confused.test(text)) { this.progress.noteRequest('confused'); return this.reteach(); }
    if (RX.hint.test(text)) return this.topic ? this.practice(this.topic) : this.suggestNext();


    if (RX.greet.test(text)) return this.say(pick(['Hey!', 'Hi there!', 'Hello!']) + ' ' + pick(['What are we working on today?', "What's on your plate today?"]));
    if (RX.thanks.test(text)) return this.say(pick(["You're welcome!", 'Anytime.', 'Happy to help.', 'Of course!']) + (this.topic ? ' ' + pick(['Want to keep going?', 'Ready for another?']) : ''));

    if (soundsLikeMath(text)) return this.say(`${pick(["I'm not sure how to do that one yet.", "Hmm, I couldn't work that one out."])} Try saying it another way, like "solve 2x plus 3 equals 11", "distance between 1 comma 2 and 4 comma 6", "what is a parabola", or "graph y equals x squared".`);
    return this.say(`${pick(["I'm your math tutor, so I stick to math.", 'I only do math, but I do a lot of it.'])} You can ask me any math question, have me solve an equation, explain an idea like ${pick(TOPICS).name.toLowerCase()}, graph a function to explore by sound, or give you a practice problem.`);
  }

  /* ---------- teaching ---------- */
  async teach(topic) {
    if (topic.guided) return this.startGuided();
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
    const byArea = SUBJECTS.map((s) => [s, TOPICS.filter((t) => t.subject === s)]).filter(([, l]) => l.length);
    this.board.clear();
    await Promise.all([
      this.board.run([{ t: 'title', text: 'Math we can work on' }, { t: 'bullets', size: 22, items: byArea.map(([s, l]) => `${s}: ${l.map((t) => t.name).join(', ')}`) }]),
      this.say(`All kinds of math. I have full lessons and practice for ${byArea.map(([s, l]) => `${s.toLowerCase()}, like ${l.slice(0, 2).map((t) => t.name.toLowerCase()).join(' and ')}`).join('; ')}. You can also just ask me any math question: solve an equation, find a distance or an area, explain an idea, or graph something to explore by sound. What sounds good?`),
    ]);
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
    if (p.graph || p.shape) {
      // Graph and shape problems live in GraphSense, so they can be explored by ear and keyboard.
      if (p.graph) this.gs.graph(p.graph); else this.gs.addShape(p.shape);
      this.onUpdate({ scene: true });
      return this.say(p.prompt);
    }
    this.board.clear();
    const draw = [{ t: 'title', text: `${topic.name} · Level ${p.level}` }];
    if (p.code) draw.push({ t: 'code', x: 60, y: 130, lines: p.code });
    else if (p.choices) draw.push({ t: 'qa', question: p.question, choices: p.choices });
    else if (p.board) draw.push({ t: 'formula', text: p.board, size: p.board.length > 42 ? 32 : 46 });
    else draw.push({ t: 'para', text: p.prompt });
    await Promise.all([this.board.run(draw), this.say(p.prompt)]);
  }

  async answer(result, text = '') {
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
      this.gs?.audio.earcon('correct');
      this.gs?.haptics?.pulse('correct');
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

    this.gs?.audio.earcon('wrong');
    // Name the mistake when it matches a known misconception.
    let mis = result.misconception;
    if (!mis && typeof p.answer === 'number') { const n = extractNumbers(text); if (n.length) mis = numericMisconception(n[n.length - 1].value, p.answer, p.tol ?? 1e-6); }
    if (mis) {
      this.progress.recordMisconception(mis, p.topic);
      this.onUpdate({ recorded: true });
      if (!result.partial && this.tries < 3) return this.say(`${pick(ENCOURAGE)} ${misconceptionTip(mis)} Try again.`);
    }
    if (result.partial) return this.say(p.answers ? `That's part of it. I need ${p.answers.length} answers here, in order.` : "You've got one of them. There's a second one too. What is it?");

    if ((skill.wrongStreak >= 2 && this.hintIndex === 0) || this.tries >= 3) {
      return this.offer(`${pick(ENCOURAGE)} ${pick(['This one is being stubborn.', "Let's not get stuck."])} Want me to walk you through it step by step?`, () => this.showSolution());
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

  /* ---------- any math question ---------- */
  /** A calculation from math/ask.js: say it, write it on the board, offer the next step. */
  async explainAnswer(a) {
    this.mode = 'idle';
    this.problem = null;
    this.board.clear();
    const draw = [{ t: 'title', text: a.title || 'Working it out' }, ...a.board.slice(0, 7).map((line, i) => ({ t: 'formula', text: line, size: line.length > 34 ? 30 : 38, color: i === a.board.length - 1 ? 'green' : 'ink' }))];
    this.moreDetail = a.board.length ? () => `Step by step: ${a.board.map(sayFormula).join('. ')}.` : null;
    await Promise.all([this.board.run(draw), this.say(a.say)]);
    const topic = a.topic && topicById(a.topic);
    if (a.graph) return this.offer('Want to hear it as a graph?', () => { const out = this.gs.graph(a.graph); this.onUpdate({ scene: true }); return this.say(`${out.text} The solutions are where it crosses the x-axis, and each one has a click sound. Press G to explore it.`); });
    if (a.shape) return this.offer('Want to explore that shape with the arrow keys?', () => { const out = this.gs.addShape(a.shape); this.onUpdate({ scene: true }); return this.say(out.text); });
    if (topic) { this.topic = topic; return this.offer(`Want to try a problem like this yourself?`, () => this.practice(topic)); }
  }

  /** A math idea from math/concepts.js: plain explanation, formula on the board, then practice or a graph. */
  async explainConcept(c) {
    this.mode = 'idle';
    this.problem = null;
    const name = c.names[0].replace(/\b\w/g, (ch) => ch.toUpperCase());
    this.board.clear();
    const draw = [{ t: 'title', text: name }];
    if (c.formula) draw.push({ t: 'formula', text: c.formula, size: c.formula.length > 34 ? 30 : 40, color: 'blue', box: true });
    this.moreDetail = c.formula ? () => `The key formula: ${sayFormula(c.formula)}.` : null;
    await Promise.all([this.board.run(draw), this.say(`${pick(['Sure.', 'Okay.', 'Good question.', ''])} ${c.say}`.trim())]);
    const topic = c.topic && topicById(c.topic);
    if (topic) { this.topic = topic; return this.offer(pick(['Want to try a problem on it?', 'Want to try one yourself?', 'Want a practice problem on that?']), () => this.practice(topic)); }
    if (c.graph) return this.offer('Want to hear what it sounds like as a graph?', () => { const out = this.gs.graph(c.graph); this.onUpdate({ scene: true }); return this.say(`${out.text} Press G to explore it.`); });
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
    const problem = problemFromText(text);
    if (problem) {
      const key = `p:${problem.board}`;
      if (!forced && now - (this.screenNotices.get(key) || 0) < 180_000) return;
      this.screenNotices.set(key, now);
      return this.offer(`I can see ${speakable(problem.board)} on your screen. Want me to walk you through it step by step?`, () => { this.problem = problem; this.startedAt = Date.now(); this.attempted = true; return this.showSolution(); });
    }
    const topic = detectTopic(text, 2);
    if (topic) {
      const key = `t:${topic.id}`;
      if (!forced && (now - (this.screenNotices.get(key) || 0) < 300_000 || this.topic?.id === topic.id)) return;
      this.screenNotices.set(key, now);
      return this.offer(`It looks like you're working on ${topic.name.toLowerCase()}. Want a quick refresher on the board?`, () => this.teach(topic));
    }
    if (forced) {
      const asked = answerMath(text.split(/\n/).find((l) => answerMath(l)?.kind === 'answer') || '');
      if (asked?.kind === 'answer') return this.offer(`I see a problem on your screen I can work out: ${asked.title.toLowerCase()}. Want me to go through it?`, () => this.explainAnswer(asked));
      return this.say("I can see your screen, but I don't see any math on it yet. Tell me what you're working on.");
    }
  }

  noticeIdle() {
    this.begin();
    if (this.mode === 'practice' && this.problem) return this.offer(pick(["You've been on this one for a bit. Want a hint?", 'Need a nudge on this one?']), () => this.hint());
    return this.say(pick(["Still there? If you're stuck on something, just tell me.", "Everything okay? I'm here if you want help."]));
  }
}
