"use client";

import type { ComponentProps } from "react";

/**
 * A select that submits its form as soon as a different option is chosen, so
 * pickers such as the location switcher need no separate button. Pair it with a
 * `<noscript>` submit button for browsers without JavaScript.
 */
export function AutoSubmitSelect(props: ComponentProps<"select">) {
  return (
    <select
      {...props}
      onChange={(event) => {
        props.onChange?.(event);
        event.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
