// geometry.js — shapes as structured data that can be explored without sight.
//
// A shape is a list of labeled vertices with exact coordinates. From those we
// compute side lengths (distance formula), interior angles (dot product),
// area (shoelace formula), perimeter, and classification. Exploring a shape
// means stepping around its "parts" in order: vertex A, side AB, vertex B, …

import { fmt, speakNum, MathError } from './expr.js';

let nextId = 1;
const LABELS = 'ABCDEFGHIJKL';
const dist = (p, q) => Math.hypot(q.x - p.x, q.y - p.y);
const r2 = (v) => Math.round(v * 100) / 100;
const deg = (rad) => (rad * 180) / Math.PI;

/* ------------------------------------------------------------------ */
/* Building shapes                                                       */
/* ------------------------------------------------------------------ */

export function makeShape(spec) {
  switch (spec.type) {
    case 'triangle': {
      if (spec.points) return polygon('triangle', spec.points, spec);
      const [ab, bc, ca] = spec.sides;
      if (![ab, bc, ca].every((s) => s > 0)) throw new MathError('Every side needs a positive length.');
      const big = Math.max(ab, bc, ca);
      if (big >= ab + bc + ca - big - 1e-9) throw new MathError(`Sides ${fmt(ab)}, ${fmt(bc)}, and ${fmt(ca)} can't make a triangle: the two shorter sides must add up to more than the longest side.`);
      const cx = (ab * ab + ca * ca - bc * bc) / (2 * ab);
      const cy = Math.sqrt(Math.max(0, ca * ca - cx * cx));
      return polygon('triangle', [[0, 0], [ab, 0], [cx, cy]], { ...spec, sides: [ab, bc, ca] });
    }
    case 'right triangle': {
      const [p, q] = spec.legs;
      if (!(p > 0 && q > 0)) throw new MathError('Both legs need a positive length.');
      return polygon('triangle', [[0, 0], [p, 0], [p, q]], spec);
    }
    case 'rectangle': {
      const { w, h } = spec;
      if (!(w > 0 && h > 0)) throw new MathError('The width and height need to be positive.');
      return polygon(w === h ? 'square' : 'rectangle', [[0, 0], [w, 0], [w, h], [0, h]], spec);
    }
    case 'square': return makeShape({ ...spec, type: 'rectangle', w: spec.side, h: spec.side });
    case 'polygon': {
      const { n, side } = spec;
      if (!(n >= 3 && n <= 12)) throw new MathError('I can make regular polygons with 3 to 12 sides.');
      if (!(side > 0)) throw new MathError('The side length needs to be positive.');
      const R = side / (2 * Math.sin(Math.PI / n));
      const start = -Math.PI / 2 - Math.PI / n; // flat base along the bottom
      const pts = Array.from({ length: n }, (_, i) => [R * Math.cos(start + (i * 2 * Math.PI) / n), R * Math.sin(start + (i * 2 * Math.PI) / n)]);
      const minY = Math.min(...pts.map((p) => p[1])), minX = Math.min(...pts.map((p) => p[0]));
      return polygon(POLY_NAMES[n] || `${n}-sided polygon`, pts.map(([x, y]) => [x - minX, y - minY]), { ...spec, regular: true });
    }
    case 'circle': return circle(spec.r);
    default: throw new MathError("I can make triangles, right triangles, rectangles, squares, regular polygons, and circles.");
  }
}

const POLY_NAMES = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon', 9: 'nonagon', 10: 'decagon', 12: 'dodecagon' };

