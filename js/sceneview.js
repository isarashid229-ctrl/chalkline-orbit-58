// sceneview.js — draws the shared Scene (graphs and shapes) on the whiteboard.
//
// This is the visual half of GraphSense. It reads the same objects the audio
// and speech use, so what a sighted teacher sees always matches what a blind
// student hears. Redrawn in full on every change (it's fast: a few thousand
// line segments), which keeps it simple and impossible to get out of sync.
// Large mode (for low vision) uses thicker lines and bigger labels.

import { fmt } from './math/expr.js';

const VW = 1000, VH = 625;
const PLOT = { left: 70, right: 970, top: 92, bottom: 575 };
const FEATURE_COLOR = { root: '#dc2626', 'y-intercept': '#059669', min: '#7c3aed', max: '#7c3aed', hole: '#ea580c', jump: '#ea580c' };

/** A "nice" tick spacing (1, 2, or 5 × a power of ten) giving about `target` ticks. */
export function niceStep(span, target = 10) {
  const raw = span / target, mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
}

export function drawScene(board, scene, { large = false, contrast = false } = {}) {
  const c = board.ctx;
  board.halt();
  board.paper();
  board.sceneShown = true;
  const k = large ? 1.6 : 1;
  const ink = contrast ? '#000' : '#1f2937';
  const objs = scene.objects;
  if (!objs.length) { board.sceneShown = false; return; }
  const active = scene.active;
  c.save();
  if (active.kind === 'shape') drawShape(c, active, k, ink);
  else drawGraphs(c, scene.functions, active, k, ink, contrast);
  c.restore();
}

