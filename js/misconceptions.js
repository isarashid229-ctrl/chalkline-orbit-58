// misconceptions.js — recognizing common mistakes, not just wrong answers.
//
// A wrong answer often has a reason. If a student says the vertex of
// y = (x - 3)² is at (-3, 0), that's a sign mistake about shifts, not a guess.
// Each check below compares the student's answer with the right one and with
// other numbers from the same problem. When it finds a known pattern, the tutor
// gives feedback about THAT idea, and the learning profile counts it so it can
// be practiced later.

import { close } from './subjects/parse.js';

export const MISCONCEPTIONS = {
  'sign-error': { label: 'Sign errors', tip: 'Check the sign at the very end: is the answer positive or negative?' },
  reciprocal: { label: 'Flipping a fraction', tip: 'Check which number goes on top.' },
  'place-value': { label: 'Decimal place', tip: 'Check where the decimal point goes.' },
  'off-by-one': { label: 'Off by one', tip: 'Count again carefully, one step at a time.' },
  'coordinate-order': { label: 'Coordinate order', tip: 'Coordinates always give x first, the left-right position, and then y, the height.' },
  'vertex-sign': { label: 'Vertex shift direction', tip: 'Watch the direction of a shift: x minus a number inside the square moves the graph to the right, so the vertex x is positive. Check the sign of your x.' },
  'vertex-root': { label: 'Mixing up vertex and roots', tip: 'The vertex is the turning point. Roots are where the height is 0.' },
  'root-intercept': { label: 'Mixing up roots and the y-intercept', tip: 'Roots are on the x-axis, where y is 0. The y-intercept is on the y-axis, where x is 0.' },
  'root-sign': { label: 'Root signs from factors', tip: 'A factor of x plus 1 gives the root x equals negative 1: set each factor equal to zero.' },
  'opens-direction': { label: 'Which way a parabola opens', tip: 'Positive number in front of x squared: opens up. Negative: opens down.' },
  'slope-direction': { label: 'Rising versus falling', tip: 'Moving right, if the height increases the graph is rising, which means a positive slope.' },
  'area-perimeter': { label: 'Mixing up area and perimeter', tip: 'Perimeter is the distance around. Area is the space inside, in square units.' },
};

const nonzero = (v) => Math.abs(v) > 1e-9;

/** Look for a known mistake in a single number answer. */
export function numericMisconception(given, want, tol = 1e-6) {
  if (!Number.isFinite(given) || !Number.isFinite(want)) return null;
  if (nonzero(want) && close(given, -want, tol)) return 'sign-error';
  if (nonzero(want) && nonzero(given) && Math.abs(want) !== 1 && close(given, 1 / want, Math.max(tol, 1e-6))) return 'reciprocal';
  if (nonzero(want) && (close(given, want * 10, tol * 10) || close(given, want / 10, tol))) return 'place-value';
  if (Number.isInteger(want) && Number.isInteger(given) && Math.abs(given - want) === 1 && Math.abs(want) > 2) return 'off-by-one';
  return null;
}

/**
 * Look for a known mistake in a coordinate answer.
 * ctx: other points from the same graph, e.g. { roots: [x1, x2], yIntercept }
 */
export function pointMisconception([gx, gy], [wx, wy], ctx = {}, tol = 0.05) {
  const same = (a, b) => close(a, b, tol);
  if (same(gx, wy) && same(gy, wx) && !(same(gx, wx) && same(gy, wy))) return 'coordinate-order';
  if (nonzero(wx) && same(gx, -wx) && same(gy, wy)) return 'vertex-sign';
  if ((ctx.roots || []).some((r) => same(gx, r) && same(gy, 0))) return 'vertex-root';
  if (ctx.yIntercept !== undefined && same(gx, 0) && same(gy, ctx.yIntercept)) return 'vertex-root';
  return null;
}

export const label = (id) => MISCONCEPTIONS[id]?.label || id;
export const tip = (id) => MISCONCEPTIONS[id]?.tip || '';
