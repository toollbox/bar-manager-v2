"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Brings a just-opened card into view if it is partly off screen. */
export function ScrollOnMount({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return <div ref={ref}>{children}</div>;
}
