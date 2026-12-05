// graphsense.js — GraphSense: exploring graphs and shapes by ear and keyboard.
//
// This is the controller between the student and the structured math objects
// (objects.js, geometry.js). Every action:
//   1. changes or reads the shared Scene,
//   2. plays a sound (sonify.js) and a haptic pulse when hardware is present,
//   3. returns words to speak — so voice commands, the keyboard, and the tutor
//      all go through the same code and always stay in sync with the board.
//
// Keyboard (when the explorer has focus):
//   ← / →           step along the graph (Shift = small steps); around a shape's parts
//   Home / End       jump to the left or right edge
//   ] / [            next / previous feature (root, vertex, intercept, break)
//   ↑ / ↓            switch between graphs or shapes
//   Space            play the whole graph as sound (again to stop); Shift+Space plays from the cursor
//   Enter            say everything about the current point
//   D                describe the whole graph or shape
//   C                compare graphs (plays them together)
//   + / -            faster / slower playback
//   Esc              stop sound

import { MathError, fmt, speakNum } from './math/expr.js';
import { analyze, slopeAt, featureName, speakPoint } from './math/analysis.js';
import { transform, describeChange, describeFunction, explainSlope, listNums } from './math/objects.js';
import { makeShape, changeShape, describeShapeChange, describeShape, describePart, partPoints, relationships } from './math/geometry.js';

const FEATURE_WORD = { root: 'root', 'y-intercept': 'y-intercept', min: 'minimum', max: 'maximum', asymptote: 'asymptote', jump: 'jump', hole: 'hole' };
const WAVE_NAME = ['a smooth tone', 'a softer, hollow tone', 'a buzzy tone', 'a bright, raspy tone'];

export class GraphSense {
  constructor({ scene, audio, haptics, announce, settings }) {
    this.scene = scene;
    this.audio = audio;
    this.haptics = haptics;
    this.announce = announce;          // (text) => void, short spoken/screen-reader update
    this.settings = settings;          // { stepDivisions, verbosity, autoSpeak }
    this.playing = null;
    this.audio.onCue = (kind) => this.haptics?.pulse(kind);
  }

  get active() { return this.scene.active; }
  get verbosity() { return this.settings.verbosity || 'standard'; }

  /* ================= creating ================= */
  graph(input, { keep = false } = {}) {
    const obj = this.scene.graph(input, { keep });
    this.audio.earcon('created');
    const lines = describeFunction(obj, 'brief');
    const extra = keep && this.scene.functions.length > 1 ? ` I added it as ${obj.name}. You'll hear it as ${WAVE_NAME[this.scene.functions.indexOf(obj) % 4]}. Say "compare" to hear them together.` : '';
    return { obj, text: `${lines.join(' ')}${extra}` };
  }

  addShape(spec) {
    const obj = this.scene.addShape(makeShape(spec));
    this.audio.earcon('created');
    return { obj, text: `${describeShape(obj, 'brief').join(' ')} Use the left and right arrow keys to walk around it.` };
  }

  /* ================= the cursor ================= */
  step(o) { return (o.view.xmax - o.view.xmin) / (this.settings.stepDivisions || 20); }

  /** Words for the point under the cursor. */
  pointText(o, x, level = this.verbosity) {
    const y = o.fn(x);
    const xs = speakNum(x);
    if (Number.isNaN(y)) return `x ${xs}: not defined here.`;
    if (!Number.isFinite(y)) return `x ${xs}: the graph shoots off to ${y > 0 ? 'positive' : 'negative'} infinity.`;
    const feat = this.featureAt(o, x);
    let out = level === 'brief' ? `${xs}, ${speakNum(y)}.` : `x ${xs}, y ${speakNum(y)}.`;
    if (feat) out += ` ${cap(featureName(feat))}.`;
    if (y > o.view.ymax) out += ' Above the window.';
    else if (y < o.view.ymin) out += ' Below the window.';
    if (level !== 'brief' && !feat) {
      const d = slopeAt(o.fn, x, o.poly);
      if (Number.isFinite(d)) out += Math.abs(d) < 1e-6 ? ' Flat here.' : ` ${d > 0 ? 'Rising' : 'Falling'}${level === 'detailed' ? `, slope ${speakNum(d)}` : ''}.`;
    }
    return out;
  }

