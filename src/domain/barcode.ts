import { ML_PER_US_FL_OZ, type BaseUnit } from "./units";

/**
 * Product barcodes (EAN-8, UPC-A, EAN-13, GTIN-14) are digits only. Scanners
 * and pasted text sometimes add spaces or dashes, which are dropped here.
 * Returns null when what is left cannot be a product barcode.
 */
export function cleanBarcode(raw: string | null | undefined) {
  const digits = (raw ?? "").replace(/[\s-]/g, "");
  return /^\d{8}$|^\d{12,14}$/.test(digits) ? digits : null;
}

/** True when the last digit matches the GTIN check digit rule. */
export function hasValidCheckDigit(barcode: string) {
  const digits = [...barcode].map(Number);
  const check = digits.pop();
  let sum = 0;
  digits.reverse().forEach((digit, index) => {
    sum += digit * (index % 2 === 0 ? 3 : 1);
  });
  return (10 - (sum % 10)) % 10 === check;
}

/**
 * Codes starting with 2 are printed by shops for their own use, so no public
 * product database can know them.
 */
export function isShopBarcode(barcode: string) {
  return /^2\d{11,12}$|^02\d{11}$/.test(barcode);
}

export type ParsedSize = { amount: number; baseUnit: BaseUnit };

const SIZE_UNITS: Record<string, { baseUnit: BaseUnit; factor: number }> = {
  ml: { baseUnit: "ml", factor: 1 },
  cl: { baseUnit: "ml", factor: 10 },
  dl: { baseUnit: "ml", factor: 100 },
  l: { baseUnit: "ml", factor: 1000 },
  litre: { baseUnit: "ml", factor: 1000 },
  liter: { baseUnit: "ml", factor: 1000 },
  "fl oz": { baseUnit: "ml", factor: ML_PER_US_FL_OZ },
  floz: { baseUnit: "ml", factor: ML_PER_US_FL_OZ },
  oz: { baseUnit: "g", factor: 28.349523125 },
  g: { baseUnit: "g", factor: 1 },
  kg: { baseUnit: "g", factor: 1000 },
};

/** Reads package sizes such as "750 ml", "70cl", "1.75 L" or "25.4 fl oz". */
export function parseSize(text: string | null | undefined): ParsedSize | null {
  const match = (text ?? "")
    .trim()
    .toLowerCase()
    .replace(",", ".")
    .match(/^(\d+(?:\.\d+)?)\s*(fl\.?\s?oz|[a-z]+)\b/);
  if (!match) return null;
  const unit = SIZE_UNITS[match[2].replace(/\./g, "").replace(/\s+/g, " ")];
  const amount = Number(match[1]) * (unit?.factor ?? 0);
  if (!unit || !(amount > 0)) return null;
  return { amount: Math.round(amount * 100) / 100, baseUnit: unit.baseUnit };
}

export type ProductGuess = {
  brand: string;
  name: string;
  size: ParsedSize | null;
  /** Words from the lookup that help pick the ingredient, such as "vodka". */
  hints: string;
};

/**
 * Reads an Open Food Facts product answer. Returns null when the barcode is
 * not in their database or has no usable name.
 */
export function parseOpenFoodFacts(data: unknown): ProductGuess | null {
  const answer = data as {
    status?: number;
    product?: Record<string, unknown>;
  } | null;
  if (!answer || answer.status !== 1 || !answer.product) return null;
  const text = (value: unknown) =>
    typeof value === "string" ? value.trim() : "";
  const product = answer.product;
  // Brands come as "Smirnoff, Diageo": the first one is the label on the bottle.
  const brand = text(product.brands).split(",")[0].trim();
  let name = text(product.product_name_en) || text(product.product_name);
  if (!name && !brand) return null;
  // Names often repeat the brand, such as "Smirnoff No. 21 Vodka".
  if (brand && name.toLowerCase().startsWith(brand.toLowerCase())) {
    name = name.slice(brand.length).replace(/^[\s,:-]+/, "");
  }
  return {
    brand,
    name,
    size: parseSize(text(product.quantity)),
    hints: [
      text(product.product_name),
      text(product.generic_name),
      text(product.categories),
    ]
      .join(" ")
      .toLowerCase(),
  };
}

