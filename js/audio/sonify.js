// sonify.js — GraphSense's audio engine: hearing the shape of a graph.
//
// Mapping (all adjustable in Accessibility settings):
//   height (y)    → pitch. Higher y = higher note. The scale is logarithmic,
//                   because ears hear equal pitch STEPS as equal frequency RATIOS.
//                   freq = fmin · (fmax / fmin)^t, where t = (y - ymin) / (ymax - ymin)
//   position (x)  → stereo position: left edge of the graph = left ear.
//   features      → short, distinct sounds ("earcons"), so they can be told apart:
//                   root = wooden tick · y-intercept = bell · minimum = dipping "bloop"
//                   maximum = rising "bloop" · asymptote/jump/hole = low buzz
//                   undefined = silence · edge of graph = soft thud
//   above/below the window → the tone is muffled, so a student knows the
//                   graph has left the visible area.
//
// Built only on the browser's Web Audio API. Nothing here is a recording;
// every sound is synthesized live.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const DEFAULT_AUDIO = { fmin: 200, fmax: 1000, volume: 0.6, sweepSeconds: 4, stereo: true, stereoWidth: 0.9, cues: true };

/** Height → frequency (Hz). Also reports if the point is outside the window. */
export function pitchFor(y, ymin, ymax, fmin = DEFAULT_AUDIO.fmin, fmax = DEFAULT_AUDIO.fmax) {
  if (!Number.isFinite(y)) return { freq: null, clip: null };
  const t = (y - ymin) / (ymax - ymin || 1);
  const clip = t > 1 ? 'above' : t < 0 ? 'below' : null;
  return { freq: fmin * Math.pow(fmax / fmin, clamp(t, 0, 1)), clip };
}

/** Horizontal position → stereo pan (-1 left … +1 right). */
export function panFor(x, xmin, xmax, width = DEFAULT_AUDIO.stereoWidth, stereo = true) {
  if (!stereo) return 0;
  return clamp(((x - xmin) / (xmax - xmin || 1)) * 2 - 1, -1, 1) * width;
}

/**
 * Plan a left-to-right sweep without touching any audio hardware (so it can be tested).
 * Returns frames [{t, x, freq, pan, on, clip}] and cues [{t, x, kind}], t in seconds.
 */
export function planSweep(obj, s = DEFAULT_AUDIO, { from = obj.view.xmin, to = obj.view.xmax, frames = 240 } = {}) {
  const { ymin, ymax, xmin, xmax } = obj.view;
  const dur = s.sweepSeconds * ((to - from) / (xmax - xmin || 1));
  const out = [];
  for (let i = 0; i <= frames; i++) {
    const x = from + ((to - from) * i) / frames;
    const y = obj.fn(x);
    const { freq, clip } = pitchFor(y, ymin, ymax, s.fmin, s.fmax);
    out.push({ t: (dur * i) / frames, x, freq, pan: panFor(x, xmin, xmax, s.stereoWidth, s.stereo), on: freq !== null, clip });
  }
  const lo = Math.min(from, to), hi = Math.max(from, to);
  const cues = obj.analysis.points
    .filter((p) => p.x >= lo && p.x <= hi)
    .map((p) => ({ t: (dur * (p.x - from)) / (to - from), x: p.x, kind: p.kind }));
  return { frames: out, cues, duration: dur };
}

const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];

export class AudioEngine {
  constructor(settings = { ...DEFAULT_AUDIO }) {
    this.s = settings;
    this.ctx = null;
    this.active = new Set();
    this.onCue = null; // (kind) => void, used by haptics
  }