  featureAt(o, x) {
    const tol = this.step(o) / 50;
    const all = o.analysis.points.filter((p) => Math.abs(p.x - x) <= tol);
    return all.find((p) => p.vertex) || all.find((p) => p.kind === 'root') || all[0] || null;
  }

  /** Move to x: update the scene, play the point, and return what to say. */
  land(o, x, { quiet = false } = {}) {
    const { xmin, xmax } = o.view;
    const edge = x < xmin - 1e-9 || x > xmax + 1e-9;
    x = Math.max(xmin, Math.min(xmax, x));
    o.cursorX = Math.abs(x) < 1e-12 ? 0 : x;
    this.scene.emit('cursor', o);
    if (edge) { this.audio.cue('edge'); this.haptics?.pulse('edge'); return `Edge of the graph, x ${speakNum(x)}.`; }
    this.audio.point(o, o.cursorX, this.scene.functions.indexOf(o));
    const feat = this.featureAt(o, o.cursorX);
    if (feat) this.audio.cue(feat.vertex ? 'vertex' : feat.kind === 'min' || feat.kind === 'max' ? feat.kind : feat.kind, 0, 0.17);
    return quiet ? '' : this.pointText(o, o.cursorX);
  }

  move(dir, by = null, fine = false) {
    const o = this.active;
    if (!o) return this.nothing();
    if (o.kind === 'shape') return this.movePart(dir);
    const step = by ?? (fine ? this.step(o) / 10 : this.step(o));
    const from = o.cursorX ?? 0;
    let to = by ? from + dir * by : roundTo(from + dir * step, step);
    // Never step over a feature: stop on it first, so roots like 2.45 aren't missed.
    const crossed = o.analysis.points.filter((p) => (dir > 0 ? p.x > from + 1e-9 && p.x < to - 1e-9 : p.x < from - 1e-9 && p.x > to + 1e-9));
    if (crossed.length && !by) to = dir > 0 ? crossed[0].x : crossed[crossed.length - 1].x;
    return this.land(o, to);
  }

  goto(x) {
    const o = this.active;
    if (!o || o.kind !== 'function') return this.nothing();
    if (x < o.view.xmin || x > o.view.xmax) this.scene.setView(o, { xmin: Math.min(o.view.xmin, Math.floor(x) - 1), xmax: Math.max(o.view.xmax, Math.ceil(x) + 1) });
    return this.land(this.active, x);
  }

  edge(which) { const o = this.active; if (!o || o.kind !== 'function') return this.nothing(); return this.land(o, which < 0 ? o.view.xmin : o.view.xmax); }

  /** Jump between features. which: 'next' | 'prev' | a kind ('root', 'min', 'max', 'turn', 'y-intercept'…). */
  feature(which = 'next', nth = null) {
    const o = this.active;
    if (!o) return this.nothing();
    if (o.kind === 'shape') return this.movePart(which === 'prev' ? -1 : 1);
    const pts = o.analysis.points.filter((p) => p.x >= o.view.xmin && p.x <= o.view.xmax);
    if (!pts.length) return 'This graph has no roots, turning points, or breaks in the window.';
    const x = o.cursorX ?? o.view.xmin;
    let target;
    if (which === 'next') target = pts.find((p) => p.x > x + 1e-9) || pts[0];
    else if (which === 'prev') target = [...pts].reverse().find((p) => p.x < x - 1e-9) || pts[pts.length - 1];
    else {
      const matches = pts.filter((p) => (which === 'turn' ? p.kind === 'min' || p.kind === 'max' : p.kind === which));
      if (!matches.length) {
        const alt = (which === 'min' || which === 'max') && pts.filter((p) => p.kind === 'min' || p.kind === 'max');
        if (alt?.length) target = alt[0];
        else return `There's no ${FEATURE_WORD[which] || 'point like that'} in this window.`;
      } else {
        const idx = { first: 0, second: 1, third: 2 }[nth];
        target = idx !== undefined ? matches[Math.min(idx, matches.length - 1)] : nth === 'next' || nth === 'other' ? matches.find((p) => p.x > x + 1e-9) || matches[0] : matches[0];
      }
    }
    const wrapped = (which === 'next' && target.x <= x) || (which === 'prev' && target.x >= x);
    const words = this.land(o, target.x);
    return wrapped ? `Back to the start. ${words}` : words;
  }

