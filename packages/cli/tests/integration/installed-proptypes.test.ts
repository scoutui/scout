import { describe, it, expect, beforeAll } from "vitest";
import type { ScanArtifact } from "@scoutui/scan-format";
import { scanFixture } from "../helpers/stage-fixture.js";

// installed-proptypes renders each component of `@example/proptypes-ui`, a
// package whose ES module build sets `propTypes` in the shapes published
// builds write them: behind a production check on the value or around the
// assignment, as a plain object, and as a `const`. `Divider` sets none.

describe("integration: installed-proptypes fixture", () => {
  let scan: ScanArtifact;

  beforeAll(async () => {
    ({ artifact: scan } = await scanFixture("installed-proptypes", { args: ["--quiet"] }));
  }, 30_000);

  const declaredOf = (exportName: string) =>
    scan.components.find((c) => c.identity.kind === "package-export" && c.identity.packageName === "@example/proptypes-ui" && c.identity.exportName === exportName)
      ?.declared;

  it.each([
    [
      "Banner: a forwardRef arrow, propTypes behind a production check, and destructured defaults",
      "Banner",
      {
        props: {
          children: { required: true, hasDefault: false },
          tone: { required: false, default: "info" },
          isDismissible: { required: false, default: false },
          onDismiss: { required: false, hasDefault: true, defaultRef: "noop" },
          testId: { required: false, hasDefault: false },
          heading: { required: false, hasDefault: false },
        },
        hasRest: false,
        source: "propTypes",
      },
    ],
    [
      "Badge: propTypes as a plain object, on a component the package exports as its default",
      "Badge",
      { props: { label: { required: true, hasDefault: false }, size: { required: false, default: "md" } }, hasRest: false, source: "propTypes" },
    ],
    [
      "Panel: propTypes set to a const, on a component that reads props by name",
      "Panel",
      { props: { title: { required: true, hasDefault: false }, isCollapsed: { required: false, hasDefault: false } }, hasRest: false, source: "propTypes" },
    ],
    [
      "Notice: the assignment behind a production check, and defaults destructured in the body",
      "Notice",
      { props: { message: { required: false, hasDefault: false }, variant: { required: false, default: "quiet" } }, hasRest: false, source: "propTypes" },
    ],
    [
      "Toggle: a class with propTypes behind a check written the other way round, and defaultProps",
      "Toggle",
      { props: { label: { required: true, hasDefault: false }, isOn: { required: false, default: false } }, hasRest: false, source: "propTypes" },
    ],
  ])("reads %s", (_title, exportName, declared) => {
    expect(declaredOf(exportName)).toEqual(declared);
  });

  it("reads nothing for a component that sets no propTypes, however it destructures its props", () => {
    const divider = scan.components.find((c) => c.identity.kind === "package-export" && c.identity.exportName === "Divider");
    expect([divider !== undefined, divider?.declared]).toEqual([true, undefined]);
  });
});
