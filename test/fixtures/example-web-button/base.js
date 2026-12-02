import * as lit from "lit/decorators.js";

const dec = (decorators, target, key) => {
  for (const decorate of decorators) decorate(target, key);
};
export class BaseButton extends HTMLElement {
  constructor() {
    super();
    this.disabled = !1;
  }
}
dec([lit.queryAssignedElements({ slot: "icon" })], BaseButton.prototype, "icons", void 0);
dec([lit.query("output")], BaseButton.prototype, "count", void 0);
