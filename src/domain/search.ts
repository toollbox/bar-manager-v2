function simplify(text: string) {
  return text
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/['’]/g, "")
    .toLowerCase();
}

/**
 * True when every typed word appears somewhere in the text, in any order.
 * Capitals, accents and apostrophes do not matter, so "real" finds "Reàl".
 */
export function matchesSearch(text: string, query: string) {
  const haystack = simplify(text);
  return simplify(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}
