import { describe, it, expect } from "vitest";
import { platformSummary, withoutPlatform } from "@/lib/platform-components";

const row = (packageName: string | null, uses: number) => ({ packageName, uses });
const rows = [row("react-native", 3038), row("@acme/ui", 687), row(null, 12), row("react-native-web", 4), row("react-native-svg", 395)];

describe("platform components", () => {
  it("counts only platform packages' rows and their uses", () => {
    expect(platformSummary(rows, (r) => r.uses)).toEqual({ count: 2, uses: 3042 });
  });

  it("leaves platform rows out while hidden, keeping order and look-alike packages", () => {
    expect(withoutPlatform(rows, false).map((r) => r.packageName)).toEqual(["@acme/ui", null, "react-native-svg"]);
  });

  it("returns the same rows when shown or when there is nothing to leave out", () => {
    expect(withoutPlatform(rows, true)).toBe(rows);
    const web = [row("@acme/ui", 1)];
    expect(withoutPlatform(web, false)).toBe(web);
    expect(platformSummary(web, (r) => r.uses)).toEqual({ count: 0, uses: 0 });
  });
});
