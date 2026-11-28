import { createComponent as make } from "./make.js";
import { WebButton as WebButtonElement } from "../index.js";

const tagName = "web-button";
const w = make({ tagName, elementClass: WebButtonElement, events: { onPress: "press" } }),
  W = w;
const b = make({ tagName: "web-badge", elementClass: WebButtonElement });
export { W as WebButton, b as WebBadge };