  where() {
    const o = this.active;
    if (!o) return this.nothing();
    if (o.kind === 'shape') return describePart(o, o.parts[o.cursor]);
    return `On ${o.name}. ${this.pointText(o, o.cursorX ?? 0, 'detailed')}`;
  }

  /* ================= shapes ================= */
  movePart(dir) {
    const s = this.active;
    s.cursor = (s.cursor + dir + s.parts.length) % s.parts.length;
    this.scene.emit('cursor', s);
    const part = s.parts[s.cursor];
    const [p, q] = partPoints(s, part);
    if (q) this.audio.spot(p, s.bbox, { glideTo: q, dur: 0.35 });
    else { this.audio.spot(p, s.bbox); this.audio.cue('vertex', 0, 0.18); }
    this.haptics?.pulse(q ? 'select' : 'vertex');
    return describePart(s, part);
  }

  /** Trace the outline: each corner's pitch shows its height, panning shows left/right. */
  traceShape(s) {
    this.audio.stopAll();
    let at = 0;
    for (const part of s.parts) {
      const [p, q] = partPoints(s, part);
      setTimeout(() => (q ? this.audio.spot(p, s.bbox, { glideTo: q, dur: 0.5 }) : this.audio.spot(p, s.bbox, { dur: 0.25 })), at * 1000);
      at += q ? 0.55 : 0.3;
    }
    return `Tracing ${s.name} from ${s.vertices[0].label}. Higher pitch means higher up, and the sound moves left and right with the shape.`;
  }

  measure(what, at) {
    const s = this.active;
    if (!s || s.kind !== 'shape') return 'Make a shape first, for example "draw a right triangle with legs 3 and 4".';
    if (what === 'area') return s.type === 'circle' ? `The area is pi times ${fmt(s.r)} squared, about ${fmt(s.area)}.` : `The area is ${fmt(s.area)} square units.${s.type === 'triangle' ? ' For a triangle that is one half times base times height.' : s.type === 'rectangle' || s.type === 'square' ? ' That is width times height.' : ''}`;
    if (what === 'perimeter' || what === 'circumference') return s.type === 'circle' ? `The circumference is 2 times pi times ${fmt(s.r)}, about ${fmt(s.perimeter)}.` : `The perimeter is ${fmt(s.perimeter)}: ${s.edges.map((e) => fmt(e.length)).join(' plus ')}.`;
    if (what === 'side') { const e = s.edges.find((q) => q.label === at || q.label === at.split('').reverse().join('')); return e ? `Side ${at.split('').join(' ')} is ${fmt(e.length)} long.` : `There's no side ${at.split('').join(' ')} on this shape.`; }
    if (what === 'angle') { const v = s.vertices.find((q) => q.label === at); return v?.angle !== undefined ? `The angle at ${at} is ${fmt(v.angle, 1)} degrees.` : `There's no vertex ${at} with an angle on this shape.`; }
    if (what === 'kind') return `It's ${s.classification}.`;
    return describeShape(s, this.verbosity).join(' ');
  }

