import { BaseButton as Base } from "./base.js";
import { Mix } from "./mix.js";
import { d } from "./defaults.js";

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
c = dec([(target) => target], c);
if (typeof customElements !== "undefined") customElements.define("web-button", c);
export { c as WebButton };
export { WebChip } from "./chip.js";
