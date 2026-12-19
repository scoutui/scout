import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants.js";
import { describe, expect, it } from "vitest";
import config from "../../next.config";

const SRC = new URL("../../src/", import.meta.url).pathname;
const UI = join(SRC, "components/ui");
const DEV = join(SRC, "app/dev");

/** The components a file exports, by their capitalised names. Types, hooks and constants aren't components. */
function exportedComponents(text: string): string[] {
  const declared = [...text.matchAll(/^export (?:default )?(?:function|const) (\w+)/gm)].map((m) => m[1] ?? "");
  const listed = [...text.matchAll(/^export \{([^}]*)\}/gm)].flatMap((m) => (m[1] ?? "").split(",").map((name) => name.trim()));
  return [...declared, ...listed].filter((name) => /^[A-Z]\w*[a-z]/.test(name));
}

describe("components page", () => {
  it("shows every component in components/ui", () => {
    const page = readFileSync(join(DEV, "components/component-sections.tsx"), "utf8");
    const components = readdirSync(UI).flatMap((file) => exportedComponents(readFileSync(join(UI, file), "utf8")).map((name) => ({ file, name })));
    expect(components).toContainEqual({ file: "button.tsx", name: "Button" });
    expect(components).toContainEqual({ file: "load-error.tsx", name: "LoadError" });
    const missing = components.filter(({ name }) => !new RegExp(`<${name}\\b`).test(page)).map(({ file, name }) => `${name} from ${file}`);
    expect(missing, "add a sample to src/app/dev/components/component-sections.tsx").toEqual([]);
    const samples = [...page.matchAll(/^function (\w+)\(\) \{/gm)].map((m) => m[1]);
    expect(samples).toContain("Buttons");
    expect([...page.matchAll(/Samples: (\w+)/g)].map((m) => m[1]).sort(), "list each function of samples in SECTIONS").toEqual(samples.sort());
  });

  it("is a route on the dev server only", () => {
    expect(config(PHASE_DEVELOPMENT_SERVER).pageExtensions).toEqual(["dev.tsx", "tsx", "ts"]);
    expect(config(PHASE_PRODUCTION_BUILD).pageExtensions).toBeUndefined();
    const routes = readdirSync(DEV, { recursive: true, encoding: "utf8" }).filter((path) => /(?:^|\/)(?:page|route|layout|template|default|loading|error|not-found)\./.test(path));
    expect(routes).toEqual(["components/page.dev.tsx"]);
  });
});
