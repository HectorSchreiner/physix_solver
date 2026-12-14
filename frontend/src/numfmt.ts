// Display numbers the Danish way: decimal comma and 8,191·10⁵ instead of 8.191e5.

const SUP: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };

/** "8.191e5 J" -> "8,191·10⁵ J", "59.00 °C" -> "59,00 °C". Leaves units and other text alone. */
export function daNumber(text: string): string {
  return text.replace(/(-?\d+(?:\.\d+)?)(?:e([-+]?\d+))?/g, (_, mant: string, exp?: string) => {
    const m = mant.replace(".", ",");
    if (!exp) return m;
    const e = String(parseInt(exp, 10)).split("").map((c) => SUP[c] ?? c).join("");
    return `${m}·10${e}`;
  });
}
