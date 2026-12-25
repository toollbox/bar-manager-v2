import { ML_PER_US_FL_OZ, type BaseUnit } from "./units";

/** A US shot, and a glass of a soft drink served with ice. */
export const SHOT_ML = 1.5 * ML_PER_US_FL_OZ;
export const GLASS_ML = 8 * ML_PER_US_FL_OZ;
/** A standard glass of wine. */
export const WINE_GLASS_ML = 5 * ML_PER_US_FL_OZ;
/** Up to this size a package is one person's can; above it, a bottle. */
const CAN_MAX_ML = 500;

export const servingKinds = [
  "shot",
  "double",
  "glass",
  "can",
  "bottle",
  "custom",
] as const;
export type ServingKind = (typeof servingKinds)[number];
export type ServingGroup = "shots" | "glasses";
export type Serving = {
  kind: Exclude<ServingKind, "custom">;
  label: string;
  /** In the product's base unit. */
  amount: number;
};

const SHOT_CATEGORIES = ["spirit", "liqueur", "non-alcoholic spirit"];
const WINE = "wine & fortified wine";
// Used inside drinks, not served on their own.
const NOT_SERVED = [
  "syrup",
  "sweetener",
  "acid & saline",
  "bitters",
  "fruit & citrus",
  "herbs & spices",
  "garnish",
  "dairy & alternatives",
  "puree & concentrate",
  "egg & foaming agent",
];

/** Where a product is listed on the Service page; null when it is not served. */
export function servingGroup(
  category: string,
  baseUnit: BaseUnit,
): ServingGroup | null {
  const key = category.trim().toLowerCase();
  if (baseUnit === "g" || NOT_SERVED.includes(key)) return null;
  if (SHOT_CATEGORIES.includes(key)) return baseUnit === "ml" ? "shots" : null;
  return "glasses";
}

/** The ways to serve a product, with the usual one first. */
export function servingsFor(product: {
  category: string;
  baseUnit: BaseUnit;
  bottleSize: number | null;
}): Serving[] {
  const group = servingGroup(product.category, product.baseUnit);
  if (!group) return [];
  if (group === "shots")
    return [
      { kind: "shot", label: "Shot", amount: SHOT_ML },
      { kind: "double", label: "Double", amount: SHOT_ML * 2 },
    ];
  // Counted items, such as cans tracked one by one.
  if (product.baseUnit === "each")
    return [{ kind: "can", label: "Can", amount: 1 }];

  const wine = product.category.trim().toLowerCase() === WINE;
  const glass: Serving = {
    kind: "glass",
    label: "Glass",
    amount: wine ? WINE_GLASS_ML : GLASS_ML,
  };
  const size = product.bottleSize;
  if (!size) return [glass];
  return !wine && size <= CAN_MAX_ML
    ? [{ kind: "can", label: "Whole can", amount: size }, glass]
    : [glass, { kind: "bottle", label: "Whole bottle", amount: size }];
}

/** How many servings the stock allows, at most 100 at once. */
export function maxServings(stock: number, amount: number) {
  if (!(amount > 0) || !(stock > 0)) return 0;
  // The small allowance keeps 3 × 0.1 from counting as less than 0.3.
  return Math.min(100, Math.floor(stock / amount + 1e-9));
}

/** "2 shots", "1 can", "3 glasses": what the Serve button says. */
export function servingCount(kind: ServingKind, count: number) {
  const [one, many] = {
    shot: ["shot", "shots"],
    double: ["double", "doubles"],
    glass: ["glass", "glasses"],
    can: ["can", "cans"],
    bottle: ["bottle", "bottles"],
    custom: ["drink", "drinks"],
  }[kind];
  return `${count} ${count === 1 ? one : many}`;
}