function polygon(type, pts, spec) {
  const vertices = pts.map(([x, y], i) => ({ label: LABELS[i], x: cleanNum(x), y: cleanNum(y) }));
  const n = vertices.length;
  const edges = vertices.map((p, i) => {
    const q = vertices[(i + 1) % n];
    return { label: p.label + q.label, from: p, to: q, length: cleanNum(dist(p, q)) };
  });
  // Interior angle at each vertex from the two edge vectors (dot product).
  const angles = vertices.map((p, i) => {
    const a = vertices[(i - 1 + n) % n], b = vertices[(i + 1) % n];
    const v1 = [a.x - p.x, a.y - p.y], v2 = [b.x - p.x, b.y - p.y];
    const c = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2));
    return cleanNum(deg(Math.acos(Math.max(-1, Math.min(1, c)))));
  });
  vertices.forEach((v, i) => { v.angle = angles[i]; });
  // Shoelace formula for area.
  let twice = 0;
  for (let i = 0; i < n; i++) { const p = vertices[i], q = vertices[(i + 1) % n]; twice += p.x * q.y - q.x * p.y; }
  const area = cleanNum(Math.abs(twice) / 2);
  const perimeter = cleanNum(edges.reduce((s, e) => s + e.length, 0));
  const shape = {
    id: `sh${nextId++}`, kind: 'shape', type, spec, vertices, edges,
    name: `${type} ${vertices.map((v) => v.label).join('')}`,
    area, perimeter, classification: classify(type, edges, angles),
  };
  shape.parts = vertices.flatMap((v, i) => [{ type: 'vertex', index: i }, { type: 'edge', index: i }]);
  shape.bbox = bbox(vertices.map((v) => [v.x, v.y]));
  return shape;
}

function circle(r) {
  if (!(r > 0)) throw new MathError('The radius needs to be positive.');
  const pts = [['center', 0, 0], ['top', 0, r], ['right', r, 0], ['bottom', 0, -r], ['left', -r, 0]];
  const shape = {
    id: `sh${nextId++}`, kind: 'shape', type: 'circle', spec: { type: 'circle', r }, r,
    name: 'circle', vertices: pts.map(([label, x, y]) => ({ label, x, y })), edges: [],
    area: cleanNum(Math.PI * r * r), perimeter: cleanNum(2 * Math.PI * r),
    classification: `a circle with radius ${fmt(r)} and diameter ${fmt(2 * r)}`,
  };
  shape.parts = shape.vertices.map((v, i) => ({ type: i === 0 ? 'center' : 'rim', index: i }));
  shape.bbox = bbox([[-r, -r], [r, r]]);
  return shape;
}

const cleanNum = (v) => { const r = Math.round(v); return Math.abs(v - r) < 1e-9 ? r : v; };
const bbox = (pts) => ({ xmin: Math.min(...pts.map((p) => p[0])), xmax: Math.max(...pts.map((p) => p[0])), ymin: Math.min(...pts.map((p) => p[1])), ymax: Math.max(...pts.map((p) => p[1])) });
const near = (a, b) => Math.abs(a - b) < 1e-6 * (1 + Math.abs(a));

function classify(type, edges, angles) {
  const L = edges.map((e) => e.length);
  if (edges.length === 3) {
    const eq = [near(L[0], L[1]), near(L[1], L[2]), near(L[2], L[0])].filter(Boolean).length;
    const bySides = eq === 3 ? 'equilateral' : eq >= 1 ? 'isosceles' : 'scalene';
    const big = Math.max(...angles);
    const byAngle = near(big, 90) ? 'right' : big > 90 ? 'obtuse' : 'acute';
    return `a ${byAngle} ${bySides} triangle`;
  }
  if (edges.length === 4) {
    const right = angles.every((a) => near(a, 90)), allEq = L.every((l) => near(l, L[0]));
    if (right && allEq) return 'a square: 4 equal sides and 4 right angles';
    if (right) return 'a rectangle: opposite sides equal and 4 right angles';
    if (allEq) return 'a rhombus: 4 equal sides';
    return 'a quadrilateral';
  }
  const allEq = L.every((l) => near(l, L[0]));
  return `a ${allEq ? 'regular ' : ''}${type} with ${edges.length} sides`;
}

/* ------------------------------------------------------------------ */
/* Changing shapes                                                       */
/* ------------------------------------------------------------------ */

