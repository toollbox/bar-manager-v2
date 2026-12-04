/**
 * Well-known bar glasses. `name` is what is stored on a cocktail, so it stays
 * short and readable ("Highball", "Coupe"). `paths` draw a simple outline in a
 * 48 x 64 box (stroke only), shared by every glass so they look like a set.
 */
export type Glass = {
  name: string;
  /** One line on what the glass is and what goes in it. */
  hint: string;
  /** Other spellings people (or older data) use for the same glass. */
  aliases?: string[];
  paths: string[];
};

export type GlassGroup = { title: string; glasses: Glass[] };

// Stem and foot shared by the stemmed glasses (from y=36 down to the table).
const stem = (from: number) => `M24 ${from} V54`;
const foot = "M16 58 H32";

export const GLASS_GROUPS: GlassGroup[] = [
  {
    title: "Tumblers",
    glasses: [
      {
        name: "Old fashioned",
        hint: "Short, wide and heavy. Spirits over a big ice cube.",
        aliases: ["double old fashioned", "dof"],
        paths: [
          "M9 22 L11.5 54 Q11.8 57 15 57 H33 Q36.2 57 36.5 54 L39 22 Z",
          "M11.2 48 H36.8",
        ],
      },
      {
        name: "Rocks",
        hint: "Short and slightly tapered. Whiskey, sours, drinks over ice.",
        aliases: ["lowball", "double rocks", "on the rocks"],
        paths: [
          "M12 26 L16.5 55 Q16.8 57 19 57 H29 Q31.2 57 31.5 55 L36 26 Z",
          "M13.4 35 H34.6",
        ],
      },
      {
        name: "Highball",
        hint: "Tall and straight. Spirit plus soda or tonic, like a Gin and Tonic.",
        aliases: ["long drink"],
        paths: [
          "M15 6 L16.5 55 Q16.7 57 19 57 H29 Q31.3 57 31.5 55 L33 6 Z",
          "M16.2 49 H31.8",
        ],
      },
      {
        name: "Collins",
        hint: "Taller and narrower than a highball. Tom Collins, Mojito.",
        paths: [
          "M17 3 L17.8 55 Q18 57 20 57 H28 Q30 57 30.2 55 L31 3 Z",
          "M17.7 50 H30.3",
        ],
      },
      {
        name: "Zombie",
        hint: "Very tall and slightly flared. Big tropical drinks.",
        paths: [
          "M13.5 3 L17.5 55 Q17.7 57 19.5 57 H28.5 Q30.3 57 30.5 55 L34.5 3 Z",
          "M17.2 50 H30.8",
        ],
      },
    ],
  },
  {
    title: "Cocktail stems",
    glasses: [
      {
        name: "Martini",
        hint: "The classic V shape. Martini, Cosmopolitan, anything served up.",
        aliases: ["cocktail", "cocktail glass", "cosmopolitan"],
        paths: ["M8 16 H40 L24 38 Z", stem(38), foot],
      },
      {
        name: "Coupe",
        hint: "Wide, shallow saucer. Daiquiri, Manhattan, Champagne cocktails.",
        aliases: ["champagne coupe", "coupette"],
        paths: [
          "M9 20 C9 31 15.5 37 24 37 C32.5 37 39 31 39 20 Z",
          stem(37),
          foot,
        ],
      },
      {
        name: "Nick and Nora",
        hint: "A small, deep bell. Stirred drinks served up.",
        aliases: ["nick & nora"],
        paths: [
          "M13 16 C13 30 18 36 24 36 C30 36 35 30 35 16 Z",
          stem(36),
          foot,
        ],
      },
      {
        name: "Margarita",
        hint: "Wide rim with a smaller lower bowl. Margaritas, often salted.",
        paths: [
          "M8 14 H40 C38 22 34 24 32 28 C30 33 28 34 24 34 C20 34 18 33 16 28 C14 24 10 22 8 14 Z",
          stem(34),
          foot,
        ],
      },
    ],
  },
  {
    title: "Tall and tropical",
    glasses: [
      {
        name: "Hurricane",
        hint: "Curvy and tall on a short stem. Hurricanes, Piña Coladas.",
        aliases: ["pina colada"],
        paths: [
          "M13 5 C13.5 19 21.5 22 22 33 C22.3 40 22 44 22 50 M35 5 C34.5 19 26.5 22 26 33 C25.7 40 26 44 26 50 M13 5 H35",
          "M22 50 H26",
          "M16.5 58 Q24 52 31.5 58",
        ],
      },
      {
        name: "Poco grande",
        hint: "A slimmer hurricane. Frozen and tropical drinks.",
        paths: [
          "M15 6 C15.5 20 21.5 22 22 32 C22.3 39 22 44 22 50 M33 6 C32.5 20 26.5 22 26 32 C25.7 39 26 44 26 50 M15 6 H33",
          "M22 50 H26",
          "M17 58 Q24 52 31 58",
        ],
      },
      {
        name: "Sling",
        hint: "Tall bowl on a short stem. Singapore Sling.",
        paths: [
          "M16 4 L17.5 38 Q24 43 30.5 38 L32 4 Z",
          "M24 41 V52",
          "M16.5 58 Q24 52 31.5 58",
        ],
      },
      {
        name: "Milkshake",
        hint: "Tall and flared, on a foot. Milkshakes and frozen cocktails.",
        paths: [
          "M13 5 C15 18 18 30 20 40 H28 C30 30 33 18 35 5 Z",
          "M24 40 V52",
          "M17 57 H31",
        ],
      },
    ],
  },
  {
    title: "Beer",
    glasses: [
      {
        name: "Pint",
        hint: "Wider at the top. Ales, lagers, shandies.",
        aliases: ["pint glass"],
        paths: ["M12 8 L15.5 55 Q15.7 57 18 57 H30 Q32.3 57 32.5 55 L36 8 Z"],
      },
      {
        name: "Pilsner",
        hint: "Tall and narrow, widening to the top. Light lagers.",
        paths: ["M13 4 L19.5 54 Q19.8 57 22 57 H26 Q28.2 57 28.5 54 L35 4 Z"],
      },
      {
        name: "Weizen",
        hint: "Curvy, with room for the foam. Wheat beers.",
        aliases: ["wheat beer"],
        paths: [
          "M16 5 C13 17 12 27 16 37 C18 43 18 51 17 55 Q17 57 19 57 H29 Q31 57 31 55 C30 51 30 43 32 37 C36 27 35 17 32 5 Z",
        ],
      },
      {
        name: "Beer mug",
        hint: "Heavy and handled. Any beer, served cold.",
        aliases: ["stein", "beer stein"],
        paths: [
          "M10 12 H32 V52 Q32 57 27 57 H15 Q10 57 10 52 Z",
          "M32 18 H38 Q42 18 42 22 V40 Q42 44 38 44 H32",
        ],
      },
      {
        name: "Pokal",
        hint: "Footed beer glass. Pilsners and specialty beers.",
        paths: [
          "M14 6 C13 18 16.5 26 18 34 H30 C31.5 26 35 18 34 6 Z",
          stem(34),
          foot,
        ],
      },
    ],
  },
  {
    title: "Wine and bubbles",
    glasses: [
      {
        name: "Red wine",
        hint: "Large, rounded bowl so the wine can breathe.",
        aliases: ["wine"],
        paths: [
          "M14 6 C10.5 20 14 34 24 36 C34 34 37.5 20 34 6 Z",
          stem(36),
          foot,
        ],
      },
      {
        name: "White wine",
        hint: "Narrower bowl to keep the wine cool.",
        paths: [
          "M16 5 C13 20 15.5 33 24 35 C32.5 33 35 20 32 5 Z",
          stem(35),
          foot,
        ],
      },
      {
        name: "Balloon wine",
        hint: "Very large and round. Big reds, and Gin and Tonics in Spain.",
        aliases: ["balloon", "copa"],
        paths: [
          "M17 10 C6 18 8 36 24 38 C40 36 42 18 31 10 Z",
          stem(38),
          foot,
        ],
      },
      {
        name: "Wine tasting",
        hint: "Small, tulip-shaped. Tasting flights.",
        paths: [
          "M18 8 C15.5 20 17 32 24 34 C31 32 32.5 20 30 8 Z",
          stem(34),
          foot,
        ],
      },
      {
        name: "Sherry",
        hint: "A small, narrow tulip. Sherry and fortified wines.",
        aliases: ["copita"],
        paths: [
          "M19 12 C17 22 18.5 30 24 32 C29.5 30 31 22 29 12 Z",
          stem(32),
          foot,
        ],
      },
      {
        name: "Champagne flute",
        hint: "Tall and slim to keep bubbles lively. Sparkling wine, Mimosas.",
        aliases: ["flute"],
        paths: [
          "M19.5 3 C19 20 20 31 24 35 C28 31 29 20 28.5 3 Z",
          stem(35),
          foot,
        ],
      },
      {
        name: "Goblet",
        hint: "A broad bowl on a short stem. Water, beer and wine.",
        paths: [
          "M12 14 H36 C37 28 32 37 24 37 C16 37 11 28 12 14 Z",
          stem(37),
          foot,
        ],
      },
    ],
  },
  {
    title: "Spirits and small pours",
    glasses: [
      {
        name: "Brandy snifter",
        hint: "A wide bowl that narrows at the top. Cognac, brandy.",
        aliases: ["snifter", "cognac"],
        paths: [
          "M17 16 C7 26 9 42 20 44 H28 C39 42 41 26 31 16 Z",
          "M24 44 V52",
          "M16 57 H32",
        ],
      },
      {
        name: "Whisky tulip",
        hint: "A stemless tulip that gathers the aroma. Neat whisky.",
        aliases: ["whiskey tulip", "tulip", "glencairn"],
        paths: ["M17 12 C14 24 14 40 19 55 H29 C34 40 34 24 31 12 Z"],
      },
      {
        name: "Cordial",
        hint: "Tiny stemmed glass. Liqueurs.",
        paths: [
          "M19.5 20 C19.5 30 21 34 24 36 C27 34 28.5 30 28.5 20 Z",
          "M24 36 V52",
          "M18 57 H30",
        ],
      },
      {
        name: "Grappa",
        hint: "Slim and delicate. Grappa and other eaux-de-vie.",
        paths: [
          "M20.5 12 C19 22 21 28 22.5 34 H25.5 C27 28 29 22 27.5 12 Z",
          "M24 34 V52",
          "M18 57 H30",
        ],
      },
      {
        name: "Absinthe",
        hint: "A bowl with a reservoir at the bottom. Absinthe served with water.",
        paths: [
          "M16 14 C16 22 21 24 21.5 30 H26.5 C27 24 32 22 32 14 Z",
          "M24 30 V52",
          "M18 57 H30",
        ],
      },
      {
        name: "Vodka",
        hint: "A small stemmed glass for chilled vodka.",
        paths: [
          "M19 26 H29 L26.5 38 H21.5 Z",
          "M24 38 V51",
          "M18 57 H30",
        ],
      },
      {
        name: "Shooter",
        hint: "A tall small glass for layered or mixed shots.",
        paths: ["M19 28 L20 55 Q20.2 57 22 57 H26 Q27.8 57 28 55 L29 28 Z"],
      },
      {
        name: "Shot",
        hint: "A short, thick glass for one measure of spirit.",
        aliases: ["shot glass"],
        paths: [
          "M17 36 L18.5 55 Q18.7 57 21 57 H27 Q29.3 57 29.5 55 L31 36 Z",
          "M17.7 50 H30.3",
        ],
      },
    ],
  },
  {
    title: "Mugs and specialty",
    glasses: [
      {
        name: "Copper mug",
        hint: "A metal mug that stays icy. Moscow Mule.",
        aliases: ["moscow mule mug", "mule mug"],
        paths: [
          "M11 16 H33 L31 54 Q30.8 57 28 57 H16 Q13.2 57 13 54 Z",
          "M32.2 24 H37 Q41 24 41 28 V38 Q41 42 37 42 H31.6",
          "M11.4 22 H32.6",
        ],
      },
      {
        name: "Julep cup",
        hint: "A footed metal cup that frosts over. Mint Julep.",
        aliases: ["julep"],
        paths: [
          "M12 16 H36 L32.5 46 H15.5 Z",
          "M24 46 V52",
          "M17 57 H31",
        ],
      },
      {
        name: "Irish coffee",
        hint: "A clear footed mug with a handle. Irish coffee and hot drinks.",
        aliases: ["irish coffee glass", "hot toddy"],
        paths: [
          "M14 12 H34 L33 34 Q24 41 15 34 Z",
          "M34 16 H38 Q42 16 42 20 Q42 26 35.5 26",
          "M24 38 V52",
          "M17 57 H31",
        ],
      },
    ],
  },
];

export const ALL_GLASSES: Glass[] = GLASS_GROUPS.flatMap((group) => group.glasses);

/** Same glass spelled differently: case, spacing and a trailing "glass" don't matter. */
function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9&\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/ glass$/, "");
}

/**
 * Finds the glass a stored value refers to, matching the name or a known alias.
 * Returns undefined for anything not in the list, such as older free-text values.
 */
export function findGlass(value: string | null | undefined): Glass | undefined {
  if (!value) return undefined;
  const wanted = normalize(value);
  if (!wanted) return undefined;
  return ALL_GLASSES.find(
    (glass) =>
      normalize(glass.name) === wanted ||
      glass.aliases?.some((alias) => normalize(alias) === wanted),
  );
}