/* ------------------------------ graphs ------------------------------ */
function drawGraphs(c, fns, active, k, ink, contrast) {
  const v = active.view;
  const X = (x) => PLOT.left + ((x - v.xmin) / (v.xmax - v.xmin)) * (PLOT.right - PLOT.left);
  const Y = (y) => PLOT.bottom - ((y - v.ymin) / (v.ymax - v.ymin)) * (PLOT.bottom - PLOT.top);

  // Title: every equation in its own color.
  c.font = `600 ${Math.round(24 * Math.min(k, 1.3))}px 'Atkinson Hyperlegible', system-ui, sans-serif`;
  let tx = 36;
  for (const f of fns) {
    const label = `${f.name}(x) = ${f.text}`;
    c.fillStyle = f.color;
    c.fillText(label, tx, 50);
    if (f.id === active.id) { c.fillRect(tx, 58, c.measureText(label).width, 3); }
    tx += c.measureText(label).width + 36;
  }

  // Grid, axes, tick labels.
  const sx = niceStep(v.xmax - v.xmin, 12), sy = niceStep(v.ymax - v.ymin, 8);
  c.lineWidth = 1;
  c.strokeStyle = contrast ? 'rgba(0,0,0,0.25)' : 'rgba(31,41,55,0.10)';
  c.fillStyle = contrast ? '#000' : '#6b7280';
  c.font = `${Math.round(15 * k)}px 'Atkinson Hyperlegible', system-ui, sans-serif`;
  for (let x = Math.ceil(v.xmin / sx) * sx; x <= v.xmax + 1e-9; x += sx) {
    c.beginPath(); c.moveTo(X(x), PLOT.top); c.lineTo(X(x), PLOT.bottom); c.stroke();
    if (Math.abs(x) > 1e-9) c.fillText(fmt(x), X(x) - 6, Math.min(PLOT.bottom + 20 * k, Math.max(PLOT.top + 16, Y(0) + 18 * k)));
  }
  for (let y = Math.ceil(v.ymin / sy) * sy; y <= v.ymax + 1e-9; y += sy) {
    c.beginPath(); c.moveTo(PLOT.left, Y(y)); c.lineTo(PLOT.right, Y(y)); c.stroke();
    if (Math.abs(y) > 1e-9) c.fillText(fmt(y), Math.max(4, Math.min(PLOT.right - 40, X(0) - 34 * k)), Y(y) + 5);
  }
  c.strokeStyle = ink; c.lineWidth = 2 * k;
  if (v.ymin <= 0 && v.ymax >= 0) { c.beginPath(); c.moveTo(PLOT.left, Y(0)); c.lineTo(PLOT.right, Y(0)); c.stroke(); }
  if (v.xmin <= 0 && v.xmax >= 0) { c.beginPath(); c.moveTo(X(0), PLOT.top); c.lineTo(X(0), PLOT.bottom); c.stroke(); }

  // Curves, clipped to the plot, broken at gaps and asymptotes.
  c.save();
  c.beginPath(); c.rect(PLOT.left, PLOT.top, PLOT.right - PLOT.left, PLOT.bottom - PLOT.top); c.clip();
  for (const f of fns) {
    c.strokeStyle = f.color; c.lineWidth = (f.id === active.id ? 4 : 3) * k; c.lineJoin = 'round';
    const asym = f.analysis.points.filter((p) => p.kind === 'asymptote' || p.kind === 'jump').map((p) => p.x);
    c.beginPath();
    let pen = false, prevX = null;
    const n = 900;
    for (let i = 0; i <= n; i++) {
      const x = v.xmin + ((v.xmax - v.xmin) * i) / n, y = f.fn(x);
      const crossesBreak = prevX !== null && asym.some((a) => a > prevX && a <= x);
      if (!Number.isFinite(y) || crossesBreak) { pen = false; prevX = x; continue; }
      const py = Math.max(-2000, Math.min(2600, Y(y)));
      if (pen) c.lineTo(X(x), py); else c.moveTo(X(x), py);
      pen = true; prevX = x;
    }
    c.stroke();
    // Asymptotes: dashed vertical lines.
    c.setLineDash([8, 8]); c.lineWidth = 2 * k; c.strokeStyle = '#ea580c';
    for (const a of asym) { c.beginPath(); c.moveTo(X(a), PLOT.top); c.lineTo(X(a), PLOT.bottom); c.stroke(); }
    c.setLineDash([]);
  }
  // Feature markers for the active graph.
  for (const p of active.analysis.points) {
    if (p.kind === 'asymptote' || !Number.isFinite(p.y)) continue;
    c.fillStyle = FEATURE_COLOR[p.kind] || '#111827';
    c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.arc(X(p.x), Y(p.y), 7 * k, 0, Math.PI * 2);
    if (p.kind === 'hole') { c.fillStyle = '#fdfcf7'; c.fill(); c.strokeStyle = '#ea580c'; c.lineWidth = 3; c.stroke(); } else { c.fill(); c.stroke(); }
  }
  // Playback marker.
  if (Number.isFinite(active.playX)) {
    const y = active.fn(active.playX);
    c.fillStyle = '#ea580c';
    if (Number.isFinite(y)) { c.beginPath(); c.arc(X(active.playX), Y(Math.max(v.ymin, Math.min(v.ymax, y))), 10 * k, 0, Math.PI * 2); c.fill(); }
  }
  c.restore();

  // Cursor: dashed guide, dot, and a coordinate label.
  const cx = active.cursorX;
  if (Number.isFinite(cx)) {
    const y = active.fn(cx);
    c.strokeStyle = 'rgba(234,88,12,0.7)'; c.lineWidth = 2 * k; c.setLineDash([5, 6]);
    c.beginPath(); c.moveTo(X(cx), PLOT.top); c.lineTo(X(cx), PLOT.bottom); c.stroke(); c.setLineDash([]);
    const label = Number.isFinite(y) ? `(${fmt(cx)}, ${fmt(y)})` : `x = ${fmt(cx)}: undefined`;
    if (Number.isFinite(y) && y >= v.ymin && y <= v.ymax) {
      c.fillStyle = '#ea580c'; c.strokeStyle = '#fff'; c.lineWidth = 3;
      c.beginPath(); c.arc(X(cx), Y(y), 9 * k, 0, Math.PI * 2); c.fill(); c.stroke();
    }
    c.font = `700 ${Math.round(20 * k)}px 'Atkinson Hyperlegible', system-ui, sans-serif`;
    const w = c.measureText(label).width + 20, h = 32 * k;
    const lx = Math.min(PLOT.right - w, Math.max(PLOT.left, X(cx) + 14));
    const ly = Number.isFinite(y) ? Math.min(PLOT.bottom - h, Math.max(PLOT.top, Y(Math.max(v.ymin, Math.min(v.ymax, y))) - h - 14)) : PLOT.top;
    c.fillStyle = contrast ? '#000' : 'rgba(17,24,39,0.88)';
    c.beginPath(); c.roundRect(lx, ly, w, h, 8); c.fill();
    c.fillStyle = contrast ? '#ffeb3b' : '#fff';
    c.fillText(label, lx + 10, ly + h * 0.7);
  }
}

