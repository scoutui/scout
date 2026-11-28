import { BaseButton } from "./base.js";

export class WebButton extends BaseButton {}
if (typeof customElements !== "undefined") customElements.define("web-button", WebButton);
