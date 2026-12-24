import { describe, it, expect } from "vitest";
import { dialogLevel, mergedProps } from "../../../src/adapters/aem.js";
import { parseXml } from "../../../src/adapters/aem/xml.js";

const dialog = (items: string) => dialogLevel(parseXml(`<jcr:root><content><items>${items}</items></content></jcr:root>`));

describe("AEM dialog merge (Sling Resource Merger)", () => {
  const base = dialog(`
    <a name="./alpha" required="{Boolean}true"/>
    <b name="./beta" value="{Long}3"/>
    <group><items><c name="./gamma"/><d name="./delta"/></items></group>`);

  it("takes the super type's fields, with the component's own added", () => {
    expect(mergedProps([dialog(`<e name="./epsilon"/>`), base])).toEqual({
      alpha: { required: true }, beta: { default: 3 }, gamma: {}, delta: {}, epsilon: {},
    });
  });

  it("lets a field at the same path override the super type's", () => {
    expect(mergedProps([dialog(`<b name="./beta" value="{Long}5"/>`), base])).toMatchObject({ beta: { default: 5 } });
  });

  it("removes a node a component hides, with everything under it", () => {
    expect(Object.keys(mergedProps([dialog(`<group sling:hideResource="{Boolean}true"/>`), base]))).toEqual(["alpha", "beta"]);
  });

  it("removes only the direct children a node names in sling:hideChildren, or all of them for *", () => {
    expect(Object.keys(mergedProps([dialog(`<group><items sling:hideChildren="[c]"/></group>`), base]))).toEqual(["alpha", "beta", "delta"]);
    // `c` is a child of group/items, not of group: naming it on group hides nothing.
    expect(Object.keys(mergedProps([dialog(`<group sling:hideChildren="[c]"/>`), base]))).toContain("gamma");
    expect(Object.keys(mergedProps([dialogLevel(parseXml(`<jcr:root><content sling:hideChildren="*"/></jcr:root>`)), base]))).toEqual([]);
  });

  it("reads a boolean written without its type, as hand-edited dialogs write it", () => {
    expect(Object.keys(mergedProps([dialog(`<group sling:hideResource="true"/>`), base]))).toEqual(["alpha", "beta"]);
    expect(mergedProps([dialog(`<e name="./epsilon" required="true"/>`)])).toEqual({ epsilon: { required: true } });
  });

  it("does not let a false hideResource hide anything", () => {
    expect(Object.keys(mergedProps([dialog(`<a sling:hideResource="{Boolean}false"/>`), base]))).toContain("alpha");
  });

  it("reads a checkbox's default from checked, an expression as a non-literal default, and skips fields no use records", () => {
    const level = dialog(`
      <on sling:resourceType="granite/ui/components/coral/foundation/form/checkbox" name="./on" value="true" checked="{Boolean}true"/>
      <off sling:resourceType="granite/ui/components/coral/foundation/form/checkbox" name="./off" value="true"/>
      <depth sling:resourceType="granite/ui/components/coral/foundation/form/numberfield" name="./depth" value="\${cqDesign.depth}"/>
      <label sling:resourceType="granite/ui/components/coral/foundation/form/textfield" name="./label" value=""/>
      <size sling:resourceType="granite/ui/components/coral/foundation/form/select" name="./size" value="{Long}2"/>
      <title name="./jcr:title"/><file name="./image/file"/><helper name="./on@TypeHint"/>`);
    expect(mergedProps([level])).toEqual({ on: { default: true }, off: {}, depth: { hasDefault: true }, label: {}, size: { default: 2 } });
  });

  it("counts an include it can't read, but not AEM's style tab", () => {
    expect(dialog(`<x sling:resourceType="granite/ui/components/coral/foundation/include" path="/mnt/overlay/cq/gui/components/authoring/dialog/style/tab_edit/styletab"/>`).includesUnread).toBe(false);
    expect(dialog(`<x sling:resourceType="granite/ui/components/coral/foundation/include" path="/mnt/overlay/core/wcm/components/commons/editor/dialog/link/v1/link/edit/link"/>`).includesUnread).toBe(true);
  });
});
