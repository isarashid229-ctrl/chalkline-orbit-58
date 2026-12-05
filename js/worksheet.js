// worksheet.js — turning a photo or scan of a worksheet into math that can be explored.
//
// Steps:
//   1. Text recognition (Tesseract.js) reads the page in the browser.
//   2. extractMath() looks through each line for equations to graph (y = …),
//      problems Chalkline can solve step by step, and shapes with measurements.
//   3. diagramCheck() measures how much ink on the page is NOT inside any
//      recognized word. A lot of ink outside the words usually means a picture,
//      graph, or diagram — which can't be read reliably from pixels, so the
//      student is told so plainly instead of being given a guess.

import { readExpression, speakable } from './math/expr.js';
import { parseMathCommand } from './math/commands.js';
import { problemFromText } from './curriculum.js';
import { getOcrWorker } from './ocr.js';

/** Fix common text-recognition slips in math: "x2" is usually x², "—" is minus. */
export function repairMath(line) {
  const notes = [];
  let t = line.replace(/[−–—]/g, '-').replace(/[×]/g, '*');
  if (/x[234]\b/.test(t)) { t = t.replace(/x([234])\b/g, 'x^$1'); notes.push('read "x2" as x squared'); }
  return { text: t, notes };
}

/** Find the math in recognized text. Returns a numbered list of items. */
export function extractMath(text) {
  const items = [];
  const seen = new Set();
  for (const rawLine of String(text).split(/\n+/)) {
    const raw = rawLine.trim();
    if (raw.length < 3) continue;
    const { text: repaired, notes } = repairMath(raw);
    const line = repaired.replace(/^\s*\(?[0-9a-z]{1,2}[.)]\s+/i, ''); // drop item numbers like "3." or "b)"
    // Equations to graph: y = …, f(x) = …
    const eq = line.match(/\b([yfgh]\s*(?:\(\s*x\s*\))?)\s*=\s*([^=;]+?)\s*$/i);
    if (eq) {
      try {
        const r = readExpression(eq[2]);
        if (!seen.has(r.text)) { seen.add(r.text); items.push({ kind: 'equation', expr: r.text, speech: r.speech, source: raw, notes }); }
        continue;
      } catch { /* not an equation we can read; keep looking */ }
    }
    const problem = problemFromText(line);
    if (problem) { items.push({ kind: 'problem', problem, source: raw, speech: speakable(problem.prompt), notes }); continue; }
    const cmd = parseMathCommand(line);
    if (cmd?.type === 'shape' && !cmd.defaulted) { items.push({ kind: 'shape', spec: cmd.spec, source: raw, speech: raw, notes }); continue; }
    if (/\d/.test(line) && /[=+\-*/^<>]|\b(solve|find|graph|evaluate|simplify)\b/i.test(line)) items.push({ kind: 'text', text: raw, speech: speakable(line), notes });
  }
  return items.slice(0, 20);
}

/** Lines that point at a picture ("use the diagram below", "in the figure"). */
const FIGURE_WORDS = /\b(diagram|figure|picture|shown (below|above|here|at right|at left)|graph (below|above|shown)|the image)\b/i;
export function figureReferences(text) {
  return String(text).split(/\n+/).map((l) => l.trim()).filter((l) => l.length > 3 && FIGURE_WORDS.test(l));
}

/**
 * How much of the page's ink lies outside recognized words (0–1).
 * Above about a third, the page very likely has a picture or diagram.
 */
export function diagramCheck(canvas, words) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const px = ctx.getImageData(0, 0, w, h).data;
  const inWord = new Uint8Array(w * h);
  for (const wd of words) {
    const b = wd.bbox; if (!b) continue;
    for (let y = Math.max(0, b.y0 - 4); y < Math.min(h, b.y1 + 4); y++) inWord.fill(1, y * w + Math.max(0, b.x0 - 4), y * w + Math.min(w, b.x1 + 4));
  }
  let ink = 0, outside = 0;
  for (let i = 0, j = 0; i < px.length; i += 16, j += 4) { // every 4th pixel is plenty
    const dark = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 < 110;
    if (dark) { ink++; if (!inWord[j]) outside++; }
  }
  const share = ink ? outside / ink : 0;
  return { share, likelyDiagram: share > 0.35 && outside / (px.length / 16) > 0.004 };
}

/** Collect every word box from a Tesseract result, whatever its shape. */
function wordsOf(data) {
  if (data.words?.length) return data.words;
  const out = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) out.push(...(l.words || []));
  return out;
}

/** Read an uploaded file (image or .txt). Returns { items, figureRefs, diagram, lowConfidence, text }. */
export async function readWorksheet(file) {
  if (/^text\//.test(file.type) || /\.txt$/i.test(file.name)) {
    const text = await file.text();
    return { text, items: extractMath(text), figureRefs: figureReferences(text), diagram: null, lowConfidence: false };
  }
  if (!/^image\//.test(file.type)) throw new Error('Please upload a photo or scan (PNG or JPG) or a text file. PDFs aren\'t supported yet.');
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, 2000 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k); canvas.height = Math.round(bitmap.height * k);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
  const words = wordsOf(data);
  const diagram = words.length ? diagramCheck(canvas, words) : { share: 1, likelyDiagram: true };
  const lowConfidence = (data.confidence ?? 100) < 60;
  return { text: data.text || '', items: extractMath(data.text || ''), figureRefs: figureReferences(data.text || ''), diagram, lowConfidence };
}
