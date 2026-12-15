import type { Quantity } from "./api";

/** LaTeX symbol -> plain text for <option> elements, which cannot render KaTeX. */
export function plainSym(tex: string): string {
  const greek: Record<string, string> = { Delta: "Δ", alpha: "α", beta: "β", sigma: "σ", lambda: "λ", rho: "ρ", mu: "μ", epsilon: "ε", tau: "τ", pi: "π" };
  return tex
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\\([A-Za-z]+)/g, (_, w) => greek[w] ?? "")
    .replace(/[{}\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const GREEK_ASCII: Record<string, string> = {
  Δ: "delta", α: "alpha", β: "beta", σ: "sigma", ε: "epsilon", λ: "lambda", ρ: "rho", μ: "mu", τ: "tau", π: "pi",
};

/** Ways to type a symbol: "ΔT", "dT", "deltaT", "delta T", "alpha", "a" … */
export function aliases(q: Quantity): string[] {
  const plain = plainSym(q.sym).split(",")[0].trim(); // "L_f, L_v" -> "L_f"
  const ascii = (x: string) =>
    Object.entries(GREEK_ASCII).reduce((acc, [g, w]) => acc.split(g).join(w), x);
  const out = new Set([plain, plain.replace(/_/g, ""), q.id, ascii(plain), ascii(plain).replace(/_/g, "")]);
  if (plain.startsWith("Δ")) out.add("d" + plain.slice(1));
  if (q.id === "L_lat") ["L", "Lf", "Lv", "L_f", "L_v"].forEach((a) => out.add(a));
  if (q.id === "K_R") ["K", "KR", "K_R", "COP", "cop", "ydelsesfaktor"].forEach((a) => out.add(a));
  if (q.id === "P_el") ["Pel", "P_el", "Pe"].forEach((a) => out.add(a));
  return [...out].map((a) => a.replace(/\s+/g, ""));
}

/** Suggestions for what the user typed: exact symbol (case-sensitive) first, then prefixes, then label words. */
export function suggest(input: string, list: Quantity[]): Quantity[] {
  // "\\delta T", "\\Delta", "delta": LaTeX-style typing finds ΔT too
  const raw = input.split("=")[0].replace(/[\s\\{}]/g, "");
  if (!raw) return list;
  const low = raw.toLowerCase();
  const scored = list
    .map((q) => {
      const al = aliases(q);
      let score = 0;
      const word = input.split("=")[0].trim().toLowerCase();
      if (al.includes(raw)) score = 100; // exact, case-sensitive: "t" is time, "T_h" a temperature
      else if (al.some((a) => a.startsWith(raw))) score = 85; // "T" -> T_h, T_c before t
      else if (al.some((a) => a.toLowerCase() === low)) score = 80;
      else if (al.some((a) => a.toLowerCase().startsWith(low))) score = 50;
      else if (al.some((a) => /^(Δ|delta|d)/i.test(a) && a.replace(/^(Δ|delta|d)/i, "").startsWith(raw))) score = 40; // "T" -> ΔT
      else if (word.length >= 3 && q.label.toLowerCase().includes(word)) score = 20; // "masse", "tykkelse"
      return { q, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.map((x) => x.q);
}

