import { describe, expect, it } from "vitest";

import { matchesSearch } from "./search";

describe("matchesSearch", () => {
  const text = "Reàl Blue Agave Nectar Agave Syrup Maker's 089540333472";

  it("finds every word in any order, ignoring capitals", () => {
    expect(matchesSearch(text, "agave BLUE")).toBe(true);
    expect(matchesSearch(text, "nect")).toBe(true);
    expect(matchesSearch(text, "agave vodka")).toBe(false);
  });
  it("ignores accents and apostrophes, and finds barcodes", () => {
    expect(matchesSearch(text, "real")).toBe(true);
    expect(matchesSearch(text, "makers")).toBe(true);
    expect(matchesSearch(text, "maker’s")).toBe(true);
    expect(matchesSearch(text, "333472")).toBe(true);
  });
  it("shows everything for an empty search", () => {
    expect(matchesSearch(text, "")).toBe(true);
    expect(matchesSearch(text, "   ")).toBe(true);
  });
});