  /* ================= asking about the graph ================= */
  info(what, at) {
    const o = this.active;
    if (!o) return this.nothing();
    if (o.kind === 'shape') return this.measure(what === 'vertex' ? 'kind' : what);
    const pts = o.analysis.points, q = o.analysis.quad;
    switch (what) {
      case 'vertex': {
        if (q) return `The vertex is at ${speakPoint(q.h, q.k)}. It's the ${q.a > 0 ? 'lowest' : 'highest'} point, because the parabola opens ${q.opens}.`;
        const t = pts.filter((p) => p.kind === 'min' || p.kind === 'max');
        return t.length ? `It has ${t.length} turning point${t.length > 1 ? 's' : ''}: ${t.map((p) => `a ${p.kind === 'min' ? 'minimum' : 'maximum'} at ${speakPoint(p.x, p.y)}`).join('; ')}.` : 'This graph has no turning points in the window.';
      }
      case 'roots': {
        const r = pts.filter((p) => p.kind === 'root');
        if (!r.length) return q && q.disc < 0 ? `It has no real roots: the ${q.a > 0 ? 'lowest' : 'highest'} point, ${speakNum(q.k)}, is ${q.a > 0 ? 'above' : 'below'} the x-axis, so it never reaches zero.` : 'It doesn\'t cross the x-axis in this window.';
        const exact = q?.rootForm ? ` Exactly, that's ${q.rootForm.replace('±', 'plus or minus').replace('√', 'the square root of ')}.` : '';
        return `It ${r.length === 1 && r[0].touch ? 'touches' : 'crosses'} the x-axis at x equals ${listNums(r.map((p) => p.x))}.${exact}`;
      }
      case 'y-intercept': { const y = pts.find((p) => p.kind === 'y-intercept'); return y ? `It crosses the y-axis at y equals ${speakNum(y.y)}, the point ${speakPoint(0, y.y)}.` : 'It doesn\'t cross the y-axis: it isn\'t defined at x equals 0.'; }
      case 'slope': {
        const x = at ?? o.cursorX ?? 0, d = slopeAt(o.fn, x, o.poly);
        if (!Number.isFinite(d)) return `There's no slope at x equals ${speakNum(x)}: the graph isn't smooth there.`;
        return `At x equals ${speakNum(x)}, the slope is ${speakNum(d)}. ${Math.abs(d) < 1e-6 ? 'The graph is flat there.' : `For a tiny step to the right, y ${d > 0 ? 'goes up' : 'goes down'} about ${fmt(Math.abs(d))} times as much.`}`;
      }
      case 'axis': return q ? `The axis of symmetry is x equals ${speakNum(q.h)}, the vertical line through the vertex.` : o.analysis.symmetry === 'even' ? 'It is symmetric about the y-axis, x equals 0.' : 'This graph has no vertical line of symmetry.';
      case 'asymptote': { const a = pts.filter((p) => p.kind === 'asymptote'); return a.length ? `Vertical asymptote${a.length > 1 ? 's' : ''} at x equals ${listNums(a.map((p) => p.x))}.` : 'There are no vertical asymptotes in this window.'; }
      case 'domain': { const u = o.analysis.undefinedIntervals, br = pts.filter((p) => ['asymptote', 'hole'].includes(p.kind)); return !u.length && !br.length ? 'It is defined for every x in the window.' : `It is defined everywhere in the window except ${[...u.map((i) => `from ${speakNum(i.from)} to ${speakNum(i.to)}`), ...br.map((p) => `at x equals ${speakNum(p.x)}`)].join(', and ')}.`; }
      default: return this.describe().join(' ');
    }
  }

  describe(level = this.verbosity) {
    const o = this.active;
    if (!o) return [this.nothing()];
    const lines = o.kind === 'shape' ? describeShape(o, level) : describeFunction(o, level);
    if (o.kind === 'function' && this.scene.functions.length > 1) lines.push(`There are ${this.scene.functions.length} graphs: ${this.scene.functions.map((f) => `${f.name} equals ${f.speech}`).join('; ')}. Press up or down arrow to switch.`);
    return lines;
  }

  whySlope(level = this.verbosity) {
    const o = this.active;
    if (!o || o.kind !== 'function') return ['Graph something first, like "graph y equals x squared", and I\'ll show you how its slope changes.'];
    return explainSlope(o, level);
  }

  /* ================= sound ================= */
  async play({ all = false, speed = null, from, to } = {}) {
    const o = this.active;
    if (!o) return this.nothing();
    if (speed) this.speed(speed === 'slower' ? 1 : -1, true);
    if (o.kind === 'shape') return this.traceShape(o);
    this.stop();
    const objs = all ? this.scene.functions : [o];
    const handle = this.audio.sweep(objs, { from, to, onFrame: (x) => { o.playX = x; this.scene.emit('play', o); } });
    this.playing = handle;
    handle.done.then(() => { if (this.playing === handle) { this.playing = null; o.playX = null; this.scene.emit('play', o); } });
    return handle.done;
  }

  stop() { if (this.playing) { this.playing.stop(); this.playing = null; } this.audio.stopAll(); for (const f of this.scene.functions) f.playX = null; }

