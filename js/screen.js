// screen.js
// Watches the screen the learner chooses to share.
// - Activity: compares small grayscale frames to notice when the learner is
//   working, and when they've been stuck on the same screen for a while.
// - Reading: optional text recognition (Tesseract.js, loaded only when
//   switched on) so the tutor can notice the topic or a problem on screen.
// Frames never leave the device.

const OCR_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

export class ScreenWatcher {
  constructor(video, { onActivity, onIdle, onText, onStop, onOcrState }) {
    this.video = video;
    this.cb = { onActivity, onIdle, onText, onStop, onOcrState };
    this.stream = null;
    this.small = document.createElement('canvas');
    this.small.width = 64; this.small.height = 36;
    this.prev = null;
    this.lastChange = Date.now();
    this.idleFired = false;
    this.idleMs = 75_000;
    this.ocrEnabled = true;
    this.ocrWorker = null;
    this.ocrBusy = false;
    this.changedSinceOcr = true;
    this.lastOcr = 0;
  }

  get active() { return !!this.stream; }
  get supported() { return !!navigator.mediaDevices?.getDisplayMedia; }

  async start() {
    this.stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
    this.video.srcObject = this.stream;
    await this.video.play().catch(() => {});
    this.stream.getVideoTracks()[0].addEventListener('ended', () => this.stop());
    this.lastChange = Date.now();
    this.timer = setInterval(() => this.tick(), 1500);
  }

  stop() {
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.prev = null;
    this.cb.onStop?.();
  }

  /** Full-size copy of the current frame. */
  snapshot(maxW = 1600) {
    const v = this.video;
    if (!v.videoWidth) return null;
    const k = Math.min(1, maxW / v.videoWidth);
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c;
  }

  tick() {
    const v = this.video;
    if (!v.videoWidth) return;
    const ctx = this.small.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(v, 0, 0, 64, 36);
    const px = ctx.getImageData(0, 0, 64, 36).data;
    const gray = new Uint8ClampedArray(64 * 36);
    for (let i = 0; i < gray.length; i++) gray[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) | 0;
    if (this.prev) {
      let changed = 0;
      for (let i = 0; i < gray.length; i++) if (Math.abs(gray[i] - this.prev[i]) > 18) changed++;
      const level = changed / gray.length;
      this.cb.onActivity?.(level);
      if (level > 0.004) { this.lastChange = Date.now(); this.idleFired = false; this.changedSinceOcr = true; }
      else if (!this.idleFired && Date.now() - this.lastChange > this.idleMs) { this.idleFired = true; this.cb.onIdle?.(); }
    }
    this.prev = gray;
    if (this.ocrEnabled && this.changedSinceOcr && Date.now() - this.lastOcr > 7000 && Date.now() - this.lastChange > 1200) this.read();
  }

  async loadOcr() {
    if (this.ocrWorker) return this.ocrWorker;
    this.cb.onOcrState?.('loading');
    if (!window.Tesseract) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = OCR_SRC; s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    this.ocrWorker = await window.Tesseract.createWorker('eng');
    this.cb.onOcrState?.('ready');
    return this.ocrWorker;
  }

  /** Read the text currently on screen. Returns the text (also sent to onText). */
  async read(force = false) {
    if (this.ocrBusy || !this.active) return '';
    this.ocrBusy = true;
    this.lastOcr = Date.now();
    this.changedSinceOcr = false;
    try {
      const worker = await this.loadOcr();
      const frame = this.snapshot(1400);
      if (!frame) return '';
      const { data } = await worker.recognize(frame);
      const text = (data.text || '').trim();
      this.cb.onText?.(text, force);
      return text;
    } catch (err) {
      console.warn('Screen reading unavailable:', err);
      this.cb.onOcrState?.('error');
      return '';
    } finally {
      this.ocrBusy = false;
    }
  }
}
