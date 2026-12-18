"use client";
import { useEffect } from "react";
import { addRecentPage, type RecentPage } from "@/lib/recent-pages";

/** Adds the detail page it's on to the pages search lists under Recent. */
export function RememberPage({ type, id, name, repoId }: RecentPage) {
  useEffect(() => addRecentPage({ type, id, name, repoId }), [type, id, name, repoId]);
  return null;
}
