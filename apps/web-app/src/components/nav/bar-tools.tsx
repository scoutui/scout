"use client";
import { createContext, type ReactNode, useContext } from "react";

const BarTools = createContext<ReactNode>(null);

/** Puts `tools` in the `ContextBar` among its children, from the component that holds their state. */
export function WithBarTools({ tools, children }: { tools: ReactNode; children: ReactNode }) {
  return <BarTools value={tools}>{children}</BarTools>;
}

/** Where a `ContextBar` shows the tools of the page below it. From `xl` they share its row. */
export function BarToolsSlot() {
  return useContext(BarTools);
}
