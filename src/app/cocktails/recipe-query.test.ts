import { describe, expect, it } from "vitest";

import {
  cleanSearch,
  fold,
  pageWindow,
  recipesHref,
  searchTerms,
} from "./recipe-query";

describe("cleanSearch", () => {
  it("removes characters that could break a filter and tidies spaces", () => {
    expect(cleanSearch('  gin,  (tonic) "50%" _x\\ *  ')).toBe(
      "gin tonic 50 x",
    );
  });
  it("handles missing values and limits the length", () => {
    expect(cleanSearch(undefined)).toBe("");
    expect(cleanSearch("a".repeat(200))).toHaveLength(80);
  });
});

describe("searchTerms", () => {
  it("splits into words, at most four", () => {
    expect(searchTerms("Crème  de Menthe")).toEqual(["Crème", "de", "Menthe"]);
    expect(searchTerms("a b c d e f")).toEqual(["a", "b", "c", "d"]);
    expect(searchTerms("   ")).toEqual([]);
  });
});

describe("fold", () => {
  it("ignores case and accents", () => {
    expect(fold("Crème de MENTHE")).toBe("creme de menthe");
  });
});

describe("recipesHref", () => {
  it("only includes what is set", () => {
    expect(recipesHref({})).toBe("/cocktails");
    expect(recipesHref({ page: 1 })).toBe("/cocktails");
    expect(recipesHref({ q: "gin and", page: 3, open: "abc" })).toBe(
      "/cocktails?q=gin+and&page=3&open=abc",
    );
  });
});

describe("pageWindow", () => {
  it("shows the first page of an empty list", () => {
    expect(pageWindow(0, 1)).toEqual({
      page: 1,
      pages: 1,
      offset: 0,
      first: 0,
      last: 0,
    });
  });
  it("computes the range and clamps out-of-range or odd pages", () => {
    expect(pageWindow(130, 2)).toMatchObject({
      page: 2,
      pages: 3,
      first: 61,
      last: 120,
    });
    expect(pageWindow(130, 99)).toMatchObject({
      page: 3,
      first: 121,
      last: 130,
    });
    expect(pageWindow(130, 0)).toMatchObject({ page: 1, first: 1, last: 60 });
    expect(pageWindow(130, Number.NaN)).toMatchObject({ page: 1 });
    expect(pageWindow(60, 1)).toMatchObject({ pages: 1, last: 60 });
  });
});
