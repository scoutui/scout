import { describe, it, expect, beforeAll } from "vitest";
import type { ScanArtifact } from "@scoutui/scan-format";
import { scanFixture } from "../helpers/stage-fixture.js";

// installed-typings renders components from `@example/typings-ui`, whose
// typings extend `@types/react`'s attributes and `@example/typings-primitive`'s
// `asChild`, and the default export of `@example/typings-legacy`, whose
// typings declare their module by name and whose build is CommonJS. The
// fixture's `typescript` loads the real one from SCOUT_TEST_TYPESCRIPT.

describe("integration: installed-typings fixture", () => {
  let scan: ScanArtifact;

  beforeAll(async () => {
    process.env.SCOUT_TEST_TYPESCRIPT ??= require.resolve("typescript");
    ({ artifact: scan } = await scanFixture("installed-typings", { args: ["--quiet"] }));
  }, 30_000);

  const declaredOf = (packageName: string, exportName: string) =>
    scan.components.find((c) => c.identity.kind === "package-export" && c.identity.packageName === packageName && c.identity.exportName === exportName);

  it.each([
    [
      "Button: its own props and a same-scope package's, and defaults from its destructured parameter",
      "@example/typings-ui",
      "Button",
      {
        props: {
          label: { required: true },
          variant: { required: false, default: "solid" },
          size: { required: false, hasDefault: false },
          asChild: { required: false, default: false },
        },
        hasRest: true,
        source: "types",
      },
    ],
    [
      "Root: an alias of a component a renamed forwardRef wraps, with defaults from a destructure in its body",
      "@example/typings-ui",
      "Root",
      {
        props: {
          open: { required: false, hasDefault: false },
          modal: { required: false, default: true },
          onOpenChange: { required: false, hasDefault: false },
          asChild: { required: false },
        },
        hasRest: true,
        source: "types",
      },
    ],
    [
      "Link: every member of a union, required only where every member requires it",
      "@example/typings-ui",
      "Link",
      { props: { href: { required: false }, external: { required: false, default: false }, onPress: { required: false } }, hasRest: false, source: "types" },
    ],
    [
      "Toggle: a class's constructor props, with an index signature",
      "@example/typings-ui",
      "Toggle",
      { props: { pressed: { required: true }, onPressedChange: { required: false } }, hasRest: true, source: "types" },
    ],
    [
      "QrCode: a module the typings declare by name, with a CommonJS build that gives no defaults",
      "@example/typings-legacy",
      "default",
      { props: { value: { required: true }, size: { required: false } }, hasRest: true, source: "types" },
    ],
  ])("reads %s", (_title, packageName, exportName, declared) => {
    expect(declaredOf(packageName, exportName)?.declared).toEqual(declared);
  });

  it.each([
    ["whose props all come from another package", "Box"],
    ["whose typings are TypeScript source, not a declaration file", "Chip"],
  ])("reads nothing for a component %s", (_title, exportName) => {
    const component = declaredOf("@example/typings-ui", exportName);
    expect([component !== undefined, component?.declared]).toEqual([true, undefined]);
  });
});
