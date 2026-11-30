import type { PostgrestError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { fetchAll } from "./paginate";

const rows = (count: number, start = 0) =>
  Array.from({ length: count }, (_, index) => ({ id: start + index }));

describe("fetchAll", () => {
  it("returns a single short page without asking for more", async () => {
    const ranges: Array<[number, number]> = [];
    const result = await fetchAll(async (from, to) => {
      ranges.push([from, to]);
      return { data: rows(3), error: null };
    });
    expect(result.data).toHaveLength(3);
    expect(ranges).toEqual([[0, 999]]);
  });

  it("keeps paging past 1000 rows and stops on a short page", async () => {
    const ranges: Array<[number, number]> = [];
    const result = await fetchAll(async (from, to) => {
      ranges.push([from, to]);
      const size = from < 2000 ? 1000 : 250;
      return { data: rows(size, from), error: null };
    });
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(2250);
    expect(result.data?.[1999].id).toBe(1999);
    expect(ranges).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("asks for another page after a full last page", async () => {
    let calls = 0;
    const result = await fetchAll(async (from) => {
      calls += 1;
      return { data: from === 0 ? rows(1000) : [], error: null };
    });
    expect(calls).toBe(2);
    expect(result.data).toHaveLength(1000);
  });

  it("returns the error and no partial data when a page fails", async () => {
    const failure = {
      name: "PostgrestError",
      message: "boom",
      details: "",
      hint: "",
      code: "X",
    } as PostgrestError;
    const result = await fetchAll(async (from) =>
      from === 0
        ? { data: rows(1000), error: null }
        : { data: null, error: failure },
    );
    expect(result.data).toBeNull();
    expect(result.error?.message).toBe("boom");
  });
});
