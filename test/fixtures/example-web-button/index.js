import { BaseButton as Base } from "./base.js";
import { Mix } from "./mix.js";
import { d } from "./defaults.js";
import { query as search } from "./search.js";
import { property, query as q } from "lit/decorators.js";

var dec = (decorators, target) => {
  for (const decorate of decorators) target = decorate(target) || target;
  return target;
};
let c = class extends Mix(Base) {
  constructor() {
    super(...arguments), this.fullWidth = d.fullWidth, this.step = d.step;
  }
  connectedCallback() {
    this.pressed = !0;
  }
};
dec([property({ type: Number })], c.prototype, "count", 2), dec([q("button")], c.prototype, "control", 2);
dec([search("button")], c.prototype, "filter", 2);
class Panel extends HTMLElement {}
dec([q("button")], Panel.prototype, "step", 2);
c = dec([(target) => target], c);
if (typeof customElements !== "undefined") customElements.define("web-button", c);
export { c as WebButton };
export { WebChip } from "./chip.js";
