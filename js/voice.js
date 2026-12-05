// voice.js
// Real-time, two-way conversation.
//
// Listening: the browser's speech recognition runs continuously, even while the
// tutor is talking, so the learner can cut in at any moment. A microphone level
// meter (voice activity detection) drives the animations and helps decide when
// the learner has finished speaking.
//
// Telling people apart from noise:
//   - Sound with no recognizable words (a cough, a door, typing) is ignored.
//   - Words that match what the tutor itself just said are its own voice
//     coming back through the speakers (echo), and are ignored.
//   - Short acknowledgments ("yeah", "mm-hmm", "okay") while the tutor talks
//     are treated as backchannel: the tutor keeps going.
//   - "Wait", "hold on", or two or more real words is a genuine interruption:
//     speech stops immediately and the tutor listens.
//
// Speaking: text is split into natural phrases with short pauses, slight
// changes in pitch and pace (questions rise, short asides are quicker), and
// word-by-word progress events for live captions.

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const BACKCHANNEL = /^(yeah|yes|yep|yup|uh ?huh|mm+ ?hmm+|mhm+|hmm+|okay|ok|right|sure|cool|nice|got it|i see|alright|all right|true|exactly|makes sense|oh|ah|wow|okay okay|yeah yeah|right right|uh|um)$/;
const HOLD = /^(wait|hold on|hang on|stop|sorry|excuse me|hey|actually|no wait|one sec(ond)?|pause|um+ wait|quiet|be quiet|shh+)\b/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s) => (normalize(s) ? normalize(s).split(' ') : []);

export class Voice {
  /**
   * handlers: onFinal(text, {interrupted}), onInterim(text), onState(state),
   * onLevel(0..1), onInterrupt(text), onBackchannel(text), onWord(charIndex), onError(kind)
   */
  constructor(handlers = {}) {
    this.h = handlers;
    this.state = 'off';
    this.listening = false;
    this.speaking = false;
    this.muted = false;
    this.rate = 1;
    this.allowInterruptions = true;
    this.voice = null;
    this.rec = null;
    this.recRunning = false;
    this.speakToken = 0;
    this.spokenText = '';          // full text currently being spoken
    this.spokenIndex = 0;          // character the tutor has reached
    this.recentSpeech = [];        // [{text, until}] for echo filtering
    this.lastSpeechEnd = 0;
    this.interruptedThisTurn = false;
    this.earlyText = '';
    this.earlyTimer = null;
    this.lastInterim = '';
    this.level = 0;
    this.noiseFloor = 0.006;
    this.vadActive = false;
    this.vadLastLoud = 0;
    if (this.canSpeak) {
      const choose = () => { if (!this.userPickedVoice) this.voice = this.pickVoice(); };
      choose();
      speechSynthesis.addEventListener?.('voiceschanged', choose);
    }
  }

  get canListen() { return !!Recognition; }
  get canSpeak() { return 'speechSynthesis' in window; }

  setState(s) { if (this.state !== s) { this.state = s; this.h.onState?.(s); } }
  idleState() { return this.listening ? 'listening' : 'off'; }

