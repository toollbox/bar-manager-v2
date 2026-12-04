const FONT = "var(--font-brand), Georgia, serif";

// A trailing word like "DEV" marks a test copy; it is shown as a small tag.
const ENVIRONMENT = /^(.*?)\s+(dev|staging|test|qa)$/i;
const ARTICLE = /^(the|a|an)\s+(.+)$/i;

/** Splits a workspace name into its small lead-in word, main name and test tag. */
export function parseBrandName(name: string) {
  const full = name.trim();
  const env = ENVIRONMENT.exec(full);
  const withoutEnv = env ? env[1] : full;
  const article = ARTICLE.exec(withoutEnv);
  return {
    lead: article ? article[1].toUpperCase() : null,
    main: article ? article[2] : withoutEnv,
    tag: env ? env[2].toUpperCase() : null,
  };
}

/** Two capital letters for the seal: the first letters of the first two main words. */
export function monogram(main: string) {
  const words = main.split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "").slice(0, 2);
  return letters.toUpperCase() || "B";
}

/** The coin: the bar's initials inside a gold double ring, in the theme's accent color. */
export function BrandLogo({ name }: { name: string }) {
  return (
    <svg aria-hidden="true" className="size-11 shrink-0" viewBox="0 0 48 48">
      <circle
        className="fill-accent"
        cx="24"
        cy="24"
        r="22"
        stroke="#d9b45a"
        strokeWidth="2.5"
      />
      <circle
        cx="24"
        cy="24"
        r="17.5"
        fill="none"
        stroke="#d9b45a"
        strokeWidth="1"
      />
      <text
        className="fill-accent-foreground"
        fontSize="15"
        fontWeight="700"
        style={{ fontFamily: FONT }}
        textAnchor="middle"
        x="24"
        y="29.5"
      >
        {monogram(parseBrandName(name).main)}
      </text>
    </svg>
  );
}

/** The bar's name, stacked: a small "THE" over the main name in bold serif. */
export function BrandName({ name }: { name: string }) {
  const { lead, main, tag } = parseBrandName(name);
  return (
    <div
      className="flex min-w-0 flex-col leading-[1.05]"
      style={{ fontFamily: FONT }}
      title={name}
    >
      {lead ? (
        <span className="text-xs tracking-[0.2em] text-muted-foreground">
          {lead}
        </span>
      ) : null}
      <p className="min-w-0 truncate text-[22px] font-bold text-accent-strong">
        {main}
        {tag ? (
          <span
            className="ml-2 rounded-full bg-accent-strong px-2 py-0.5 align-middle text-[11px] font-medium tracking-normal text-surface"
            style={{ fontFamily: "var(--font-sans)" }}
          >
            {tag}
          </span>
        ) : null}
      </p>
    </div>
  );
}
