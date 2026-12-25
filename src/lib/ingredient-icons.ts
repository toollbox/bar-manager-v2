// Bundled cartoon icons in public/images/ingredients, one per common ingredient.
// They are original artwork, so they need no entry in Settings → Photo credits.
// The file name is the ingredient name in lower case with dashes.
const ingredientIcons = new Set([
  "agave-syrup",
  "amaretto",
  "aromatic-bitters",
  "bourbon",
  "cocktail-cherries",
  "coconut-cream",
  "coffee-liqueur",
  "cognac",
  "cola",
  "cranberry-juice",
  "dark-rum",
  "dry-vermouth",
  "egg-white",
  "elderflower-liqueur",
  "espresso",
  "gin",
  "ginger-ale",
  "ginger-beer",
  "grapefruit-juice",
  "grenadine",
  "heavy-cream",
  "honey-syrup",
  "irish-cream",
  "irish-whiskey",
  "lemon-juice",
  "lemon-lime-soda",
  "lemon",
  "lime-juice",
  "lime",
  "maraschino-liqueur",
  "mezcal",
  "mint",
  "olives",
  "orange-aperitivo",
  "orange-bitters",
  "orange-juice",
  "orange-liqueur",
  "orange",
  "orgeat",
  "peach-schnapps",
  "pineapple-juice",
  "prosecco",
  "red-bitter-aperitivo",
  "reposado-tequila",
  "rye-whiskey",
  "scotch-whisky",
  "simple-syrup",
  "soda-water",
  "spiced-rum",
  "sweet-vermouth",
  "tequila",
  "tomato-juice",
  "tonic-water",
  "vodka",
  "white-rum",
]);

/** The bundled icon for an ingredient with this name, if there is one. */
export function getIngredientIcon(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return ingredientIcons.has(slug) ? `/images/ingredients/${slug}.png` : null;
}

/** A label on the 200 × 200 drawing: left, top, width, height. */
type LabelBox = readonly [number, number, number, number];

// Cartoon icons with an empty label in public/images/ingredient-defaults, one
// per kind of ingredient. The ingredient's name is written on the label.
const defaultIcons: Record<string, { file: string; label?: LabelBox }> = {
  Spirit: { file: "spirit", label: [62, 92, 76, 66] },
  Liqueur: { file: "liqueur", label: [59, 98, 82, 56] },
  "Wine & Fortified Wine": { file: "wine", label: [66, 120, 68, 48] },
  "Beer & Cider": { file: "beer", label: [68, 110, 64, 52] },
  "Non-Alcoholic Spirit": { file: "zero-proof", label: [64, 102, 72, 58] },
  Mixer: { file: "mixer", label: [68, 110, 64, 52] },
  Juice: { file: "juice", label: [58, 98, 84, 54] },
  Syrup: { file: "syrup", label: [66, 92, 68, 58] },
  Sweetener: { file: "syrup", label: [66, 92, 68, 58] },
  "Acid & Saline": { file: "acid", label: [64, 98, 72, 74] },
  Bitters: { file: "bitters", label: [64, 98, 72, 74] },
  "Puree & Concentrate": { file: "puree", label: [58, 98, 84, 54] },
  "Dairy & Alternatives": { file: "dairy", label: [64, 84, 72, 56] },
  "Fruit & Citrus": { file: "fruit" },
  "Herbs & Spices": { file: "herbs" },
  Garnish: { file: "garnish" },
  "Coffee & Tea": { file: "hot" },
  "Egg & Foaming Agent": { file: "egg" },
  "Water & Ice": { file: "ice" },
  Other: { file: "other", label: [62, 92, 76, 66] },
};

export type IconLabel = {
  size: number;
  lines: { text: string; x: number; y: number }[];
};

/** Places a name on an icon's label, one word per line, as large as it fits. */
function layOutLabel(name: string, [x, y, width, height]: LabelBox): IconLabel {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const longest = Math.max(1, ...words.map((word) => word.length));
  const size = Math.min(
    17,
    (width - 14) / (longest * 0.7),
    (height - 8) / (Math.max(words.length, 1) * 1.1),
  );
  // The artwork is drawn at 92% inside its frame.
  const scale = 0.92;
  return {
    size: size * scale,
    lines: words.map((word, index) => ({
      text: word.toUpperCase(),
      x: 8 + (x + width / 2) * scale,
      y:
        6 +
        (y +
          height / 2 +
          (index - (words.length - 1) / 2) * size * 1.12 +
          size * 0.36) *
          scale,
    })),
  };
}

/** The icon for an ingredient without its own: its category's, with its name. */
export function getDefaultIngredientIcon(name: string, category?: string) {
  const icon = defaultIcons[category ?? ""] ?? defaultIcons.Other;
  return {
    src: `/images/ingredient-defaults/${icon.file}.png`,
    label: icon.label ? layOutLabel(name, icon.label) : undefined,
  };
}

/**
 * The picture for an ingredient, or a product made from it, until someone adds
 * a photo: the ingredient's own icon, else the default one.
 */
export function getInventoryIcon(
  name: string,
  category?: string,
): { src: string; label?: IconLabel } {
  const src = getIngredientIcon(name);
  return src ? { src } : getDefaultIngredientIcon(name, category);
}
