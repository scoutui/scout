import { describe, expect, it } from "vitest";
import { dottedName } from "../src/display-name.js";

describe("dottedName", () => {
  it.each([
    ["the dotted name files use most", "local", ["MenuItem", "Menu.Item", "List.Item"], "Menu.Item"],
    ["nothing without a dotted name", "local", ["MenuItem"], undefined],
    ["nothing without other names", "local", undefined, undefined],
    ["nothing for an installed package's component", "external", ["Menu.Item"], undefined],
  ] as const)("gives %s", (_, scope, writtenNames, expected) => {
    expect(dottedName({ scope, writtenNames })).toBe(expected);
  });
});
