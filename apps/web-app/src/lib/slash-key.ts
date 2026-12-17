"use client";
import { useEffect } from "react";

let claim: (() => void) | null = null;

/** What the "/" key does on the page showing, or null when the page doesn't claim it and the key opens search. */
export const slashKeyClaim = () => claim;

/** Claims the "/" key while mounted: it calls `focus` instead of opening search. Null claims nothing. */
export function useSlashKey(focus: (() => void) | null): void {
  useEffect(() => {
    if (!focus) return;
    claim = focus;
    return () => {
      if (claim === focus) claim = null;
    };
  }, [focus]);
}
