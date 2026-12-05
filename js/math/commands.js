// commands.js — understanding spoken or typed requests about graphs and shapes.
//
// parseMathCommand(text) returns a plain object describing the request
// (for example { type: 'graph', input: 'x^2', keep: false }) or null when the
// text isn't a graph/shape command. It never changes anything itself, which
// keeps it easy to test: tests/graphsense.test.mjs checks dozens of phrasings.

import { readExpression } from './expr.js';
import { extractNumbers } from '../subjects/parse.js';

const nums = (s) => extractNumbers(s).map((n) => n.value);
const clean = (t) => ` ${t.toLowerCase().replace(/[“”"!?]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
const POLITE = /^\s*(?:(?:can|could|would) you |please |now |ok(?:ay)?,? |so,? |and |let'?s |i want to |i'?d like to |try (to )?)+/;

/** Is this text an expression we can graph? Returns the cleaned expression or null. */
function asExpression(rest) {
  let r = rest.replace(/^\s*(the )?(graph|function|equation|curve|line|parabola) (of |for )?/, '').replace(/\b(please|for me|too|as well|also|on the (board|graph))\b/g, ' ').trim();
  r = r.replace(/[.]+$/, '').trim();
  if (!r) return null;
  const hasY = /^(y|[fgh]\s*\(\s*x\s*\)|[fgh] of x)\s*(=|equals|is)/.test(r);
  try {
    const e = readExpression(r);
    const usesX = JSON.stringify(e.tree).includes('"var"');
    return hasY || usesX ? r : null;
  } catch { return null; }
}

export function parseMathCommand(raw) {
  const t = clean(raw).replace(POLITE, ' ');
  const s = t.trim();
  let m;

  /* ----- shapes ----- */
  const shape = parseShape(s);
  if (shape) return shape;

  /* ----- graphing ----- */
  m = s.match(/^(also |now )?(graph|plot|sketch|draw|show|add|make|put up|create|compare (it |that |this )?(with|to|against)|overlay)( me| up)?( a graph of| the graph of)?\s+(.+)$/);
  if (m) {
    const expr = asExpression(m[7]);
    if (expr) return { type: 'graph', input: expr, keep: /^(also|add|compare|overlay)/.test(m[1] || m[2]) || /\b(too|as well|also|alongside|next to)\b/.test(s) };
  }
  if (/^(y|[fgh]\s*\(\s*x\s*\)|[fgh] of x)\s*(=|equals|is)\s*\S/.test(s)) {
    const expr = asExpression(s);
    if (expr) return { type: 'graph', input: expr, keep: false };
  }

  /* ----- guided lesson and help ----- */
  if (/\b(demo|demonstration|guided lesson|(quadratic|parabola|graphing|graph) (exploration|lesson|demo)|lessons? (on|about) (parabolas?|quadratic graphs?|graphing)|explore (a |the )?(quadratic|parabola))\b/.test(s) && !/\b(stop|end|quit|exit)\b/.test(s)) return { type: 'lesson', id: 'quadratic' };
  if (/\b(what can i say|graph (help|commands)|how do i (use|explore|navigate) (the )?(graph|explorer|shape)|keyboard (shortcuts|commands)|what are the (keys|commands))\b/.test(s)) return { type: 'help' };

  /* ----- sound playback ----- */
  if (/^(stop|pause) (the )?(sound|audio|playing|playback|tone)/.test(s)) return { type: 'stopSound' };
  m = s.match(/\b(play|listen to|hear|sonify|play back)\b(.*)$/);
  if (m && !/\b(game|video|music|song)\b/.test(s)) {
    const rest = m[2];
    const range = rest.match(/from (.+?) to (.+)$/);
    const ft = range ? [nums(range[1])[0], nums(range[2])[0]] : null;
    return {
      type: 'play',
      all: /\b(both|them|all|together|every)\b/.test(rest),
      speed: /\b(slow(er|ly)?)\b/.test(rest) ? 'slower' : /\b(fast(er)?|quick(er|ly)?)\b/.test(rest) ? 'faster' : null,
      from: ft && Number.isFinite(ft[0]) ? ft[0] : undefined, to: ft && Number.isFinite(ft[1]) ? ft[1] : undefined,
    };
  }
  if (/\bcompare (them|the (two )?(graphs|functions|curves)|both)\b|\bwhich (one |graph |function )?is (higher|bigger|above|on top)\b/.test(s)) return { type: 'compare' };

  /* ----- moving the cursor ----- */
  if (/\b(where am i|what point is this|what'?s here|read (the |this )?point|what (are|is) (the |my )?(coordinates|position)|current point)\b/.test(s)) return { type: 'where' };
  m = s.match(/\b(go|move|jump|take me|skip)( the cursor)? (to|back to) x ?(=|equals|is)? ?(.+)$/);
  if (m && nums(m[5]).length) return { type: 'goto', x: nums(m[5])[0] };
  m = s.match(/\b(go|move|jump|step|take me) (to )?(the )?(next|previous|last|first) (feature|point of interest|interesting point|important point|thing)\b/);
  if (m) return { type: 'feature', which: m[4] === 'previous' || m[4] === 'last' ? 'prev' : 'next' };
  m = s.match(/\b(go|move|jump|take me|find|bring me|skip) (to )?(the )?(next |previous |first |second |third |other )?(vertex|lowest point|highest point|bottom|top|minimum|maximum|turning point|root|zero|x[- ]intercept|y[- ]intercept|asymptote|hole)s?\b/);
  if (m) return { type: 'feature', which: featureKind(m[5]), nth: m[4]?.trim() || null };
  m = s.match(/\b(move|go|step|slide)( the cursor)? (right|left|forward|back(ward)?)\b(.*)$/);
  if (m) { const n = nums(m[5])[0]; return { type: 'move', dir: /right|forward/.test(m[3]) ? 1 : -1, by: Number.isFinite(n) ? n : null }; }

  /* ----- questions about the graph ----- */
  if (/\bwhy (does|is|do) (the )?(slope|steepness|graph|it|curve|parabola)\b.*\b(change|curve[ds]?|bend|steeper|flatter|turn)/.test(s) || /\bwhy is (it|the graph|the parabola) curved\b/.test(s)) return { type: 'whySlope' };
  m = s.match(/\b(what|where)('?s| is| are| does)? (the )?(slope|steepness|gradient)\b(.*)$/) || s.match(/\bhow steep\b(.*)$/);
  if (m) { const rest = m[5] ?? m[1]; const at = rest.match(/at x ?(=|equals|is)? ?(.+)/); return { type: 'info', what: 'slope', at: at ? nums(at[2])[0] : undefined }; }
  m = s.match(/\b(what|where)('?s| is| are| does| do)? (it |the graph |the parabola |the function )?(the )?(vertex|lowest point|highest point|minimum|maximum|turning points?|roots?|zeros?|zeroes|x[- ]intercepts?|y[- ]intercept|cross(es)? the (x|y)[- ]axis|axis of symmetry|asymptotes?|domain)\b/);
  if (m) return { type: 'info', what: infoKind(m[5]) };
  if (/\b(describe( it| this| the (graph|shape|curve|function|parabola|line|triangle|circle))?\s*$|tell me about (it|this|the (graph|shape|curve|function|parabola|line|triangle|circle))\b|what does (it|the graph|the shape|this) (look|sound) like|explain (the|this) (graph|shape)|read (me )?the (graph|shape))/.test(s)) return { type: 'describe' };
  if (/\b(in )?(more detail|tell me more|go deeper|expand( on that)?|elaborate|more information|explain more)\b/.test(s)) return { type: 'detail', dir: 1 };
  if (/\b(simpler|simplify|more simply|too (complicated|complex|much)|easier way|plain(er)? (words|english)|break it down)\b/.test(s)) return { type: 'detail', dir: -1 };

  /* ----- measuring shapes ----- */
  m = s.match(/\b(what'?s|what is|how (big|long|large) is|find|measure)( the)? (area|perimeter|circumference)\b/);
  if (m) return { type: 'measure', what: m[4] };
  m = s.match(/\b(how long is|length of|what'?s the length of|measure)( side)? ([a-l]) ?([a-l])\b/);
  if (m) return { type: 'measure', what: 'side', at: (m[3] + m[4]).toUpperCase() };
  m = s.match(/\b(angle|angles) (at|of) ([a-l])\b/) || s.match(/\b(what'?s|what is|how big is) angle ([a-l])\b/);
  if (m) return { type: 'measure', what: 'angle', at: (m[3] || m[2]).toUpperCase() };
  if (/\bwhat (kind|type) of (triangle|shape|quadrilateral)\b/.test(s)) return { type: 'measure', what: 'kind' };

  /* ----- changing things ----- */
  m = s.match(/\b(shift|move|slide|translate|raise|lower|push)( it| the graph| the function| the parabola| the line| everything)? (up|down|left|right)( by)? ?(.*)$/);
  if (m) {
    const n = nums(m[5])[0] ?? 1;
    const d = { up: [0, n], down: [0, -n], left: [-n, 0], right: [n, 0] }[m[3]];
    return { type: 'transform', op: { type: 'shift', dx: d[0], dy: d[1] } };
  }
  m = s.match(/\b(raise|lower) (it|the graph)( by)? (.+)$/);
  if (m && nums(m[4]).length) return { type: 'transform', op: { type: 'shift', dx: 0, dy: (m[1] === 'raise' ? 1 : -1) * nums(m[4])[0] } };
  if (/\b(flip|reflect|turn)( it| the graph| the parabola)?( upside down| over( the)? x[- ]axis| vertically)?\b/.test(s) && /\b(flip|reflect|upside down)\b/.test(s)) return { type: 'transform', op: { type: 'flip', axis: /y[- ]axis|horizontal/.test(s) ? 'y' : 'x' } };
  m = s.match(/\b(change|set|make|let) (the )?(coefficient )?\b([abcm])\b( to| equal( to)?| be| =| equals)? ?(.+)$/) || s.match(/^\s*([abcm]) ?(=|equals|is) ?(.+)$/);
  if (m) {
    const name = m[4] ?? m[1], val = nums(m[7] ?? m[3])[0];
    if (Number.isFinite(val)) return { type: 'transform', op: { type: 'coef', name, value: val } };
  }
  m = s.match(/\b(move|put|place|set) the vertex (to|at)\s*(.+)$/);
  if (m && nums(m[3]).length >= 2) { const [h, k] = nums(m[3]); return { type: 'transform', op: { type: 'vertex', h, k } }; }
  m = s.match(/\b(scale|stretch|enlarge|grow|resize)( it| the shape| the graph)?( up)?( by)?( a factor of)? (.+)$/);
  if (m && nums(m[6]).length) return { type: 'scale', k: nums(m[6])[0] };
  if (/\b(double (it|the size|the shape)|twice as (big|large|steep)|make it twice)\b/.test(s)) return { type: 'scale', k: 2 };
  if (/\b(halve (it|the size)|half (as big|the size)|make it half)\b/.test(s)) return { type: 'scale', k: 0.5 };
  if (/\b(steeper|narrower|skinnier|stretch it)\b/.test(s)) return { type: 'transform', op: { type: 'stretch', k: 2 } };
  if (/\b(wider|flatter|less steep|squash|compress)\b/.test(s)) return { type: 'transform', op: { type: 'stretch', k: 0.5 } };
  m = s.match(/\b(change|set|make)( the)? (base|height|width|length|radius|diameter|side length|side|side [a-l] ?[a-l]|[a-l] ?[a-l])( to| be| equal( to)?| =)? ?(.+)$/);
  if (m && nums(m[6]).length) return { type: 'shapeChange', what: m[3].replace(/^side (?=[a-l])/, '').replace(/\s/g, '').replace('sidelength', 'side'), value: nums(m[6])[0] };

  /* ----- managing objects ----- */
  if (/\b(clear|remove|delete|erase) (the |all )?(graphs?|functions?|shapes?|everything|board)\b/.test(s) && !/\b(the )?(second|other|last|first) (graph|function)\b/.test(s)) return { type: 'clearScene' };
  m = s.match(/\b(remove|delete|erase|hide) (the )?(second|other|last|first|new) (graph|function|curve|one)\b/) || s.match(/\b(remove|delete|erase|hide) ([fghpq])\b/);
  if (m) return { type: 'remove', which: m[3] || m[2] };
  m = s.match(/\b(switch|go|change) (to|over to) ([fghpq])\b/) || s.match(/\b(select|focus( on)?) ([fghpq])\b/);
  if (m) return { type: 'select', name: m[3] };
  if (/\b(next|other|switch) (graph|function|object|curve)\b|\bswitch graphs\b/.test(s)) return { type: 'select', name: null };
  if (/\bzoom in\b/.test(s)) return { type: 'zoom', factor: 0.5 };
  if (/\bzoom out\b/.test(s)) return { type: 'zoom', factor: 2 };
  m = s.match(/\bshow x from (.+?) to (.+)$/);
  if (m) { const a = nums(m[1])[0], b = nums(m[2])[0]; if (Number.isFinite(a) && Number.isFinite(b) && b > a) return { type: 'view', xmin: a, xmax: b }; }
  m = s.match(/\b(explore|open|graph|show|use) (worksheet )?(item|equation|problem|number) (.+)$/);
  if (m && nums(m[4]).length) return { type: 'worksheet', n: nums(m[4])[0] };
  // "graph banana": clearly a graphing request, so let the math engine explain
  // what it couldn't read instead of passing the text to another subject.
  m = s.match(/^(also )?(graph|plot)( me)?( the graph of)?\s+(.+)$/);
  if (m && !/\b(help|commands|lesson|worksheet|item)\b/.test(m[5])) return { type: 'graph', input: m[5].replace(/[.]+$/, ''), keep: !!m[1] };
  return null;
}

function featureKind(w) {
  if (/vertex|lowest|highest|bottom|top|minimum|maximum|turning/.test(w)) return /lowest|bottom|minimum/.test(w) ? 'min' : /highest|top|maximum/.test(w) ? 'max' : 'turn';
  if (/y[- ]intercept/.test(w)) return 'y-intercept';
  if (/asymptote/.test(w)) return 'asymptote';
  if (/hole/.test(w)) return 'hole';
  return 'root';
}

function infoKind(w) {
  if (/vertex|lowest|highest|minimum|maximum|turning/.test(w)) return 'vertex';
  if (/y[- ](intercept|axis)/.test(w)) return 'y-intercept';
  if (/axis of symmetry/.test(w)) return 'axis';
  if (/asymptote/.test(w)) return 'asymptote';
  if (/domain/.test(w)) return 'domain';
  return 'roots';
}

/* ----- shapes: "a right triangle with legs 3 and 4", "a circle with radius 2" ----- */
const POLY_N = { pentagon: 5, hexagon: 6, heptagon: 7, octagon: 8, nonagon: 9, decagon: 10, dodecagon: 12 };
function parseShape(s) {
  if (!/\b(draw|make|create|build|show|give me|graph|plot|construct|add|put)\b|^\s*(a |an )?(right )?(triangle|rectangle|square|circle|pentagon|hexagon|octagon|polygon)/.test(s)) return null;
  let m;
  if ((m = s.match(/\bright triangle\b(.*)$/))) {
    const n = nums(m[1]);
    if (n.length >= 2) return { type: 'shape', spec: { type: 'right triangle', legs: [n[0], n[1]] } };
    return { type: 'shape', spec: { type: 'right triangle', legs: [3, 4] }, defaulted: true };
  }
  if ((m = s.match(/\btriangle\b(.*)$/))) {
    const pts = [...m[1].matchAll(/\(?\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)?/g)].map((q) => [Number(q[1]), Number(q[2])]);
    if (/\b(vertices|points|corners|coordinates)\b/.test(m[1]) && pts.length >= 3) return { type: 'shape', spec: { type: 'triangle', points: pts.slice(0, 3) } };
    const n = nums(m[1]);
    if (n.length >= 3) return { type: 'shape', spec: { type: 'triangle', sides: n.slice(0, 3) } };
    if (n.length === 1 && /equilateral/.test(s)) return { type: 'shape', spec: { type: 'triangle', sides: [n[0], n[0], n[0]] } };
    return { type: 'shape', spec: { type: 'triangle', sides: [3, 4, 5] }, defaulted: true };
  }
  if ((m = s.match(/\b(rectangle)\b(.*)$/)) || (m = s.match(/^(.*)\b(rectangle)\b/))) {
    const n = nums(s);
    if (n.length >= 2) return { type: 'shape', spec: { type: 'rectangle', w: n[0], h: n[1] } };
    return { type: 'shape', spec: { type: 'rectangle', w: 6, h: 4 }, defaulted: true };
  }
  if (/\bsquare\b/.test(s) && !/\bsquared?\b.*\bx\b|\bsquare root\b/.test(s)) {
    const n = nums(s);
    return { type: 'shape', spec: { type: 'square', side: n[0] || 4 }, defaulted: !n.length };
  }
  if (/\bcircle\b/.test(s)) {
    const n = nums(s);
    if (/diameter/.test(s) && n.length) return { type: 'shape', spec: { type: 'circle', r: n[0] / 2 } };
    return { type: 'shape', spec: { type: 'circle', r: n[0] || 3 }, defaulted: !n.length };
  }
  if ((m = s.match(/\b(pentagon|hexagon|heptagon|octagon|nonagon|decagon|dodecagon)\b/))) {
    const n = nums(s);
    return { type: 'shape', spec: { type: 'polygon', n: POLY_N[m[1]], side: n[0] || 2 }, defaulted: !n.length };
  }
  if ((m = s.match(/\bpolygon with (.+?) sides\b(.*)$/))) {
    const n = nums(m[1])[0], side = nums(m[2])[0];
    if (n) return { type: 'shape', spec: { type: 'polygon', n, side: side || 2 } };
  }
  return null;
}
