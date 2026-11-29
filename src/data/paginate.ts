import type { PostgrestError } from "@supabase/supabase-js";

// PostgREST caps each response at `max_rows` (1000 by default), so a plain
// select silently drops rows beyond that. Page through until a short page.
const PAGE_SIZE = 1000;

/**
 * Fetches every row of a query. `page` must apply a deterministic order
 * (include a unique column) and the given range, e.g.
 * `fetchAll((from, to) => supabase.from("t").select("id").order("id").range(from, to))`.
 */
export async function fetchAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
): Promise<
  | { data: T[]; error: null }
  | { data: null; error: PostgrestError }
> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return { data: rows, error: null };
  }
}
