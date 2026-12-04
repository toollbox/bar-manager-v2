import { describe, expect, it } from "vitest";

import { ALL_GLASSES, findGlass, GLASS_GROUPS } from "./glassware";

describe("glass catalog", () => {
  it("has uniquely named glasses, each with a hint and a drawing", () => {
    const names = ALL_GLASSES.map((glass) => glass.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const glass of ALL_GLASSES) {
      expect(glass.hint.length).toBeGreaterThan(10);
      expect(glass.paths.length).toBeGreaterThan(0);
    }
    for (const group of GLASS_GROUPS) expect(group.glasses.length).toBeGreaterThan(0);
  });

  it("stores names that fit the cocktail's glassware column", () => {
    for (const glass of ALL_GLASSES) expect(glass.name.length).toBeLessThanOrEqual(120);
  });

  it("draws only plain SVG path commands and numbers", () => {
    for (const glass of ALL_GLASSES)
      for (const path of glass.paths)
        expect(path, glass.name).toMatch(/^[MLHVCQZ0-9.\s-]+$/);
  });

  it("never lets an alias point at two different glasses", () => {
    const seen = new Map<string, string>();
    for (const glass of ALL_GLASSES)
      for (const word of [glass.name, ...(glass.aliases ?? [])]) {
        const key = word.toLowerCase().replace(/ glass$/, "");
        expect(seen.get(key) ?? glass.name, `"${word}"`).toBe(glass.name);
        seen.set(key, glass.name);
      }
  });
});

describe("findGlass", () => {
  it("recognises the values the starter recipes already use", () => {
    for (const value of ["Coupe", "Copper mug", "Rocks", "Highball"])
      expect(findGlass(value)?.name).toBe(value);
  });

  it("ignores case, spacing, punctuation and a trailing 'glass'", () => {
    expect(findGlass("  highball  ")?.name).toBe("Highball");
    expect(findGlass("Rocks glass")?.name).toBe("Rocks");
    expect(findGlass("COPPER   MUG")?.name).toBe("Copper mug");
    expect(findGlass("Nick & Nora")?.name).toBe("Nick and Nora");
  });

  it("maps common alternative names", () => {
    expect(findGlass("Champagne coupe")?.name).toBe("Coupe");
    expect(findGlass("Lowball")?.name).toBe("Rocks");
    expect(findGlass("cocktail glass")?.name).toBe("Martini");
    expect(findGlass("snifter")?.name).toBe("Brandy snifter");
  });

  it("returns nothing for blanks and for glasses that are not in the list", () => {
    expect(findGlass("")).toBeUndefined();
    expect(findGlass("   ")).toBeUndefined();
    expect(findGlass(null)).toBeUndefined();
    expect(findGlass(undefined)).toBeUndefined();
    expect(findGlass("Tiki skull")).toBeUndefined();
  });
});
