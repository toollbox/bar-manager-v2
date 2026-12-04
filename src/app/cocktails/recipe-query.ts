/** How many recipe tiles one page shows: divisible by 2, 3, 4 and 5 columns. */
export const RECIPES_PER_PAGE = 60;

const MAX_TERMS = 4;

/** Characters that would break a database filter; they are replaced by spaces. */
const RESERVED = /[\\%_",()*]/g;

/** A search box value made safe and tidy: reserved characters and extra spaces removed. */
export function cleanSearch(raw: string | undefined | null) {
  return (raw ?? "")
    .replace(RESERVED, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/** Lower-cases and removes accents, so "creme" finds "Crème". */
export function fold(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** The words of a search (at most four); a recipe must match every one. */
export function searchTerms(search: string) {
  return cleanSearch(search).split(" ").filter(Boolean).slice(0, MAX_TERMS);
}

/** The Cocktails page address for a search, page and opened recipe. */
export function recipesHref({
  q,
  page,
  open,
}: {
  q?: string;
  page?: number;
  open?: string;
}) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page && page > 1) params.set("page", String(page));
  if (open) params.set("open", open);
  const query = params.toString();
  return query ? `/cocktails?${query}` : "/cocktails";
}

/** Clamps a requested page number and gives the 1-based range it shows. */
export function pageWindow(
  total: number,
  requested: number,
  size = RECIPES_PER_PAGE,
) {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Number.isFinite(requested)
    ? Math.min(Math.max(1, Math.trunc(requested)), pages)
    : 1;
  const offset = (page - 1) * size;
  return {
    page,
    pages,
    offset,
    first: total === 0 ? 0 : offset + 1,
    last: Math.min(offset + size, total),
  };
}
