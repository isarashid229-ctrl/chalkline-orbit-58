// whiteboard.js
// A shared whiteboard. The tutor draws on it with animated "handwriting",
// and the learner can draw on it too with pen, highlighter, and eraser.
// All drawing uses a virtual 1000 × 625 coordinate space so lessons look the
// same on any screen size.

const VW = 1000, VH = 625, SCALE = 2;
const COLORS = { ink: '#1f2937', blue: '#2563eb', red: '#dc2626', green: '#059669', gray: '#9ca3af', purple: '#7c3aed', orange: '#ea580c' };
const HAND = '"Caveat", "Comic Sans MS", "Segoe Print", cursive';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Whiteboard {
  constructor(canvas, penEl) {
    this.canvas = canvas;
    this.pen = penEl;
    canvas.width = VW * SCALE;
    canvas.height = VH * SCALE;
    this.ctx = canvas.getContext('2d');
    this.ctx.scale(SCALE, SCALE);
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.generation = 0;
    this.speed = 1;
    this.cursorY = 60;
    this.graph = null;
    this.undoStack = [];
    this.tool = 'pen';
    this.userColor = COLORS.ink;
    this.paper();
    this.bindPointer();
  }

  /* ----- helpers ----- */
  color(c) { return COLORS[c] || c || COLORS.ink; }
  get reduced() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('reduce-motion'); }
  delay(ms) { return this.reduced ? Promise.resolve() : sleep(ms / this.speed); }
  alive(gen) { return gen === this.generation; }

  paper() {
    const c = this.ctx;
    c.save();
    c.fillStyle = '#fdfcf7';
    c.fillRect(0, 0, VW, VH);
    c.strokeStyle = 'rgba(37,99,235,0.06)';
    c.lineWidth = 1;
    for (let y = 40; y < VH; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(VW, y); c.stroke(); }
    c.restore();
  }

  movePen(x, y, show = true) {
    if (!this.pen) return;
    this.pen.style.left = `${(x / VW) * 100}%`;
    this.pen.style.top = `${(y / VH) * 100}%`;
    this.pen.classList.toggle('visible', show);
  }

  /* ----- tutor drawing API ----- */
  clear() {
    this.generation++;
    this.sceneShown = false;
    this.graph = null;
    this.cursorY = 60;
    this.paper();
    this.movePen(0, 0, false);
  }

  /** Stop any animation in progress without erasing the board. */
  halt() { this.generation++; this.movePen(0, 0, false); }

  /** Run a list of drawing operations in order, with animation. */
  async run(ops) {
    const gen = this.generation;
    for (const op of ops) {
      if (!this.alive(gen)) return;
      const fn = this[`op_${op.t}`];
      if (fn) await fn.call(this, op, gen);
    }
    this.movePen(0, 0, false);
  }

  async animateText(text, x, y, size, color, font = HAND, gen) {
    const c = this.ctx;
    c.save();
    c.font = `${size}px ${font}`;
    c.fillStyle = this.color(color);
    c.textBaseline = 'alphabetic';
    let cx = x;
    for (const ch of text) {
      if (!this.alive(gen)) break;
      c.fillText(ch, cx, y);
      cx += c.measureText(ch).width;
      this.movePen(cx, y - size * 0.3);
      if (ch !== ' ') await this.delay(28);
    }
    c.restore();
    return cx;
  }

  async op_title(op, gen) {
    const c = this.ctx; c.save(); c.font = `46px ${HAND}`;
    const size = c.measureText(op.text).width > VW - 80 ? 36 : 46; c.restore();
    const end = await this.animateText(op.text, 40, 70, size, op.color || 'ink', HAND, gen);
    await this.op_line({ x1: 40, y1: 84, x2: Math.min(end, VW - 40), y2: 84, color: 'blue', width: 3 }, gen);
    this.cursorY = 120;
  }

  op_write(op, gen) { return this.animateText(op.text, op.x, op.y, op.size || 32, op.color, op.mono ? 'ui-monospace, Menlo, monospace' : HAND, gen); }

  async op_line(op, gen) {
    const c = this.ctx, steps = 18;
    c.save();
    c.strokeStyle = this.color(op.color);
    c.lineWidth = op.width || 3;
    let px = op.x1, py = op.y1;
    for (let i = 1; i <= steps; i++) {
      if (!this.alive(gen)) break;
      const x = op.x1 + ((op.x2 - op.x1) * i) / steps, y = op.y1 + ((op.y2 - op.y1) * i) / steps;
      c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke();
      px = x; py = y;
      this.movePen(x, y);
      await this.delay(12);
    }
    c.restore();
  }

  async op_arrow(op, gen) {
    await this.op_line(op, gen);
    if (!this.alive(gen)) return;
    const c = this.ctx, ang = Math.atan2(op.y2 - op.y1, op.x2 - op.x1), L = 14;
    c.save();
    c.strokeStyle = this.color(op.color);
    c.lineWidth = op.width || 3;
    c.beginPath();
    c.moveTo(op.x2 - L * Math.cos(ang - 0.45), op.y2 - L * Math.sin(ang - 0.45));
    c.lineTo(op.x2, op.y2);
    c.lineTo(op.x2 - L * Math.cos(ang + 0.45), op.y2 - L * Math.sin(ang + 0.45));
    c.stroke();
    c.restore();
  }

  op_underline(op, gen) { return this.op_line({ x1: op.x, y1: op.y, x2: op.x + op.w, y2: op.y, color: op.color || 'blue', width: 3 }, gen); }

  async op_circle(op, gen) {
    const c = this.ctx, steps = 30;
    c.save();
    c.strokeStyle = this.color(op.color || 'orange');
    c.lineWidth = 3;
    const rx = op.r * 1.5, ry = op.r * 0.75;
    for (let i = 0; i < steps; i++) {
      if (!this.alive(gen)) break;
      const a0 = -Math.PI / 2 + (i / steps) * Math.PI * 2.1, a1 = -Math.PI / 2 + ((i + 1) / steps) * Math.PI * 2.1;
      c.beginPath();
      c.ellipse(op.x, op.y, rx, ry, -0.05, a0, a1);
      c.stroke();
      this.movePen(op.x + rx * Math.cos(a1), op.y + ry * Math.sin(a1));
      await this.delay(10);
    }
    c.restore();
  }

  async op_frac(op, gen) {
    const s = op.size || 48, c = this.ctx;
    await this.animateText(String(op.n), op.x + 6, op.y - s * 0.25, s, op.color, HAND, gen);
    await this.op_line({ x1: op.x, y1: op.y, x2: op.x + s * 0.9, y2: op.y, color: op.color, width: 3 }, gen);
    await this.animateText(String(op.d), op.x + 6, op.y + s * 0.85, s, op.color, HAND, gen);
    return c;
  }

  async op_bar(op, gen) {
    const c = this.ctx, pw = op.w / op.parts;
    for (let i = 0; i < op.parts; i++) {
      if (!this.alive(gen)) return;
      c.save();
      if (i < op.filled) { c.fillStyle = 'rgba(37,99,235,0.35)'; c.fillRect(op.x + i * pw, op.y, pw, op.h); }
      c.strokeStyle = COLORS.ink; c.lineWidth = 2.5;
      c.strokeRect(op.x + i * pw, op.y, pw, op.h);
      c.restore();
      this.movePen(op.x + (i + 1) * pw, op.y + op.h);
      await this.delay(150);
    }
  }

  async op_cells(op, gen) {
    const size = op.size || 34, w = size * 2.1, c = this.ctx;
    for (let i = 0; i < op.values.length; i++) {
      if (!this.alive(gen)) return;
      const x = op.x + i * w;
      c.save(); c.strokeStyle = 'rgba(31,41,55,0.35)'; c.lineWidth = 2; c.strokeRect(x, op.y - size, w - 6, size * 1.35); c.restore();
      await this.animateText(op.values[i], x + w / 2 - size * 0.3, op.y + 2, size, op.color, HAND, gen);
    }
  }

  async op_code(op, gen) {
    const c = this.ctx, lh = 34, w = 400, h = op.lines.length * lh + 24;
    c.save(); c.fillStyle = '#1e293b'; c.beginPath(); c.roundRect(op.x, op.y, w, h, 10); c.fill(); c.restore();
    for (let i = 0; i < op.lines.length; i++) {
      await this.animateText(op.lines[i], op.x + 18, op.y + 36 + i * lh, 21, '#e2e8f0', 'ui-monospace, Menlo, Consolas, monospace', gen);
    }
  }

  async op_tri(op, gen) {
    const { x, y, w, h } = op;
    await this.op_line({ x1: x, y1: y, x2: x + w, y2: y }, gen);
    await this.op_line({ x1: x + w, y1: y, x2: x + w, y2: y - h }, gen);
    await this.op_line({ x1: x + w, y1: y - h, x2: x, y2: y, color: 'blue' }, gen);
    const c = this.ctx; c.save(); c.strokeStyle = COLORS.ink; c.lineWidth = 2; c.strokeRect(x + w - 22, y - 22, 22, 22); c.restore();
    const [a, b, hyp] = op.labels || [];
    if (b) await this.animateText(b, x + w / 2 - 30, y + 36, 30, 'ink', HAND, gen);
    if (a) await this.animateText(a, x + w + 14, y - h / 2, 30, 'ink', HAND, gen);
    if (hyp) await this.animateText(hyp, x + w / 2 - 110, y - h / 2 - 34, 30, 'blue', HAND, gen);
  }

  /* ----- auto-flow text: blocks stack downward and start a fresh page when full ----- */
  wrap(text, size, maxW, font = HAND) {
    const c = this.ctx; c.save(); c.font = `${size}px ${font}`;
    const lines = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const w of para.split(' ')) {
        const test = line ? `${line} ${w}` : w;
        if (c.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
      }
      lines.push(line);
    }
    c.restore();
    return lines;
  }

  async ensureRoom(h) {
    if ((this.cursorY ?? 60) + h > VH - 20) {
      await this.delay(500); // brief beat, then turn to a fresh page
      this.paper(); this.graph = null; this.cursorY = 50;
    }
    return null;
  }

  async flowLines(lines, x, size, color, gen, lh = 1.25, font = HAND) {
    for (const line of lines) {
      const fresh = await this.ensureRoom(size * lh);
      if (fresh !== null) gen = fresh;
      if (!this.alive(gen)) return gen;
      this.cursorY += size * lh;
      await this.animateText(line, x, this.cursorY, size, color, font, gen);
    }
    return gen;
  }

  async op_para(op, gen) {
    const size = op.size || (op.text.length > 260 ? 24 : op.text.length > 140 ? 27 : 30);
    const x = op.x ?? 50;
    const lines = this.wrap(op.text, size, op.w || VW - x - 40);
    gen = await this.flowLines(lines, x, size, op.color, gen);
    this.cursorY += op.gap ?? 10;
  }

  async op_formula(op, gen) {
    const size = op.size || 42;
    const lines = this.wrap(op.text, size, VW - 120);
    gen = await this.flowLines(lines, op.x ?? 70, size, op.color || 'ink', gen, 1.3);
    if (op.box && this.alive(gen)) {
      const c = this.ctx; c.save(); c.font = `${size}px ${HAND}`; const w = c.measureText(lines[lines.length - 1]).width; c.restore();
      await this.op_circle({ x: (op.x ?? 70) + w / 2, y: this.cursorY - size * 0.35, r: Math.max(40, w / 2.6), color: op.box === true ? 'orange' : op.box }, gen);
    }
    this.cursorY += 8;
  }

  async op_bullets(op, gen) {
    const size = op.size || 28;
    for (const item of op.items) {
      const lines = this.wrap(item, size, VW - 140);
      const fresh = await this.ensureRoom(size * 1.3 * lines.length);
      if (fresh !== null) gen = fresh;
      if (!this.alive(gen)) return;
      const c = this.ctx; c.save(); c.fillStyle = this.color(op.color || 'blue');
      c.beginPath(); c.arc(68, this.cursorY + size * 1.3 - size * 0.3, 5, 0, Math.PI * 2); c.fill(); c.restore();
      gen = await this.flowLines(lines, 86, size, op.textColor, gen, 1.3);
      this.cursorY += 4;
    }
    this.cursorY += 8;
  }

  /** A question with lettered choices. highlight = index of the correct choice to mark. */
  async op_qa(op, gen) {
    const qSize = op.question.length > 300 ? 23 : op.question.length > 160 ? 26 : 30;
    gen = await this.flowLines(this.wrap(op.question, qSize, VW - 100), 50, qSize, 'ink', gen);
    this.cursorY += 10;
    const cSize = op.choices.some((ch) => ch.length > 60) ? 24 : 28;
    for (let i = 0; i < op.choices.length; i++) {
      const letter = 'ABCD'[i];
      const good = op.highlight === i, bad = op.wrong === i;
      const lines = this.wrap(`${letter})  ${op.choices[i]}`, cSize, VW - 160);
      gen = await this.flowLines(lines, 80, cSize, good ? 'green' : bad ? 'red' : 'ink', gen, 1.3);
      if (good && this.alive(gen)) await this.animateText('✓', 40, this.cursorY, cSize + 6, 'green', HAND, gen);
    }
    this.cursorY += 10;
  }

  op_space(op) { this.cursorY += op.h || 20; }

  /* graphs: axes set up a coordinate system that later ops draw into */
  g(gx, gy) { const G = this.graph; return [G.x + ((gx - G.min) / (G.max - G.min)) * G.w, G.y + G.h - ((gy - G.min) / (G.max - G.min)) * G.h]; }

  async op_axes(op, gen) {
    this.graph = op;
    const c = this.ctx;
    c.save(); c.strokeStyle = 'rgba(31,41,55,0.12)'; c.lineWidth = 1;
    for (let v = Math.ceil(op.min); v <= op.max; v++) {
      const [gx] = this.g(v, 0), [, gy] = this.g(0, v);
      c.beginPath(); c.moveTo(gx, op.y); c.lineTo(gx, op.y + op.h); c.stroke();
      c.beginPath(); c.moveTo(op.x, gy); c.lineTo(op.x + op.w, gy); c.stroke();
    }
    c.restore();
    const [x0, y0] = this.g(0, 0);
    await this.op_arrow({ x1: op.x, y1: y0, x2: op.x + op.w, y2: y0, width: 2 }, gen);
    await this.op_arrow({ x1: x0, y1: op.y + op.h, x2: x0, y2: op.y, width: 2 }, gen);
  }

  async op_plot(op, gen) {
    if (!this.graph) return;
    const fn = { 'x=>2*x': (x) => 2 * x, 'x=>x*x+5*x+6': (x) => x * x + 5 * x + 6 }[op.fn] || op.fnRef;
    if (!fn) return;
    const G = this.graph, c = this.ctx, steps = 60;
    c.save(); c.strokeStyle = this.color(op.color || 'blue'); c.lineWidth = 3;
    c.beginPath(); c.rect(G.x, G.y, G.w, G.h); c.clip();
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      if (!this.alive(gen)) break;
      const gx = G.min + ((G.max - G.min) * i) / steps, [px, py] = this.g(gx, fn(gx));
      if (prev) { c.beginPath(); c.moveTo(prev[0], prev[1]); c.lineTo(px, py); c.stroke(); }
      prev = [px, py];
      if (py > G.y && py < G.y + G.h) this.movePen(px, py);
      await this.delay(10);
    }
    c.restore();
  }

  async op_point(op, gen) {
    if (!this.graph || !this.alive(gen)) return;
    const [x, y] = this.g(op.gx, op.gy), c = this.ctx;
    c.save(); c.fillStyle = this.color(op.color || 'red'); c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill(); c.restore();
    this.movePen(x, y);
    if (op.label) await this.animateText(op.label, x + 12, y - 10, 24, 'ink', HAND, gen);
    else await this.delay(150);
  }

  async op_gline(op, gen) { const [x1, y1] = this.g(op.x1, op.y1), [x2, y2] = this.g(op.x2, op.y2); await this.op_line({ x1, y1, x2, y2, color: op.color, width: 4 }, gen); }
  async op_glabel(op, gen) { const [x, y] = this.g(op.gx, op.gy); await this.animateText(op.text, x, y, 24, op.color, HAND, gen); }

  /** Paste a snapshot of the learner's screen onto the board so it can be marked up. */
  pasteImage(source) {
    this.clear();
    const sw = source.width, sh = source.height, k = Math.min((VW - 40) / sw, (VH - 40) / sh);
    const w = sw * k, h = sh * k;
    this.ctx.drawImage(source, (VW - w) / 2, (VH - h) / 2, w, h);
  }

  /* ----- learner drawing ----- */
  setTool(tool) { this.tool = tool; }
  setUserColor(c) { this.userColor = c; }

  pushUndo() {
    this.undoStack.push(this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height));
    if (this.undoStack.length > 15) this.undoStack.shift();
  }

  undo() {
    const img = this.undoStack.pop();
    if (img) this.ctx.putImageData(img, 0, 0);
  }

  bindPointer() {
    const cv = this.canvas;
    let drawing = false, last = null;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * VW, ((e.clientY - r.top) / r.height) * VH]; };
    cv.addEventListener('pointerdown', (e) => {
      if (this.tool === 'none') return;
      drawing = true; last = pos(e); this.pushUndo(); cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = pos(e), c = this.ctx;
      c.save();
      if (this.tool === 'eraser') { c.strokeStyle = '#fdfcf7'; c.lineWidth = 26; }
      else if (this.tool === 'highlighter') { c.globalAlpha = 0.25; c.strokeStyle = '#facc15'; c.lineWidth = 22; c.lineCap = 'butt'; }
      else { c.strokeStyle = this.userColor; c.lineWidth = 3.5; }
      c.beginPath(); c.moveTo(last[0], last[1]); c.lineTo(p[0], p[1]); c.stroke();
      c.restore();
      last = p;
    });
    const end = () => { drawing = false; };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }

  toPNG() { return this.canvas.toDataURL('image/png'); }
}
