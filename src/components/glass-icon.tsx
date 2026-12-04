import type { Glass } from "@/domain/glassware";

// Shown for an unrecognised or missing glass: a plain, neutral tumbler.
const GENERIC = ["M13 18 L16 54 Q16.3 57 19 57 H29 Q31.7 57 32 54 L35 18 Z"];

/** A glass drawn as a simple outline. Takes its color from the surrounding text. */
export function GlassIcon({
  glass,
  height = 40,
  className,
}: {
  glass?: Glass;
  height?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={height}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      viewBox="0 0 48 64"
      width={(height * 48) / 64}
    >
      {(glass?.paths ?? GENERIC).map((d) => (
        <path d={d} key={d} />
      ))}
    </svg>
  );
}
