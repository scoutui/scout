import { describe, it, expect } from "vitest";
import { decodeEntities, matchesWithPositions, parseXml } from "../../../src/adapters/aem/xml.js";

describe("AEM XML reader", () => {
  it("reads nested elements with their attributes and the position of each start tag", () => {
    const root = parseXml(`<?xml version="1.0"?>\n<jcr:root a="1">\n    <child b='two'>\n        <leaf c="3"/>\n    </child>\n</jcr:root>\n`);
    expect(root).toMatchObject({ name: "jcr:root", attrs: { a: "1" }, line: 2, column: 1 });
    const child = root.children[0];
    expect(child).toMatchObject({ name: "child", attrs: { b: "two" }, line: 3, column: 5 });
    expect(child?.children[0]).toMatchObject({ name: "leaf", attrs: { c: "3" }, line: 4, column: 9, children: [] });
  });

  it("reads attributes over several lines, and skips comments, CDATA and DOCTYPE", () => {
    const root = parseXml(`<!DOCTYPE x>\n<!-- <fake x="1"/> -->\n<root\n    x="1"\n    y="2"><![CDATA[<notAnElement/>]]></root>`);
    expect(root).toMatchObject({ name: "root", attrs: { x: "1", y: "2" }, line: 3, children: [] });
  });

  it("decodes named, decimal and hex references, and leaves unknown ones as written", () => {
    expect(decodeEntities("a &amp; b &lt;p&gt; &quot;q&quot; &apos;s&apos;")).toBe(`a & b <p> "q" 's'`);
    expect(decodeEntities("line&#xa;break&#10;tab&#x9;é&#233;")).toBe("line\nbreak\ntab\téé");
    expect(decodeEntities("&nbsp; &#xFFFFFFF;")).toBe("&nbsp; &#xFFFFFFF;");
  });

  it("reports a broken file rather than reading it wrongly", () => {
    expect(() => parseXml("<a><b></a>")).toThrow(/doesn't close <b>/);
    expect(() => parseXml("<a>")).toThrow(/never closed/);
    expect(() => parseXml("just text")).toThrow(/no XML element/);
  });

  it("finds each match's first group with its line and column", () => {
    const src = `<div>\n  <p data-sly-resource="\${'x' @ resourceType='site/components/title'}"></p>\n</div>`;
    expect(matchesWithPositions(src, /resourceType\s*=\s*'([^']+)'/g)).toEqual([{ value: "site/components/title", line: 2, column: 33 }]);
  });
});