  speed(dir, quiet = false) {
    const s = this.audio.s;
    s.sweepSeconds = Math.max(1, Math.min(16, s.sweepSeconds * (dir > 0 ? 1.4 : 1 / 1.4)));
    this.settings.onChange?.();
    return quiet ? '' : `Playback is now ${fmt(s.sweepSeconds, 1)} seconds from left to right.`;
  }

  /** Two or more graphs: where they cross, and which one is higher where. */
  compareText() {
    const fns = this.scene.functions;
    if (fns.length < 2) return 'There\'s only one graph. Add another with "also graph y equals 2 x", then say "compare".';
    const [f, g] = fns;
    const diff = (x) => f.fn(x) - g.fn(x);
    const a = analyze(diff, null, { xmin: f.view.xmin, xmax: f.view.xmax });
    const cross = a.points.filter((p) => p.kind === 'root').map((p) => p.x);
    const parts = [`${f.name} plays as ${WAVE_NAME[0]}, and ${g.name} as ${WAVE_NAME[1]}.`];
    if (cross.length) {
      parts.push(`They cross at x equals ${listNums(cross)}.`);
      const cuts = [f.view.xmin, ...cross, f.view.xmax];
      const segs = [];
      for (let i = 0; i < cuts.length - 1; i++) { const m = (cuts[i] + cuts[i + 1]) / 2; if (Number.isFinite(diff(m))) segs.push(`${i === 0 ? 'left of' : 'after'} x equals ${speakNum(i === 0 ? cuts[1] : cuts[i])}, ${diff(m) > 0 ? f.name : g.name} is higher`); }
      parts.push(`${cap(segs.join('; '))}.`);
    } else {
      const m = (f.view.xmin + f.view.xmax) / 2;
      parts.push(`They don't cross in this window. ${diff(m) > 0 ? f.name : g.name} stays higher the whole way.`);
    }
    return parts.join(' ');
  }

  compare() { const text = this.compareText(); if (this.scene.functions.length > 1) this.play({ all: true }); return text; }

  /* ================= changing ================= */
  transform(op) {
    const o = this.active;
    if (!o) return this.nothing();
    if (o.kind === 'shape') {
      if (op.type === 'stretch') return this.scale(op.k);
      return 'That change is for graphs. For shapes, try "make the base 6" or "scale it by 2".';
    }
    const after = this.scene.replace(o, transform(o, op));
    this.audio.earcon('select');
    return `Now ${after.name} of x equals ${after.speech}. ${describeChange(o, after)}`;
  }

  scale(k) {
    const o = this.active;
    if (!o) return this.nothing();
    if (o.kind === 'function') return this.transform({ type: 'stretch', k });
    const after = this.scene.replace(o, changeShape(o, { scale: k }));
    this.audio.earcon('select');
    return `Scaled by ${fmt(k)}. ${describeShapeChange(o, after)}`;
  }

  shapeChange(what, value) {
    const o = this.active;
    if (!o || o.kind !== 'shape') return 'Make a shape first, for example "draw a rectangle 4 by 6".';
    const after = this.scene.replace(o, changeShape(o, { what, value }));
    this.audio.earcon('select');
    return `Done. ${describeShapeChange(o, after)}`;
  }

  zoom(factor) {
    const o = this.active;
    if (!o || o.kind !== 'function') return this.nothing();
    const c = o.cursorX ?? (o.view.xmin + o.view.xmax) / 2, half = ((o.view.xmax - o.view.xmin) / 2) * factor;
    const v = this.scene.setView(o, { xmin: Math.floor(c - half), xmax: Math.ceil(c + half) });
    return `Now showing x from ${speakNum(v.view.xmin)} to ${speakNum(v.view.xmax)}.`;
  }

  view(xmin, xmax) { const o = this.active; if (!o || o.kind !== 'function') return this.nothing(); this.scene.setView(o, { xmin, xmax }); return `Now showing x from ${speakNum(xmin)} to ${speakNum(xmax)}.`; }

  remove(which) {
    const fns = this.scene.functions;
    const target = /^[fghpq]$/.test(which) ? this.scene.byName(which) : which === 'first' ? fns[0] : fns[fns.length - 1];
    if (!target || (fns.length < 2 && !/^[fghpq]$/.test(which))) return 'There\'s only one graph.';
    this.scene.remove(target);
    return `Removed ${target.name}.`;
  }

