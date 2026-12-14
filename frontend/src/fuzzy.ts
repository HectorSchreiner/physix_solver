// Small fuzzy matcher (fzf-style subsequence with bonuses), deterministic and offline.

export type Match = { score: number; indices: number[] };

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    // strip accents: é -> e, å -> a (so "varmestraling" finds "Varmestråling"); length is unchanged
    .replace(/[̀-ͯ]/g, "");

const isBoundary = (s: string, i: number) => i === 0 || /[\s\-_/(,.]/.test(s[i - 1]);

/** Match one token as a subsequence of `text`. Returns null when some character is missing. */
export function matchToken(token: string, text: string): Match | null {
  const t = fold(text);
  const q = fold(token);
  if (!q) return { score: 0, indices: [] };

  // exact substring first: best and easiest to read
  const at = t.indexOf(q);
  if (at >= 0) {
    const indices = Array.from({ length: q.length }, (_, k) => at + k);
    return { score: 100 + q.length * 10 + (isBoundary(t, at) ? 30 : 0) - at * 0.5, indices };
  }

  let score = 0;
  let prev = -2;
  const indices: number[] = [];
  let from = 0;
  for (const ch of q) {
    // prefer a match at a word start, otherwise the next occurrence
    let i = -1;
    for (let j = from; j < t.length; j++) {
      if (t[j] !== ch) continue;
      if (isBoundary(t, j)) { i = j; break; }
      if (i < 0) i = j;
    }
    if (i < 0) return null;
    score += 10;
    if (i === prev + 1) score += 12;
    if (isBoundary(t, i)) score += 8;
    score -= Math.min(i - prev - 1, 8) * 0.8;
    indices.push(i);
    prev = i;
    from = i + 1;
  }
  return { score, indices };
}

export type Field = { text: string; weight: number; key: string; exact?: boolean };

/** Every token in the query must match some field. Returns total score and the highlights per field key. */
export function matchAll(query: string, fields: Field[]): { score: number; hits: Record<string, number[]> } | null {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  let total = 0;
  const hits: Record<string, number[]> = {};
  for (const tok of tokens) {
    let best: { m: Match; f: Field } | null = null;
    for (const f of fields) {
      const m = matchToken(tok, f.text);
      if (m && f.exact && m.score < 100) continue; // long prose: substring matches only
      if (m && (!best || m.score * f.weight > best.m.score * best.f.weight)) best = { m, f };
    }
    if (!best) return null;
    total += best.m.score * best.f.weight;
    hits[best.f.key] = [...(hits[best.f.key] ?? []), ...best.m.indices];
  }
  return { score: total, hits };
}
