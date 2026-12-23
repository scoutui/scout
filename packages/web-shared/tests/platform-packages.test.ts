import { describe, expect, it } from "vitest";
import { isPlatformPackage, PLATFORM_PACKAGES } from "../src/platform-packages.js";

describe("isPlatformPackage", () => {
  it("names React Native's own packages as platform packages", () => {
    expect(isPlatformPackage("react-native")).toBe(true);
    expect(isPlatformPackage("react-native-web")).toBe(true);
  });

  it("leaves design-system and other UI packages alone", () => {
    for (const name of ["react-native-svg", "react-native-reanimated", "@expo/ui", "react", "@justeattakeaway/pie-button"]) {
      expect(isPlatformPackage(name), name).toBe(false);
    }
    expect(isPlatformPackage(undefined)).toBe(false);
    expect(isPlatformPackage(null)).toBe(false);
  });

  it("is a fixed list of package names", () => {
    expect(PLATFORM_PACKAGES).toEqual(["react-native", "react-native-web"]);
  });
});
