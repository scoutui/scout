import { Missing } from "./missing.js";

export class WebChip extends Missing {}
if (typeof customElements !== "undefined") customElements.define("web-chip", WebChip);