const TITLE_SIZE = /\b\d+(?:[.,]\d+)?\s*(?:ml|cl|l|litre|liter|fl\.?\s?oz)\b/i;

/**
 * Reads a UPCitemdb answer. Its titles are shop listings, such as "Maker's
 * Mark Bourbon Whisky, 750mL", so the size is usually inside the title. When
 * the main title misspells the brand, a shop title that has it right is used.
 */
export function parseUpcItemDb(data: unknown): ProductGuess | null {
  const items = (data as { items?: unknown } | null)?.items;
  const item = Array.isArray(items)
    ? (items[0] as Record<string, unknown> | undefined)
    : undefined;
  if (!item) return null;
  const text = (value: unknown) =>
    typeof value === "string" ? value.trim() : "";
  const listedBrand = text(item.brand);
  const offers = Array.isArray(item.offers) ? item.offers : [];
  const titles = [
    text(item.title),
    ...offers.map((offer) =>
      text((offer as { title?: unknown } | null)?.title),
    ),
  ].filter(Boolean);
  const startsWithBrand = (title: string) =>
    title.toLowerCase().startsWith(listedBrand.toLowerCase());
  const title = titles.find(startsWithBrand) ?? titles[0] ?? "";
  if (!title && !listedBrand) return null;

  // Brands are often in capitals; the title has the normal spelling.
  const branded = listedBrand !== "" && startsWithBrand(title);
  const brand = branded ? title.slice(0, listedBrand.length) : listedBrand;
  const name = (branded ? title.slice(listedBrand.length) : title)
    .replace(TITLE_SIZE, " ")
    .replace(/\bbottle\s*$/i, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,:-]+|[\s,:-]+$/g, "");
  const sizeText = [title, ...titles]
    .map((value) => value.match(TITLE_SIZE)?.[0])
    .find(Boolean);
  return {
    brand,
    name,
    size: parseSize(sizeText) ?? parseSize(text(item.size)),
    // The description is left out: it often names mixers, such as tonic.
    hints: `${titles[0] ?? ""} ${text(item.category)}`.toLowerCase(),
  };
}

/** The ingredient whose name best appears in the lookup words, if any. */
export function suggestIngredient<T extends { id: string; name: string }>(
  hints: string,
  ingredients: T[],
): T | null {
  const haystack = ` ${hints.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  let best: T | null = null;
  for (const ingredient of ingredients) {
    const needle = ingredient.name.toLowerCase().replace(/[^a-z0-9]+/g, " ");
    if (!needle.trim() || !haystack.includes(` ${needle.trim()} `)) continue;
    // Prefer the most specific (longest) match: "Gin" vs "London Dry Gin".
    if (!best || ingredient.name.length > best.name.length) best = ingredient;
  }
  return best;
}

function words(text: string) {
  return new Set(
    text
      .normalize("NFKD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
}

function within(part: Set<string>, whole: Set<string>) {
  return part.size > 0 && [...part].every((word) => whole.has(word));
}

/**
 * Orders products that could be the scanned bottle. A product is likely when
 * its brand agrees with the lookup; more shared name words rank higher. The
 * rest keep their order.
 */
export function rankBarcodeMatches<T extends { brand: string; name: string }>(
  guess: { brand: string; name: string } | null,
  products: T[],
): (T & { likely: boolean })[] {
  const guessBrand = words(guess?.brand ?? "");
  const guessName = words(guess?.name ?? "");
  const guessAll = new Set([...guessBrand, ...guessName]);
  return products
    .map((product) => {
      const brand = words(product.brand);
      const name = [...words(product.name)];
      const likely = within(brand, guessAll) || within(guessBrand, brand);
      const shared = name.filter((word) => guessAll.has(word)).length;
      return {
        product: { ...product, likely },
        score: likely ? 1 + shared / Math.max(name.length, 1) : 0,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ product }) => product);
}