/* ------------------------------ shapes ------------------------------ */
function drawShape(c, s, k, ink) {
  const b = s.bbox, pad = 1.2;
  const w = b.xmax - b.xmin || 1, h = b.ymax - b.ymin || 1;
  const scale = Math.min((PLOT.right - PLOT.left) / (w + 2 * pad), (PLOT.bottom - PLOT.top) / (h + 2 * pad));
  const ox = PLOT.left + ((PLOT.right - PLOT.left) - w * scale) / 2 - b.xmin * scale;
  const oy = PLOT.bottom - ((PLOT.bottom - PLOT.top) - h * scale) / 2 + b.ymin * scale;
  const P = (p) => [ox + p.x * scale, oy - p.y * scale];

  c.font = `600 ${Math.round(24 * Math.min(k, 1.3))}px 'Atkinson Hyperlegible', system-ui, sans-serif`;
  c.fillStyle = ink;
  c.fillText(`${cap(s.classification.split(':')[0].replace(/^an? /, ''))} · perimeter ${fmt(s.perimeter)} · area ${fmt(s.area)}`, 36, 50);

  // Unit grid.
  c.strokeStyle = 'rgba(31,41,55,0.08)'; c.lineWidth = 1;
  const step = niceStep(Math.max(w, h) + 2 * pad, 12);
  for (let x = Math.floor((b.xmin - pad) / step) * step; x <= b.xmax + pad; x += step) { const [px] = P({ x, y: 0 }); c.beginPath(); c.moveTo(px, PLOT.top); c.lineTo(px, PLOT.bottom); c.stroke(); }
  for (let y = Math.floor((b.ymin - pad) / step) * step; y <= b.ymax + pad; y += step) { const [, py] = P({ x: 0, y }); c.beginPath(); c.moveTo(PLOT.left, py); c.lineTo(PLOT.right, py); c.stroke(); }

  const focus = s.parts[s.cursor];
  if (s.type === 'circle') {
    const [cx, cy] = P(s.vertices[0]);
    c.strokeStyle = '#2563eb'; c.lineWidth = 4 * k;
    c.beginPath(); c.arc(cx, cy, s.r * scale, 0, Math.PI * 2); c.stroke();
    c.setLineDash([6, 6]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + s.r * scale, cy); c.stroke(); c.setLineDash([]);
    c.fillStyle = ink; c.font = `${Math.round(20 * k)}px 'Atkinson Hyperlegible', sans-serif`;
    c.fillText(`r = ${fmt(s.r)}`, cx + (s.r * scale) / 2 - 20, cy - 10);
    s.vertices.forEach((v, i) => dot(c, P(v), i === focus.index, k));
    return;
  }
  // Sides.
  s.edges.forEach((e, i) => {
    const on = focus.type === 'edge' && focus.index === i;
    const [x1, y1] = P(e.from), [x2, y2] = P(e.to);
    c.strokeStyle = on ? '#ea580c' : '#2563eb'; c.lineWidth = (on ? 7 : 4) * k;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    // Length label, pushed outward from the shape's center.
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const [cx, cy] = centroid(s.vertices.map(P));
    const dx = mx - cx, dy = my - cy, L = Math.hypot(dx, dy) || 1;
    c.fillStyle = on ? '#ea580c' : ink; c.font = `${on ? 700 : 500} ${Math.round(19 * k)}px 'Atkinson Hyperlegible', sans-serif`;
    const t = fmt(e.length);
    c.fillText(t, mx + (dx / L) * 26 * k - c.measureText(t).width / 2, my + (dy / L) * 26 * k + 6);
  });
  // Vertices with labels and angles.
  s.vertices.forEach((v, i) => {
    const on = focus.type === 'vertex' && focus.index === i;
    const p = P(v);
    dot(c, p, on, k);
    const [cx, cy] = centroid(s.vertices.map(P));
    const dx = p[0] - cx, dy = p[1] - cy, L = Math.hypot(dx, dy) || 1;
    c.fillStyle = on ? '#ea580c' : ink; c.font = `700 ${Math.round(22 * k)}px 'Atkinson Hyperlegible', sans-serif`;
    c.fillText(v.label, p[0] + (dx / L) * 24 * k - 7, p[1] + (dy / L) * 24 * k + 8);
    c.font = `${Math.round(15 * k)}px 'Atkinson Hyperlegible', sans-serif`; c.fillStyle = '#7c3aed';
    c.fillText(`${fmt(v.angle, 1)}°`, p[0] - (dx / L) * 44 * k - 14, p[1] - (dy / L) * 44 * k + 5);
  });
}

function dot(c, [x, y], on, k) {
  c.fillStyle = on ? '#ea580c' : '#111827'; c.strokeStyle = '#fff'; c.lineWidth = 3;
  c.beginPath(); c.arc(x, y, (on ? 11 : 7) * k, 0, Math.PI * 2); c.fill(); c.stroke();
}
const centroid = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export { VW, VH };