  /* ================= voices ================= */
  voices() { return this.canSpeak ? speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')) : []; }

  pickVoice() {
    const list = this.voices();
    // Prefer the most natural-sounding voices each platform offers.
    const prefs = [/\(premium\)/i, /\(enhanced\)/i, /natural/i, /neural/i, /^ava\b/i, /^zoe\b/i, /^allison/i, /^samantha/i,
      /google us english/i, /^aria/i, /^jenny/i, /^evan/i, /^nathan/i, /google uk english female/i, /^karen/i, /^daniel/i];
    for (const re of prefs) { const v = list.find((x) => re.test(x.name) && x.lang.startsWith('en')); if (v) return v; }
    return list.find((v) => v.lang === 'en-US') || list[0] || null;
  }

  setVoiceByName(name) { const v = this.voices().find((x) => x.name === name); if (v) { this.voice = v; this.userPickedVoice = true; } }

  /* ================= microphone ================= */
  /** Turn listening on. Resolves to true, or to false after reporting why (onError). */
  async start() {
    if (!Recognition) { this.h.onError?.('unsupported'); return false; }
    if (!window.isSecureContext) { this.h.onError?.('insecure'); return false; }
    if (!navigator.mediaDevices?.getUserMedia) { this.h.onError?.('nomic'); return false; }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices?.();
      if (devices && devices.length && !devices.some((d) => d.kind === 'audioinput')) { this.h.onError?.('nomic'); return false; }
    } catch { /* not fatal */ }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (err) {
      const kind = { NotFoundError: 'nomic', OverconstrainedError: 'nomic', NotAllowedError: 'denied', SecurityError: 'denied', NotReadableError: 'busy', AbortError: 'busy' }[err.name] || 'nomic';
      this.h.onError?.(kind);
      return false;
    }
    this.stream.getAudioTracks()[0]?.addEventListener('ended', () => { this.h.onError?.('lost'); this.stop(); });
    this.startMeter();
    this.listening = true;
    this.ensureRecognizer();
    this.resumeRecognition();
    this.setState(this.speaking ? 'speaking' : 'listening');
    return true;
  }

