/**
 * One look for every small control in the two header bars: same height, same
 * pill shape, same border and type size. Colors change only for status badges.
 */
export const pillBase =
  "inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-sm font-medium";

/** A neutral outlined pill: sign out, the workspace picker, the role. */
export const pillClass = `${pillBase} border border-border bg-surface text-secondary`;
