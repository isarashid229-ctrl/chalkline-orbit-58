// progress.js
// Tracks how the learner is doing and compares it to where a typical
// learner at their grade level would be.
//
// Mastery uses Bayesian Knowledge Tracing (BKT): after every first attempt
// at a problem we update the probability that the learner has learned the skill.
// The "expected pace" benchmark is a reference curve for a typical student
// who reaches mastery (0.80) after about seven practice problems.

import { TOPICS, topicById } from './curriculum.js';

const KEY = 'chalkline.progress.v1';

const BKT = { pInit: 0.2, pLearn: 0.15, pSlip: 0.1, pGuess: 0.12 };
export const MASTERY = 0.8;

/** Typical-learner benchmark: expected mastery after n practice problems. */
export const expectedMastery = (n) => 1 - (1 - BKT.pInit) * Math.pow(0.82, n);

export class Progress {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.skills) return d;
    } catch { /* fall through to defaults */ }
    return { profile: null, skills: {}, attempts: [], sessions: [] };
  }

  save() { localStorage.setItem(KEY, JSON.stringify(this.data)); }

  reset() { const profile = this.data.profile; this.data = { profile, skills: {}, attempts: [], sessions: [] }; this.save(); }

  get profile() { return this.data.profile; }
  setProfile(p) { this.data.profile = p; this.save(); }

  skill(id) {
    if (!this.data.skills[id]) this.data.skills[id] = { mastery: BKT.pInit, n: 0, correct: 0, streak: 0, wrongStreak: 0, history: [] };
    return this.data.skills[id];
  }

  /**
   * Record a first attempt at a problem.
   * Hints count against the attempt: using two or more hints is scored as "not yet".
   */
  record({ topic, correct, seconds, hints, level }) {
    const s = this.skill(topic);
    const effective = correct && hints < 2;
    const p = s.mastery;
    const posterior = effective
      ? (p * (1 - BKT.pSlip)) / (p * (1 - BKT.pSlip) + (1 - p) * BKT.pGuess)
      : (p * BKT.pSlip) / (p * BKT.pSlip + (1 - p) * (1 - BKT.pGuess));
    s.mastery = Math.min(0.995, posterior + (1 - posterior) * BKT.pLearn);
    s.n += 1;
    if (correct) { s.correct += 1; s.streak += 1; s.wrongStreak = 0; } else { s.streak = 0; s.wrongStreak += 1; }
    s.history.push(Number(s.mastery.toFixed(3)));
    this.data.attempts.push({ topic, correct, seconds: Math.round(seconds), hints, level, ts: Date.now() });
    if (this.data.attempts.length > 2000) this.data.attempts.shift();
    this.save();
    return s;
  }

  logSession(minutes) {
    if (minutes < 0.5) return;
    this.data.sessions.push({ ts: Date.now(), minutes: Math.round(minutes * 10) / 10 });
    this.save();
  }

  /** Difficulty level (1–3) adapted to current mastery. */
  levelFor(id) {
    const m = this.skill(id).mastery;
    return m < 0.45 ? 1 : m < 0.75 ? 2 : 3;
  }

  /** How one skill compares to the typical-learner benchmark. */
  pace(id) {
    const s = this.skill(id);
    const topic = topicById(id);
    const expected = expectedMastery(s.n);
    const diff = s.mastery - expected;
    const recent = this.data.attempts.filter((a) => a.topic === id).slice(-8);
    const avgTime = recent.length ? recent.reduce((t, a) => t + a.seconds, 0) / recent.length : null;
    const accuracy = s.n ? s.correct / s.n : null;
    let status = 'new';
    if (s.n >= 2) status = diff > 0.08 ? 'ahead' : diff < -0.08 ? 'behind' : 'on-track';
    return { mastery: s.mastery, expected, diff, n: s.n, accuracy, avgTime, benchmarkSeconds: topic.benchmarkSeconds, status };
  }

  /** Overall picture: practiced skills, grade-level readiness, accuracy, speed. */
  overview() {
    const grade = this.profile?.grade ?? 8;
    const focus = this.focus;
    const pool = focus ? TOPICS.filter((t) => t.subject === focus) : TOPICS;
    const gradeTopics = pool.filter((t) => t.grade <= grade);
    const mastered = gradeTopics.filter((t) => this.skill(t.id).mastery >= MASTERY);
    const practiced = TOPICS.filter((t) => this.skill(t.id).n > 0);
    const paces = practiced.map((t) => this.pace(t.id));
    const avgDiff = paces.length ? paces.reduce((s, p) => s + p.diff, 0) / paces.length : 0;
    const total = this.data.attempts.length;
    const accuracy = total ? this.data.attempts.filter((a) => a.correct).length / total : null;
    const speed = this.data.attempts.length
      ? this.data.attempts.slice(-20).reduce((s, a) => s + a.seconds / topicById(a.topic).benchmarkSeconds, 0) / Math.min(20, total)
      : null;
    let status = 'new';
    if (total >= 3) status = avgDiff > 0.08 ? 'ahead' : avgDiff < -0.08 ? 'behind' : 'on-track';
    const minutes = this.data.sessions.reduce((s, x) => s + x.minutes, 0);
    return { grade, focus, gradeTopics, mastered, practiced, avgDiff, accuracy, speed, status, total, minutes };
  }

  /** The subject the learner chose to focus on, or null for everything. */
  get focus() { const f = this.profile?.focus; return f && f !== 'All' ? f : null; }

  /**
   * Choose what to work on next: an unmastered skill whose prerequisites are
   * in place, in the learner's focus subject, closest to (but not above) their
   * grade, preferring the one furthest behind the benchmark.
   */
  recommend(excludeId) {
    const grade = this.profile?.grade ?? 8;
    const pool = this.focus ? TOPICS.filter((t) => t.subject === this.focus) : TOPICS;
    const unlocked = pool.filter((t) => t.prereqs.every((p) => !topicById(p) || this.skill(p).mastery >= 0.6 || topicById(p).grade < grade - 2));
    const candidates = unlocked.filter((t) => t.id !== excludeId && this.skill(t.id).mastery < MASTERY);
    if (!candidates.length) return unlocked.find((t) => t.id !== excludeId) ?? pool[0] ?? TOPICS[0];
    const distance = (t) => (t.grade <= grade ? grade - t.grade : 10 + (t.grade - grade));
    candidates.sort((a, b) => {
      const da = Math.min(distance(a), 4), db = Math.min(distance(b), 4); // within ~3 grades counts as "at level"
      if (da !== db) return da - db;
      return this.pace(a.id).diff - this.pace(b.id).diff || b.grade - a.grade;
    });
    return candidates[0];
  }

  export() {
    return JSON.stringify(this.data, null, 2);
  }
}

export const STATUS_LABEL = { new: 'Getting started', ahead: 'Ahead of pace', 'on-track': 'On track', behind: 'Needs more practice' };