/** Change one measurement ('base', 'height', 'width', 'radius', 'side', or a side label like 'AB'), or scale it. */
export function changeShape(s, change) {
  const sp = { ...s.spec };
  if (change.scale) {
    const k = change.scale;
    if (!(k > 0)) throw new MathError('The scale factor needs to be positive.');
    const scaled = { ...sp };
    for (const key of ['sides', 'legs']) if (sp[key]) scaled[key] = sp[key].map((v) => v * k);
    for (const key of ['w', 'h', 'side', 'r']) if (sp[key] !== undefined) scaled[key] = sp[key] * k;
    if (sp.points) scaled.points = sp.points.map(([x, y]) => [x * k, y * k]);
    return makeShape(scaled);
  }
  const what = String(change.what).toLowerCase(), v = change.value;
  if (s.type === 'circle') {
    if (/radius/.test(what)) return makeShape({ type: 'circle', r: v });
    if (/diameter/.test(what)) return makeShape({ type: 'circle', r: v / 2 });
    throw new MathError('For a circle, you can change the radius or the diameter.');
  }
  if (sp.type === 'rectangle' || sp.type === 'square') {
    let w = sp.w ?? sp.side, h = sp.h ?? sp.side;
    if (/side/.test(what)) return makeShape({ type: 'square', side: v });
    if (/width|base|length|^ab$|^cd$/.test(what)) w = v;
    else if (/height|^bc$|^da$/.test(what)) h = v;
    else throw new MathError('For a rectangle, you can change the width or the height.');
    return makeShape({ type: 'rectangle', w, h });
  }
  if (sp.type === 'right triangle') {
    if (/base|^ab$/.test(what)) return makeShape({ ...sp, legs: [v, sp.legs[1]] });
    if (/height|^bc$/.test(what)) return makeShape({ ...sp, legs: [sp.legs[0], v] });
  }
  if (sp.type === 'triangle' && sp.sides) {
    const idx = { ab: 0, base: 0, bc: 1, ca: 2, ac: 2 }[what];
    if (idx !== undefined) { const sides = [...sp.sides]; sides[idx] = v; return makeShape({ ...sp, sides }); }
  }
  if (sp.type === 'polygon' && /side/.test(what)) return makeShape({ ...sp, side: v });
  throw new MathError(`I can't change "${change.what}" on this ${s.type}. Try "scale it by 2", or name a side like A B.`);
}

/** Explain what a change did to perimeter and area, with the reason. */
export function describeShapeChange(a, b) {
  const out = [];
  const ratio = (x, y) => (x ? y / x : 0);
  const rp = ratio(a.perimeter, b.perimeter), ra = ratio(a.area, b.area);
  out.push(`The perimeter went from ${fmt(a.perimeter)} to ${fmt(b.perimeter)}${near(rp, 1) ? '' : `, ${times(rp)}`}.`);
  out.push(`The area went from ${fmt(a.area)} to ${fmt(b.area)}${near(ra, 1) ? '' : `, ${times(ra)}`}.`);
  if (!near(rp, 1) && near(ra, rp * rp)) out.push(`Every length was multiplied by ${fmt(rp)}, so the area was multiplied by ${fmt(rp)} squared, which is ${fmt(ra)}. Area grows with the square of the scale factor, because both directions stretch.`);
  if (a.classification !== b.classification) out.push(`It is now ${b.classification}.`);
  return out.join(' ');
}

const times = (r) => (r > 1 ? `${fmt(r)} times as big` : `${fmt(1 / r)} times smaller`);

/* ------------------------------------------------------------------ */
/* Describing shapes in words                                           */
/* ------------------------------------------------------------------ */

/** Direction from p to q in plain words: "4 units right and 3 units up". */
export function direction(p, q) {
  const dx = r2(q.x - p.x), dy = r2(q.y - p.y), parts = [];
  if (dx) parts.push(`${fmt(Math.abs(dx))} ${Math.abs(dx) === 1 ? 'unit' : 'units'} ${dx > 0 ? 'right' : 'left'}`);
  if (dy) parts.push(`${fmt(Math.abs(dy))} ${Math.abs(dy) === 1 ? 'unit' : 'units'} ${dy > 0 ? 'up' : 'down'}`);
  if (!parts.length) return 'the same place';
  if (dx && dy) parts.push(`(a slanted distance of ${fmt(Math.hypot(dx, dy))})`);
  return parts.join(' and ').replace(' and (', ' (');
}

