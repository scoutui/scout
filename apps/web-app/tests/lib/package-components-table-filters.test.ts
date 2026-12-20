import { describe, it, expect } from "vitest";
import {
  componentAcrossReposHref,
  packageComponentFiltersToParams,
  paramsToPackageComponentFilters,
  type PackageComponentFilters,
} from "@/lib/package-facets";
import { queryString } from "@/lib/query-string";

const none: PackageComponentFilters = { text: "", deprecated: false, unused: false, open: [] };

describe("componentAcrossReposHref", () => {
  it.each([
    ["its package's page, open at its row", "@example/ui", "/packages/%40example%2Fui?open=%40example%2Fui%3AButton#component-@example/ui:Button"],
    ["the component's address when this repo gives it no package", null, "/components/%40example%2Fui%3AButton"],
  ])("opens %s", (_case, packageName, href) => {
    expect(decodeURIComponent(componentAcrossReposHref({ componentId: "@example/ui:Button", packageName }))).toBe(decodeURIComponent(href));
  });
});

describe("URL params (package components table filters)", () => {
  it.each<[string, PackageComponentFilters, string]>([
    ["search text", { ...none, text: "@scope/button" }, "q=@scope/button"],
    ["deprecated only", { ...none, deprecated: true }, "deprecated=true"],
    ["no uses only", { ...none, unused: true }, "unused=true"],
    ["open rows", { ...none, open: ["@example/ui:Button", "tag:acme-button"] }, "open=@example/ui:Button&open=tag:acme-button"],
    ["no filters", none, ""],
  ])("writes and reads %s", (_case, f, written) => {
    expect(queryString(packageComponentFiltersToParams(f))).toBe(written);
    expect(paramsToPackageComponentFilters(new URLSearchParams(written))).toEqual(f);
  });
});
