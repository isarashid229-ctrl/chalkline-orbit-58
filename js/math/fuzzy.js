// fuzzy.js — forgiving word matching for spoken requests.
//
// Speech recognition mishears, and students don't use textbook wording. These
// helpers let "the distnace formula", "midpoints", or "pythagoras theorem"
// still find the right idea: words are compared after light stemming, and
// longer words may be off by a letter or two.

const STOP = new Set(['the', 'a', 'an', 'of', 'to', 'and', 'in', 'on', 'for', 'is', 'are', 'what', 'how', 'do', 'does', 'i', 'me', 'my', 'you', 'can', 'about', 'with', 'please', 'it', 'this', 'that']);

export const stem = (w) => w.replace(/(ies)$/, 'y').replace(/(ing|ed)$/, '').replace(/([^s])s$/, '$1');

export function tokens(text) {
  return String(text).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(stem);
}

/** Edit distance, stopping early once it's clearly too big. */
export function editDistance(a, b, max = 3) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// 1 = exact, 0.5 = close enough (a typo or mishearing), 0 = no.
const wordMatch = (w, t) => {
  if (w === t) return 1;
  if (w.length >= 4 && w.length === t.length) { // two letters swapped: "distnace"
    const i = [...w].findIndex((ch, k) => ch !== t[k]);
    if (i >= 0 && w[i] === t[i + 1] && w[i + 1] === t[i] && w.slice(i + 2) === t.slice(i + 2)) return 0.5;
  }
  const allowed = w.length >= 9 ? 2 : w.length >= 5 ? 1 : 0;
  return allowed && t.length >= 4 && editDistance(w, t, allowed) <= allowed ? 0.5 : 0;
};

/**
 * Does the phrase appear in the text (as words, in any order, typos allowed)?
 * Returns a score (longer phrases and exact words score higher) or 0.
 */
export function phraseScore(textTokens, phrase) {
  const want = tokens(phrase).filter((w) => !STOP.has(w));
  if (!want.length) return 0;
  let score = 0;
  for (const w of want) {
    const best = Math.max(0, ...textTokens.map((t) => wordMatch(w, t)));
    if (!best) return 0;
    score += best * w.length; // exact words count fully, typos count half
  }
  return score;
}