  stop() {
    this.listening = false;
    clearTimeout(this.earlyTimer);
    try { this.rec?.abort(); } catch { /* already stopped */ }
    this.recRunning = false;
    clearInterval(this.meterTimer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.audioCtx?.close().catch(() => {});
    this.audioCtx = null;
    this.level = 0;
    this.h.onLevel?.(0);
    this.setState(this.speaking ? 'speaking' : 'off');
  }

  /** Microphone level meter + voice activity detection with an adaptive noise floor. */
  startMeter() {
    try {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = this.audioCtx.createMediaStreamSource(this.stream);
      const an = this.audioCtx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      this.meterTimer = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const threshold = Math.max(this.noiseFloor * 3, 0.012);
        const now = performance.now();
        if (rms > threshold) { this.vadLastLoud = now; this.vadActive = true; }
        else {
          if (now - this.vadLastLoud > 280) this.vadActive = false;
          this.noiseFloor = Math.max(0.002, this.noiseFloor * 0.98 + rms * 0.02); // learn the room's background level
        }
        const lvl = Math.min(1, Math.max(0, (rms - this.noiseFloor) / 0.12));
        this.level = this.level * 0.6 + lvl * 0.4;
        this.h.onLevel?.(this.level);
      }, 40);
    } catch { /* metering is optional */ }
  }

  /* ================= recognition ================= */
  ensureRecognizer() {
    if (this.rec) return;
    const rec = new Recognition();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => this.onResult(e);
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { this.h.onError?.('denied'); this.stop(); }
      else if (e.error === 'audio-capture') { this.h.onError?.('nomic'); this.stop(); }
      else if (e.error === 'network') this.h.onError?.('network');
    };
    rec.onend = () => {
      this.recRunning = false;
      // Browsers end recognition after a stretch of silence; restart right away while the mic is on.
      if (this.listening && (this.allowInterruptions || !this.speaking)) setTimeout(() => this.resumeRecognition(), 120);
    };
    this.rec = rec;
  }

  resumeRecognition() {
    if (!this.listening || this.recRunning || !this.rec) return;
    try { this.rec.start(); this.recRunning = true; } catch { /* already running */ }
  }

  /** Is this text just the tutor's own voice coming back through the speakers? */
  isEcho(text) {
    const now = Date.now();
    this.recentSpeech = this.recentSpeech.filter((r) => r.until > now);
    if (!this.recentSpeech.length) return false;
    const heard = words(text);
    if (!heard.length) return true;
    const said = words(this.recentSpeech.map((r) => r.text).join(' '));
    if (heard.length === 1) return said.includes(heard[0]) && !HOLD.test(heard[0]);
    const grams = new Set();
    for (let i = 0; i < said.length - 1; i++) grams.add(`${said[i]} ${said[i + 1]}`);
    let hits = 0;
    for (let i = 0; i < heard.length - 1; i++) if (grams.has(`${heard[i]} ${heard[i + 1]}`)) hits++;
    return hits / (heard.length - 1) >= 0.5;
  }

  /** Words in the heard text that the tutor didn't just say. */
  ownWords(text) {
    if (!this.recentSpeech.length) return normalize(text);
    const said = new Set(words(this.recentSpeech.map((r) => r.text).join(' ')));
    return words(text).filter((w) => !said.has(w) || HOLD.test(w)).join(' ');
  }

  get tutorTalking() { return this.speaking || Date.now() - this.lastSpeechEnd < 900; }

  onResult(e) {
    let interim = '';
    const finals = [];
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      const t = r[0].transcript.trim();
      if (!t) continue;
      if (r.isFinal) finals.push(t); else interim += `${t} `;
    }
    interim = interim.trim();

    if (interim) {
      if (this.tutorTalking) {
        if (this.isEcho(interim)) return;
        const own = this.ownWords(interim);
        if (!own) return;
        if (BACKCHANNEL.test(own)) return;                     // "mm-hmm" — keep talking
        if (this.speaking && (HOLD.test(own) || own.split(' ').length >= 2)) this.interrupt(interim);
        else if (!this.speaking) this.showHearing(interim);
      } else {
        this.showHearing(interim);
      }
    }

    for (const t of finals) this.handleFinal(t);
  }

  showHearing(text) {
    this.setState('hearing');
    this.h.onInterim?.(text);
    // Low-latency end of turn: if the words stop changing and the room goes quiet,
    // answer without waiting for the browser's slower final result.
    if (text !== this.lastInterim) {
      this.lastInterim = text;
      clearTimeout(this.earlyTimer);
      this.earlyTimer = setTimeout(() => this.maybeFinishEarly(text), 650);
    }
  }

  maybeFinishEarly(text) {
    if (text !== this.lastInterim || !this.listening) return;
    if (this.vadActive) { this.earlyTimer = setTimeout(() => this.maybeFinishEarly(text), 200); return; }
    this.earlyText = text;
    this.lastInterim = '';
    this.deliver(text);
  }

  handleFinal(text) {
    clearTimeout(this.earlyTimer);
    this.lastInterim = '';
    if (this.tutorTalking && !this.interruptedThisTurn) {
      if (this.isEcho(text)) return;
      const own = this.ownWords(text);
      if (!own) return;
      if (BACKCHANNEL.test(own)) {
        // "Yeah" mid-sentence is just listening along; "yeah" to a question the tutor is finishing is an answer.
        const isAnswer = this.h.onBackchannel?.(text) === true;
        if (this.speaking && !isAnswer) return;
        if (this.speaking) this.interrupt(text);
      } else if (this.speaking) this.interrupt(text);
    }
    // Skip the browser's final result if we already answered its early version.
    if (this.earlyText) {
      const a = words(this.earlyText), b = words(text);
      const overlap = b.filter((w) => a.includes(w)).length / Math.max(1, b.length);
      const early = this.earlyText;
      this.earlyText = '';
      if (overlap >= 0.7) return;
      if (normalize(text).startsWith(normalize(early))) text = text.slice(early.length).trim();
      if (!text) return;
    }
    this.deliver(text);
  }

  deliver(text) {
    const interrupted = this.interruptedThisTurn;
    this.interruptedThisTurn = false;
    this.setState('thinking');
    this.h.onFinal?.(text, { interrupted });
  }

  /** The learner cut in: stop talking now, mid-word, and listen. */
  interrupt(text) {
    if (!this.speaking || !this.allowInterruptions) return;
    this.cancelSpeech();
    this.interruptedThisTurn = true;
    this.setState('hearing');
    this.h.onInterrupt?.(text);
    this.h.onInterim?.(text);
  }

  /* ================= speaking ================= */
  cancelSpeech() {
    this.speakToken++;
    if (this.canSpeak) speechSynthesis.cancel();
    if (this.speaking) this.lastSpeechEnd = Date.now();
    this.speaking = false;
    if (this.state === 'speaking') this.setState(this.idleState());
  }

  /** Break text into natural phrases with their own pause, pitch, and pace. */
  phrase(text) {
    const out = [];
    const sentences = text.replace(/\s+/g, ' ').match(/[^.!?…]+(?:[.!?…]+["')\]]*|$)/g) || [text];
    for (let s of sentences) {
      s = s.trim();
      if (!s) continue;
      const isQ = /\?["')\]]*$/.test(s), isEx = /!["')\]]*$/.test(s);
      const parts = s.length > 120 ? s.split(/(?<=[,;:—])\s+/) : [s];
      parts.forEach((p, i) => {
        const last = i === parts.length - 1;
        const short = p.length < 28;
        out.push({
          text: p,
          pitch: (last && isQ ? 1.07 : last && isEx ? 1.06 : 1) + (Math.random() - 0.5) * 0.04,
          rate: (short ? 1.05 : 1) * (0.97 + Math.random() * 0.06),
          pause: last ? (isQ ? 300 : 170 + Math.random() * 110) : 70,
        });
      });
    }
    return out;
  }

  /**
   * A short status update (a coordinate, "Stopped."), spoken right away.
   * It replaces whatever is being said, so arrow-key exploring always feels instant.
   */
  announce(text) {
    if (!text || !this.canSpeak || this.muted) return;
    this.cancelSpeech();
    const u = new SpeechSynthesisUtterance(text);
    if (this.voice) u.voice = this.voice;
    u.rate = Math.min(2, this.rate * 1.15);
    this.recentSpeech.push({ text, until: Date.now() + 8000 });
    speechSynthesis.speak(u);
  }

  /** Speak text. Resolves to 'done', 'interrupted', or 'muted'. */
  async speak(text) {
    if (!text) return 'done';
    if (!this.canSpeak || this.muted) return 'muted';
    const token = ++this.speakToken;
    speechSynthesis.cancel();
    this.speaking = true;
    this.interruptedThisTurn = false;
    this.spokenText = text;
    this.spokenIndex = 0;
    this.recentSpeech.push({ text, until: Date.now() + 60_000 });
    if (this.listening && !this.allowInterruptions && this.recRunning) { try { this.rec.stop(); } catch { /* ignore */ } }
    this.setState('speaking');

    let cursor = 0;
    for (const p of this.phrase(text)) {
      if (token !== this.speakToken) return 'interrupted';
      const offset = text.indexOf(p.text, cursor);
      const base = offset >= 0 ? offset : cursor;
      cursor = base + p.text.length;
      await new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(p.text);
        if (this.voice) u.voice = this.voice;
        u.rate = Math.min(2, this.rate * p.rate);
        u.pitch = p.pitch;
        u.onboundary = (ev) => { if (token === this.speakToken && ev.name === 'word') { this.spokenIndex = base + ev.charIndex; this.h.onWord?.(this.spokenIndex); } };
        const guard = setTimeout(resolve, 2500 + (p.text.length * 95) / this.rate); // some browsers never fire onend
        u.onend = u.onerror = () => { clearTimeout(guard); resolve(); };
        speechSynthesis.speak(u);
      });
      if (token !== this.speakToken) return 'interrupted';
      this.spokenIndex = cursor;
      this.h.onWord?.(cursor);
      await sleep(p.pause / this.rate);
    }
    if (token !== this.speakToken) return 'interrupted';
    this.speaking = false;
    this.lastSpeechEnd = Date.now();
    // Keep the tutor's words in the echo filter a little longer for late recognition results.
    this.recentSpeech = this.recentSpeech.map((r) => ({ ...r, until: Math.min(r.until, Date.now() + 6000) }));
    this.setState(this.idleState());
    if (this.listening) this.resumeRecognition();
    return 'done';
  }
}
