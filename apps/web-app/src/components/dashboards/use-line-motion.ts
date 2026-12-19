"use client";
import { useEffect, useState } from "react";

const MOVE_MS = 200;

/**
 * Recharts' animation props for a chart's lines. They move to their new shape when `shape` changes, and take it at once
 * on load and when anything else redraws them, such as a search. Under reduced motion they never move.
 */
export function useLineMotion(shape: string) {
  const [settled, setSettled] = useState(shape);
  useEffect(() => {
    if (settled === shape) return;
    const timer = setTimeout(() => setSettled(shape), 2 * MOVE_MS);
    return () => clearTimeout(timer);
  }, [settled, shape]);
  return {
    isAnimationActive: settled === shape ? false : "auto",
    animationDuration: MOVE_MS,
    animationEasing: "ease-out",
  } as const;
}
