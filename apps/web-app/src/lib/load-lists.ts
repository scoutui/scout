import { type ReadModelUnavailable, readModelTitle } from "@/lib/read-model-state";

/** Lists fetched by the browser, or the line that says why they can't be shown. */
export type Loaded<T> = { data: T } | { problem: string };

/** What each of `urls` answers, in order. `couldntLoad` is the problem when a fetch fails for no reason it can name. */
export async function loadLists<T extends unknown[]>(couldntLoad: string, ...urls: string[]): Promise<Loaded<T>> {
  try {
    const responses = await Promise.all(urls.map((url) => fetch(url)));
    const unavailable = responses.find((r) => r.status === 503);
    if (unavailable) {
      const { state } = (await unavailable.json()) as ReadModelUnavailable;
      return { problem: readModelTitle(state) };
    }
    if (responses.some((r) => !r.ok)) return { problem: couldntLoad };
    return { data: (await Promise.all(responses.map((r) => r.json()))) as T };
  } catch {
    return { problem: couldntLoad };
  }
}
