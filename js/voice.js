// voice.js
// Two-way voice: listens with the browser's built-in speech recognition and
// talks back with speech synthesis. Everything runs inside the browser.

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export class Voice {
  constructor({ onFinal, onInterim, onState }) {
    this.onFinal = onFinal;
    this.onInterim = onInterim || (() => {});
    this.onState = onState || (() => {});
    this.listening = false;   // learner wants the mic on
    this.speaking = false;
    this.muted = false;       // tutor voice muted (captions still show)
    this.rate = 1;
    this.bargeIn = false;     // keep listening while the tutor talks (headphones)
    this.voice = null;
    this.rec = null;
    this.speakToken = 0;
    if ('speechSynthesis' in window) {
      const choose = () => { this.voice = this.pickVoice(); };
      choose();
      speechSynthesis.addEventListener?.('voiceschanged', choose);
    }
  }

  get canListen() { return !!Recognition; }
  get canSpeak() { return 'speechSynthesis' in window; }

  voices() { return this.canSpeak ? speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')) : []; }

  pickVoice() {
    const list = this.voices();
    const prefs = [/natural/i, /samantha/i, /google us english/i, /aria/i, /jenny/i, /zira/i, /karen/i, /daniel/i];
    for (const re of prefs) { const v = list.find((x) => re.test(x.name)); if (v) return v; }
    return list.find((v) => v.lang === 'en-US') || list[0] || null;
  }

  setVoiceByName(name) { this.voice = this.voices().find((v) => v.name === name) || this.voice; }

  /* ----- listening ----- */
  start() {
    if (!Recognition) return false;
    this.listening = true;
    this.ensureRecognizer();
    this.resume();
    this.onState('listening');
    return true;
  }

  stop() {
    this.listening = false;
    try { this.rec?.stop(); } catch { /* already stopped */ }
    this.onState('off');
  }

  ensureRecognizer() {
    if (this.rec) return;
    const rec = new Recognition();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const text = r[0].transcript.trim();
          if (text) this.onFinal(text);
        } else interim += r[0].transcript;
      }
      if (interim) {
        this.onInterim(interim);
        if (this.speaking && this.bargeIn) this.cancelSpeech(); // learner interrupted
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { this.listening = false; this.onState('denied'); }
    };
    rec.onend = () => {
      this.running = false;
      // Browsers end recognition after silence; restart it while the learner wants the mic on.
      if (this.listening && (!this.speaking || this.bargeIn)) setTimeout(() => this.resume(), 250);
    };
    this.rec = rec;
  }

  resume() {
    if (!this.listening || this.running || !this.rec) return;
    try { this.rec.start(); this.running = true; } catch { /* start() throws if already running */ }
  }

  pause() {
    if (this.running && !this.bargeIn) { try { this.rec.stop(); } catch { /* ignore */ } }
  }

  /* ----- speaking ----- */
  cancelSpeech() {
    this.speakToken++;
    if (this.canSpeak) speechSynthesis.cancel();
    this.speaking = false;
    this.onState(this.listening ? 'listening' : 'off');
    this.resume();
  }

  /** Speak text sentence by sentence (avoids long-utterance cut-offs). Resolves when finished or interrupted. */
  async speak(text) {
    if (!this.canSpeak || this.muted || !text) return;
    const token = ++this.speakToken;
    speechSynthesis.cancel();
    this.speaking = true;
    this.pause();
    this.onState('speaking');
    const sentences = text.match(/[^.!?]+[.!?]*/g) || [text];
    for (const s of sentences) {
      if (token !== this.speakToken) return;
      await new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(s.trim());
        if (this.voice) u.voice = this.voice;
        u.rate = this.rate;
        u.pitch = 1;
        // Safety net: some browsers occasionally never fire onend.
        const guard = setTimeout(resolve, 2500 + s.length * 110 / this.rate);
        u.onend = u.onerror = () => { clearTimeout(guard); resolve(); };
        speechSynthesis.speak(u);
      });
    }
    if (token !== this.speakToken) return;
    this.speaking = false;
    this.onState(this.listening ? 'listening' : 'off');
    this.resume();
  }
}
