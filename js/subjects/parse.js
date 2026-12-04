// parse.js
// Shared helpers: random numbers, fractions, and understanding typed or spoken answers.

export const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const nz = (a, b) => { let v; do { v = rand(a, b); } while (v === 0); return v; };
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };

export function simplify(n, d) {
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d);
  return [n / g, d / g];
}
export function fracText(n, d) {
  const [a, b] = simplify(n, d);
  return b === 1 ? `${a}` : `${a}/${b}`;
}
export const signed = (v) => (v < 0 ? `- ${Math.abs(v)}` : `+ ${v}`);
export const coef = (a) => (a === 1 ? '' : a === -1 ? '-' : `${a}`);

/* ---------- Answer parsing (shared) ---------- */

const SMALL = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const DENOM = { half: 2, halves: 2, third: 3, thirds: 3, fourth: 4, fourths: 4, quarter: 4, quarters: 4, fifth: 5, fifths: 5,
  sixth: 6, sixths: 6, seventh: 7, sevenths: 7, eighth: 8, eighths: 8, ninth: 9, ninths: 9, tenth: 10, tenths: 10, twelfth: 12, twelfths: 12 };

/** Turn spoken words ("negative three over four", "x equals twelve") into digits. */
export function wordsToDigits(text) {
  let words = text.toLowerCase().replace(/[-–—]/g, (m) => (m === '-' ? ' - ' : ' ')).split(/\s+/);
  const out = [];
  let num = null;
  const flush = () => { if (num !== null) { out.push(String(num)); num = null; } };
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/[^a-z0-9./-]/g, '');
    if (w in SMALL) { num = (num ?? 0) + SMALL[w]; }
    else if (w in TENS) { num = (num ?? 0) + TENS[w]; }
    else if (w === 'hundred' && num !== null) { num *= 100; }
    else if (w === 'thousand' && num !== null) { num *= 1000; }
    else if (w in DENOM && num !== null) { out.push(`${num}/${DENOM[w]}`); num = null; }
    else if (w === 'and' && num !== null) { /* "one hundred and five" */ }
    else {
      flush();
      if (w === 'negative' || w === 'minus') out.push('-');
      else if (w === 'over' || w === 'divided') out.push('/');
      else if (w === 'by' && out[out.length - 1] === '/') { /* "divided by" */ }
      else if (w === 'point') out.push('.');
      else out.push(words[i]);
    }
  }
  flush();
  return out.join(' ').replace(/-\s+(\d)/g, '-$1').replace(/(\d)\s*\/\s*(\d)/g, '$1/$2').replace(/(\d)\s*\.\s*(\d)/g, '$1.$2');
}

/** Extract every number (integer, decimal, or fraction) from an answer string. */
export function extractNumbers(text) {
  const clean = wordsToDigits(text).replace(/[−–]/g, '-');
  const matches = clean.match(/-?\d+(\.\d+)?(\/-?\d+)?/g) || [];
  return matches.map((m) => {
    if (m.includes('/')) { const [n, d] = m.split('/').map(Number); return { value: n / d, n, d, raw: m }; }
    return { value: Number(m), raw: m };
  });
}

export const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

