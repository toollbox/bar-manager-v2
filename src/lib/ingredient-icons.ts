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