  select(name) {
    const o = name ? this.scene.byName(name) : this.scene.cycle(1);
    if (!o) return `There's no graph called ${name}.`;
    this.scene.select(o);
    this.audio.earcon('select');
    return o.kind === 'function' ? `Now on ${o.name}, ${o.speech}. ${this.pointText(o, o.cursorX ?? 0)}` : `Now on ${o.name}.`;
  }

  clearScene() { this.stop(); this.scene.clear(); return 'Cleared the graph.'; }

  nothing() { return 'There\'s nothing to explore yet. Say something like "graph y equals x squared", or "draw a right triangle with legs 3 and 4".'; }

  /* ================= keyboard ================= */
  /** Handle a key on the explorer. Returns true if it was used. */
  handleKey(e) {
    const o = this.active;
    const say = (t) => { if (t) this.announce(t); return true; };
    const k = e.key;
    if (k === 'Escape') { this.stop(); return say('Stopped.'); }
    if (!o) { if (['ArrowLeft', 'ArrowRight', ' ', 'Enter'].includes(k)) return say(this.nothing()); return false; }
    if (k === 'ArrowRight' || k === 'ArrowLeft') { this.stop(); return say(this.move(k === 'ArrowRight' ? 1 : -1, null, e.shiftKey)); }
    if (k === 'Home' || k === 'End') { this.stop(); return say(o.kind === 'shape' ? this.movePart(0) : this.edge(k === 'Home' ? -1 : 1)); }
    if (k === ']' || k === 'PageDown') { this.stop(); return say(this.feature('next')); }
    if (k === '[' || k === 'PageUp') { this.stop(); return say(this.feature('prev')); }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      if (this.scene.objects.length < 2) return say(o.kind === 'function' ? `Only one graph: ${o.name} equals ${o.speech}.` : `Only one shape: ${o.name}.`);
      const next = this.scene.cycle(k === 'ArrowDown' ? 1 : -1);
      return say(this.select(next.name));
    }
    if (k === ' ') {
      if (this.playing) { this.stop(); return say('Stopped.'); }
      this.play({ from: e.shiftKey && o.kind === 'function' ? o.cursorX : undefined });
      return say(o.kind === 'shape' ? '' : e.shiftKey ? 'Playing from the cursor.' : '');
    }
    if (k === 'Enter') return say(this.where());
    if (k === 'd' || k === 'D') return say(this.describe().join(' '));
    if (k === 'c' || k === 'C') return say(this.compare());
    if (k === '+' || k === '=') return say(this.speed(-1));
    if (k === '-' || k === '_') return say(this.speed(1));
    return false;
  }

  /** Run a parsed command (from commands.js). Returns what to say, or a promise of it. */
  run(cmd) {
    try {
      switch (cmd.type) {
        case 'graph': return this.graph(cmd.input, { keep: cmd.keep }).text;
        case 'shape': return this.addShape(cmd.spec).text;
        case 'play': this.play(cmd); return '';
        case 'stopSound': this.stop(); return 'Stopped the sound.';
        case 'compare': return this.compare();
        case 'where': return this.where();
        case 'goto': return this.goto(cmd.x);
        case 'move': return this.move(cmd.dir, cmd.by);
        case 'feature': return this.feature(cmd.which, cmd.nth);
        case 'info': return this.info(cmd.what, cmd.at);
        case 'describe': return this.describe().join(' ');
        case 'whySlope': return this.whySlope().join(' ');
        case 'measure': return this.measure(cmd.what, cmd.at);
        case 'transform': return this.transform(cmd.op);
        case 'scale': return this.scale(cmd.k);
        case 'shapeChange': return this.shapeChange(cmd.what, cmd.value);
        case 'zoom': return this.zoom(cmd.factor);
        case 'view': return this.view(cmd.xmin, cmd.xmax);
        case 'remove': return this.remove(cmd.which);
        case 'select': return this.select(cmd.name);
        case 'clearScene': return this.clearScene();
        default: return null;
      }
    } catch (err) {
      if (err instanceof MathError) { this.audio.earcon('error'); return err.message; }
      throw err;
    }
  }
}

const roundTo = (v, step) => { const r = Math.round(v / step) * step; return Math.abs(r) < 1e-12 ? 0 : Number(r.toFixed(10)); };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export { relationships };