  get supported() { return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext); }

  /** Audio can only start after a click or key press, so create it lazily. */
  ensure() {
    if (!this.supported) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      // The compressor keeps overlapping sounds from clipping. Volume comes after it,
      // so moving the volume slider changes the loudness you actually hear.
      this.mix = this.ctx.createDynamicsCompressor();
      this.mix.connect(this.master).connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.master.gain.value = this.s.volume;
    return this.ctx;
  }

  setVolume(v) { this.s.volume = v; if (this.master) this.master.gain.value = v; }

  stopAll() {
    for (const h of [...this.active]) h.stop();
    this.active.clear();
  }

  /** A short note. */
  tone({ freq, pan = 0, dur = 0.14, type = 'sine', gain = 0.35, at = 0, muffled = false, glideTo }) {
    const ctx = this.ensure();
    if (!ctx || !freq) return;
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator(), g = ctx.createGain(), p = this.panner(pan), f = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    f.type = 'lowpass'; f.frequency.value = muffled ? 500 : 12000;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(f).connect(g).connect(p).connect(this.mix);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
    this.collect?.push(osc);
    return osc;
  }

  panner(pan) {
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); return p; }
    return this.ctx.createGain(); // very old browsers: mono
  }

  /** The distinct sound for each kind of feature. */
  cue(kind, pan = 0, at = 0) {
    if (!this.s.cues) return;
    const T = (o) => this.tone({ pan, at, ...o });
    switch (kind) {
      case 'root': T({ freq: 1900, type: 'square', dur: 0.05, gain: 0.18 }); T({ freq: 950, type: 'triangle', dur: 0.06, gain: 0.2 }); break;
      case 'y-intercept': T({ freq: 1320, dur: 0.45, gain: 0.22 }); T({ freq: 1980, dur: 0.35, gain: 0.12 }); break;
      case 'min': T({ freq: 700, glideTo: 420, dur: 0.12, gain: 0.25 }); this.tone({ pan, at: at + 0.12, freq: 420, glideTo: 700, dur: 0.12, gain: 0.25 }); break;
      case 'max': T({ freq: 420, glideTo: 700, dur: 0.12, gain: 0.25 }); this.tone({ pan, at: at + 0.12, freq: 700, glideTo: 420, dur: 0.12, gain: 0.25 }); break;
      case 'asymptote': case 'jump': case 'hole': T({ freq: 90, type: 'sawtooth', dur: 0.22, gain: 0.3, muffled: true }); break;
      case 'edge': T({ freq: 75, dur: 0.12, gain: 0.5 }); break;
      case 'undefined': T({ freq: 60, type: 'triangle', dur: 0.1, gain: 0.25, muffled: true }); break;
      case 'vertex': T({ freq: 880, type: 'triangle', dur: 0.18, gain: 0.28 }); break;
      default: break;
    }
    if (this.onCue) { const id = setTimeout(() => this.onCue(kind), at * 1000); this.timers?.push(id); }
  }

  /** Little sounds that confirm actions, for students who can't see the screen. */
  earcon(name) {
    const seq = {
      'listen-on': [[523, 0], [784, 0.09]], 'listen-off': [[784, 0], [523, 0.09]],
      correct: [[523, 0], [659, 0.08], [784, 0.16]], wrong: [[392, 0], [330, 0.14]],
      created: [[880, 0], [1175, 0.07]], select: [[660, 0]], error: [[220, 0], [196, 0.12]],
    }[name];
    if (seq) for (const [freq, at] of seq) this.tone({ freq, at, dur: 0.16, gain: 0.22, type: name === 'error' || name === 'wrong' ? 'triangle' : 'sine' });
  }

  /** One point on a graph, as heard while stepping with the arrow keys. */
  point(obj, x, waveIndex = 0) {
    const { xmin, xmax, ymin, ymax } = obj.view;
    const y = obj.fn(x);
    const pan = panFor(x, xmin, xmax, this.s.stereoWidth, this.s.stereo);
    const { freq, clip } = pitchFor(y, ymin, ymax, this.s.fmin, this.s.fmax);
    if (freq === null) return this.cue('undefined', pan);
    this.tone({ freq, pan, dur: 0.16, type: WAVES[waveIndex % WAVES.length], gain: waveIndex ? 0.18 : 0.32, muffled: !!clip });
  }

  /** A spot in space (for shapes): bbox gives the pitch and pan scale. */
  spot(p, bbox, { dur = 0.16, glideTo } = {}) {
    const pad = (bbox.ymax - bbox.ymin) * 0.1 || 1;
    const f = (q) => pitchFor(q.y, bbox.ymin - pad, bbox.ymax + pad, this.s.fmin, this.s.fmax).freq;
    this.tone({ freq: f(p), glideTo: glideTo ? f(glideTo) : undefined, dur, pan: panFor(p.x, bbox.xmin, bbox.xmax, this.s.stereoWidth, this.s.stereo), type: 'triangle' });
  }

  /**
   * Play graphs as continuous sound from `from` to `to`.
   * Several graphs play together, each with its own timbre (sine, triangle, …)
   * so they can be compared by ear. onFrame(x) lets the screen follow along.
   */
  sweep(objs, { from, to, onFrame } = {}) {
    const ctx = this.ensure();
    if (!ctx) return { stop() {}, done: Promise.resolve('unsupported') };
    this.stopAll();
    const lead = objs[0];
    from = from ?? lead.view.xmin; to = to ?? lead.view.xmax;
    const t0 = ctx.currentTime + 0.08;
    const nodes = [], timers = [];
    let duration = 0;
    objs.forEach((obj, k) => {
      const plan = planSweep(obj, this.s, { from, to });
      duration = Math.max(duration, plan.duration);
      const osc = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = this.panner(0);
      osc.type = WAVES[k % WAVES.length];
      f.type = 'lowpass';
      const level = (objs.length > 1 ? 0.22 : 0.32) * (k ? 0.8 : 1);
      g.gain.setValueAtTime(0.0001, t0);
      let lastFreq = plan.frames.find((fr) => fr.on)?.freq || this.s.fmin;
      for (const fr of plan.frames) {
        const at = t0 + fr.t;
        if (fr.on) {
          osc.frequency.linearRampToValueAtTime(fr.freq, at);
          lastFreq = fr.freq;
        } else osc.frequency.linearRampToValueAtTime(lastFreq, at);
        g.gain.linearRampToValueAtTime(fr.on ? level : 0.0001, at);
        f.frequency.linearRampToValueAtTime(fr.clip ? 500 : 12000, at);
        if (p.pan) p.pan.linearRampToValueAtTime(fr.pan, at);
      }
      g.gain.linearRampToValueAtTime(0.0001, t0 + plan.duration + 0.05);
      osc.connect(f).connect(g).connect(p).connect(this.mix);
      osc.start(t0); osc.stop(t0 + plan.duration + 0.1);
      nodes.push(osc);
      if (k === 0) {
        this.collect = nodes; this.timers = timers; // so stop() also silences scheduled feature sounds
        for (const c of plan.cues) this.cue(c.kind, panFor(c.x, obj.view.xmin, obj.view.xmax, this.s.stereoWidth, this.s.stereo), 0.08 + c.t);
        this.collect = null; this.timers = null;
      }
    });

    let raf = 0, stopped = false, resolveDone;
    const done = new Promise((r) => { resolveDone = r; });
    const startMs = performance.now() + 80;
    const tick = () => {
      if (stopped) return;
      const el = (performance.now() - startMs) / 1000;
      if (el >= duration) { finish('done'); return; }
      if (el >= 0) onFrame?.(from + ((to - from) * el) / duration);
      raf = requestAnimationFrame(tick);
    };
    const handle = {
      stop: () => {
        if (stopped) return;
        for (const n of nodes) { try { n.stop(); } catch { /* already stopped */ } }
        timers.forEach(clearTimeout);
        finish('stopped');
      },
      done,
    };
    const finish = (why) => { stopped = true; cancelAnimationFrame(raf); this.active.delete(handle); resolveDone(why); };
    this.active.add(handle);
    raf = requestAnimationFrame(tick);
    return handle;
  }
}
