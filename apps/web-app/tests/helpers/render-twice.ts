import type { ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { vi } from "vitest";

/** The HTML `ui` renders at `now`, as the server does, then a minute later, as the browser may. */
export function renderAMinuteApart(ui: ReactElement, now: Date): [server: string, browser: string] {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(now);
    const server = renderToString(ui);
    vi.setSystemTime(now.getTime() + 60_000);
    return [server, renderToString(ui)];
  } finally {
    vi.useRealTimers();
  }
}
