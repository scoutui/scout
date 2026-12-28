import { describe, it, expect, beforeAll } from "vitest";
import type { ScanArtifact } from "@scoutui/scan-format";
import { scanFixture } from "../helpers/stage-fixture.js";

/**
 * A React Native app with platform files. `Button` has `.ios`, `.android` and plain (web) entries, `Card` has
 * `.native` and plain ones, and one import of each goes through the tsconfig `#/*` alias. The fixture scans once per
 * platform: iOS and Android through their tsconfigs' `moduleSuffixes`, the web through `moduleSuffixes` in
 * scout.config.json, and once with no suffixes at all, which is how a scan read the app before suffixes were honoured.
 */
type Scan = ScanArtifact;

const declaredIn = (scan: Scan, filePath: string) =>
  scan.components.find((c) => c.identity.kind === "repository-declaration" && c.identity.filePath === filePath);

const uses = (scan: Scan, filePath: string) => declaredIn(scan, filePath)?.stats.occurrenceCount ?? 0;

const fromPackage = (scan: Scan, packageName: string, exportName: string) =>
  scan.components.find((c) => c.identity.kind === "package-export" && c.identity.packageName === packageName && c.identity.exportName === exportName);

const unresolved = (scan: Scan) => scan.occurrences.filter((o) => o.resolution.status !== "resolved");

const BUTTON = "src/components/Button";
const CARD = "src/components/Card";

describe("integration: React Native platform files", () => {
  const scans: Record<"ios" | "android" | "web" | "plain", Scan> = {} as never;

  beforeAll(async () => {
    const scan = async (config: string) => (await scanFixture("react-native-app", { args: ["--quiet", "--config", config] })).artifact;
    [scans.ios, scans.android, scans.web, scans.plain] = await Promise.all([
      scan("scout.config.json"),
      scan("scout.android.config.json"),
      scan("scout.web.config.json"),
      scan("scout.plain.config.json"),
    ]);
  }, 180_000);

  it("iOS (tsconfig moduleSuffixes) uses the .ios button and the .native card, through relative and aliased imports", () => {
    expect(uses(scans.ios, `${BUTTON}/index.ios.tsx`)).toBe(2);
    expect(uses(scans.ios, `${BUTTON}/index.android.tsx`)).toBe(0);
    expect(uses(scans.ios, `${BUTTON}/index.tsx`)).toBe(0);
    expect(uses(scans.ios, `${CARD}/index.native.tsx`)).toBe(1);
    expect(uses(scans.ios, `${CARD}/index.tsx`)).toBe(0);
  });

  it("Android uses the .android button and the same .native card", () => {
    expect(uses(scans.android, `${BUTTON}/index.android.tsx`)).toBe(2);
    expect(uses(scans.android, `${BUTTON}/index.ios.tsx`)).toBe(0);
    expect(uses(scans.android, `${CARD}/index.native.tsx`)).toBe(1);
  });

  it("the web (scout.config moduleSuffixes, no .web files) falls back to the plain entries", () => {
    expect(uses(scans.web, `${BUTTON}/index.tsx`)).toBe(2);
    expect(uses(scans.web, `${BUTTON}/index.ios.tsx`)).toBe(0);
    expect(uses(scans.web, `${CARD}/index.tsx`)).toBe(1);
    expect(uses(scans.web, `${CARD}/index.native.tsx`)).toBe(0);
  });

  it("without suffixes every import goes to the plain entry, as before: the platform files look unused", () => {
    expect(uses(scans.plain, `${BUTTON}/index.tsx`)).toBe(2);
    expect(uses(scans.plain, `${BUTTON}/index.ios.tsx`)).toBe(0);
    expect(uses(scans.plain, `${CARD}/index.tsx`)).toBe(1);
    expect(uses(scans.plain, `${CARD}/index.native.tsx`)).toBe(0);
  });

  it("each platform's scan resolves every use", () => {
    for (const scan of Object.values(scans)) expect(unresolved(scan)).toEqual([]);
  });

  it("react-native's primitives are recorded as the package's components, under the react framework", () => {
    for (const scan of [scans.ios, scans.android]) {
      // Every scanned file counts, whichever platform it serves: App (View, Text, Pressable), Profile (View, Text),
      // each of the three Buttons (Pressable, Text) and the native Card (View, Text). The web Card renders HTML.
      expect(fromPackage(scan, "react-native", "View")?.stats.occurrenceCount).toBe(3);
      expect(fromPackage(scan, "react-native", "Pressable")?.stats.occurrenceCount).toBe(4);
      expect(fromPackage(scan, "react-native", "Text")?.stats.occurrenceCount).toBe(6);
      expect(fromPackage(scan, "react-native", "View")?.framework).toBe("react");
    }
  });
});
