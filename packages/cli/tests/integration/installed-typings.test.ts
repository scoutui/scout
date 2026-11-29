import { join } from "node:path";
import { describe, it, expect, beforeAll } from "vitest";
import type { ScanArtifact } from "@scoutui/scan-format";
import { scanFixture } from "../helpers/stage-fixture.js";

// installed-typings renders components from `@example/typings-ui`, whose
// typings extend `@types/react`'s attributes and `@example/typings-primitive`'s
// `asChild`; the default export of `@example/typings-legacy`, whose typings
// declare their module by name and whose build is CommonJS; and the default
// export of `@example/typings-cjs`, whose typings use `export =`. The
// fixture's `typescript` loads the compiler from SCOUT_TEST_TYPESCRIPT, and its
// `@typescript/typescript6` from SCOUT_TEST_TYPESCRIPT6.

const realTypeScript = require.resolve("typescript");
const standIn = (name: string) => join(import.meta.dirname, "../fixtures/typescript-stand-ins", name);

describe("integration: installed-typings fixture", () => {
  let scan: ScanArtifact;

  beforeAll(async () => {
    ({ artifact: scan } = await scanFixture("installed-typings", { args: ["--quiet"], env: envWith({ SCOUT_TEST_TYPESCRIPT: realTypeScript }) }));
  }, 30_000);

  const componentOf = (artifact: ScanArtifact, packageName: string, exportName: string) =>
    artifact.components.find((c) => c.identity.kind === "package-export" && c.identity.packageName === packageName && c.identity.exportName === exportName);

  it.each([
    [
      "Button: its own props, a same-scope package's and `children`, with defaults from its destructured parameter",
      "@example/typings-ui",
      "Button",
      {
        props: {
          label: { required: true },
          variant: { required: false, default: "solid" },
          size: { required: false, hasDefault: false },
          children: { required: false },
          asChild: { required: false, default: false },
        },
        hasRest: true,
        source: "types",
      },
    ],
    [
      "Root: an alias of a component a renamed forwardRef wraps, with defaults from a destructure in its body, and `ref` left out",
      "@example/typings-ui",
      "Root",
      {
        props: {
          open: { required: false, hasDefault: false },
          modal: { required: false, default: true },
          onOpenChange: { required: false, hasDefault: false },
          asChild: { required: false },
        },
        hasRest: false,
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
      "Badge: props a mapped type in its own package gives",
      "@example/typings-ui",
      "Badge",
      { props: { tone: { required: false, default: "neutral" }, size: { required: false }, label: { required: true, hasDefault: false } }, hasRest: false, source: "types" },
    ],
    [
      "Portal: only `children`, declared in its own package",
      "@example/typings-ui",
      "Portal",
      { props: { children: { required: false, hasDefault: false } }, hasRest: false, source: "types" },
    ],
    [
      "QrCode: a module the typings declare by name, with a CommonJS build that gives no defaults",
      "@example/typings-legacy",
      "default",
      { props: { value: { required: true }, size: { required: false }, children: { required: false } }, hasRest: true, source: "types" },
    ],
    [
      "Rating: a default import of typings written `export =`",
      "@example/typings-cjs",
      "default",
      { props: { value: { required: true }, max: { required: false } }, hasRest: false, source: "types" },
    ],
  ])("reads %s", (_title, packageName, exportName, declared) => {
    expect(componentOf(scan, packageName, exportName)?.declared).toEqual(declared);
  });

  it.each([
    ["whose props all come from another package, but for `children`", "Box"],
    ["whose typings are TypeScript source, not a declaration file", "Chip"],
  ])("reads nothing for a component %s", (_title, exportName) => {
    const component = componentOf(scan, "@example/typings-ui", exportName);
    expect([component !== undefined, component?.declared]).toEqual([true, undefined]);
  });

  const notRead = (why: string, count = 9) => [
    { code: "typings-not-read", severity: "warning", filePath: "package.json", componentCount: count, detail: `The TypeScript declarations of ${count} package component${count === 1 ? "" : "s"} weren't read: ${why}` },
  ];
  const supported = "Scout reads them with TypeScript 5.0 to 6.x.";

  it.each([
    ["TypeScript 5", { SCOUT_TEST_TYPESCRIPT: realTypeScript }, [], ["Button", "Toggle"]],
    ["no typescript", {}, notRead(`typescript isn't installed. ${supported}`), []],
    ["TypeScript 4.9", { SCOUT_TEST_TYPESCRIPT: standIn("4.9.5.cjs") }, notRead(`typescript 4.9.5 isn't supported. ${supported}`), []],
    ["TypeScript 7", { SCOUT_TEST_TYPESCRIPT: standIn("7.0.2.cjs") }, notRead(`typescript 7.0.2 isn't supported. ${supported}`), []],
    ["TypeScript 7 and @typescript/typescript6", { SCOUT_TEST_TYPESCRIPT: standIn("7.0.2.cjs"), SCOUT_TEST_TYPESCRIPT6: realTypeScript }, [], ["Button", "Toggle"]],
    ["a TypeScript that fails on one component", { SCOUT_TEST_TYPESCRIPT: standIn("fails-on-toggle.cjs") }, notRead("TypeScript failed on them.", 1), ["Button"]],
    ["a TypeScript that fails before reading any", { SCOUT_TEST_TYPESCRIPT: standIn("fails-to-start.cjs") }, notRead("TypeScript failed on them."), []],
  ])("with %s, reports what it couldn't read and reads the rest", async (_title, env, diagnostics, read) => {
    const { artifact } = await scanFixture("installed-typings", { args: ["--quiet"], env: envWith(env) });
    const withTypes = ["Button", "Toggle"].filter((name) => componentOf(artifact, "@example/typings-ui", name)?.declared?.source === "types");
    expect([artifact.diagnostics.filter((d) => d.code === "typings-not-read"), withTypes]).toEqual([diagnostics, read]);
  }, 30_000);
});

/** This process's environment, with the stand-ins' variables set to `paths` only. */
function envWith(paths: { SCOUT_TEST_TYPESCRIPT?: string; SCOUT_TEST_TYPESCRIPT6?: string }): NodeJS.ProcessEnv {
  const { SCOUT_TEST_TYPESCRIPT: _ts, SCOUT_TEST_TYPESCRIPT6: _ts6, ...env } = process.env;
  return { ...env, ...paths };
}