export function describeShape(s, level = 'standard') {
  const out = [];
  if (s.type === 'circle') {
    out.push(`A circle with its center at the origin and radius ${fmt(s.r)}.`);
    out.push(`Its circumference is 2 pi r, about ${fmt(s.perimeter)}, and its area is pi r squared, about ${fmt(s.area)}.`);
    if (level !== 'brief') out.push('Every point on the circle is exactly the radius away from the center. Exploring it, you can step from the center to the top, right, bottom, and left edges.');
    return out;
  }
  out.push(`This is ${s.classification}, named ${s.vertices.map((v) => v.label).join(' ')}.`);
  out.push(`Its sides are ${s.edges.map((e) => `${spell(e.label)}, ${fmt(e.length)}`).join('; ')}.`);
  out.push(`Its angles are ${s.vertices.map((v) => `${v.label}, ${fmt(v.angle, 1)} degrees`).join('; ')}.`);
  out.push(`Perimeter ${fmt(s.perimeter)}, area ${fmt(s.area)}.`);
  if (level === 'brief') return out;
  const tour = s.vertices.map((v, i) => (i === 0 ? `Start at ${v.label}, at ${coord(v)}.` : `${v.label} is ${direction(s.vertices[i - 1], v)} from ${s.vertices[i - 1].label}.`));
  out.push(...tour);
  if (level === 'detailed') {
    const rel = relationships(s);
    if (rel.length) out.push(...rel);
    if (s.type === 'triangle') out.push(`The angles add up to ${fmt(s.vertices.reduce((t, v) => t + v.angle, 0), 0)} degrees, as they do in every triangle.`);
  }
  return out;
}

/** Parallel, perpendicular, and equal sides. */
export function relationships(s) {
  const out = [];
  const E = s.edges, vec = (e) => [e.to.x - e.from.x, e.to.y - e.from.y];
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
    const [a, b] = [vec(E[i]), vec(E[j])];
    const cross = a[0] * b[1] - a[1] * b[0], dot = a[0] * b[0] + a[1] * b[1];
    if (Math.abs(cross) < 1e-9 * (1 + Math.abs(dot))) out.push(`Side ${spell(E[i].label)} is parallel to side ${spell(E[j].label)}.`);
    else if (Math.abs(dot) < 1e-9 * (1 + Math.abs(cross)) && j === i + 1) out.push(`Side ${spell(E[i].label)} is perpendicular to side ${spell(E[j].label)}, making a right angle at ${E[i].to.label}.`);
    if (near(E[i].length, E[j].length) && E.length <= 4) out.push(`Sides ${spell(E[i].label)} and ${spell(E[j].label)} are the same length.`);
  }
  return out.slice(0, 6);
}

/** What to say when the cursor lands on a part of the shape. */
export function describePart(s, part) {
  if (s.type === 'circle') {
    const v = s.vertices[part.index];
    return part.type === 'center' ? `Center of the circle, at ${coord(v)}.` : `${cap(v.label)} edge of the circle, at ${coord(v)}, ${fmt(s.r)} from the center.`;
  }
  if (part.type === 'vertex') {
    const v = s.vertices[part.index];
    const kind = near(v.angle, 90) ? 'a right angle' : v.angle < 90 ? 'an acute angle' : 'an obtuse angle';
    return `Vertex ${v.label}, at ${coord(v)}. Its angle is ${fmt(v.angle, 1)} degrees, ${kind}.`;
  }
  const e = s.edges[part.index];
  const dx = e.to.x - e.from.x, dy = e.to.y - e.from.y;
  const orient = Math.abs(dy) < 1e-9 ? 'horizontal' : Math.abs(dx) < 1e-9 ? 'vertical' : 'slanted';
  return `Side ${spell(e.label)}, length ${fmt(e.length)}, ${orient}. From ${e.from.label}, it goes ${direction(e.from, e.to)} to ${e.to.label}.`;
}

/** Where a part sits, for sound: a point (vertex) or a pair of points (edge). */
export function partPoints(s, part) {
  if (part.type === 'edge') { const e = s.edges[part.index]; return [e.from, e.to]; }
  return [s.vertices[part.index]];
}

export const coord = (v) => `${speakNum(v.x)} comma ${speakNum(v.y)}`;
const spell = (label) => label.split('').join(' ');
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
