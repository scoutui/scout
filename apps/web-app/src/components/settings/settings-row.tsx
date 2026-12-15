import type { ReactNode } from "react";

/** One row of a settings section: what it's about on the left and its buttons on the right, or below when they don't fit. */
export function SettingsRow({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-[1_1_15rem] text-sm">{children}</div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}
