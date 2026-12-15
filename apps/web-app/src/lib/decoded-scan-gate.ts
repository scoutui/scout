let last: Promise<void> = Promise.resolve();

/** Lets one caller at a time in this process hold a decoded scan, in the order they arrive. */
export const decodedScanGate = {
  /** Runs `work` once every earlier caller's work has finished, and resolves with its result. */
  hold<T>(work: () => Promise<T>): Promise<T> {
    const held = last.then(work);
    last = held.then(() => {}, () => {});
    return held;
  },
};
