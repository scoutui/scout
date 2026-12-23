import { describe, expect, it } from "vitest";
import { eventOfListenerProp, listenerPropOf } from "../src/index.js";

describe("eventOfListenerProp", () => {
  it.each([
    ["onOk", "ok"],
    ["onRowClick", "row-click"],
    ["on-row-click", "row-click"],
    ["onRow-click", "row-click"],
    ["onUpdate:open", "update:open"],
    ["onUpdate:modelValue", "update:modelValue"],
    ["on-update:model-value", "update:modelValue"],
    ["onClickOnce", "click.once"],
    ["onClickCaptureOnce", "click.capture.once"],
    ["onOnce", "once"],
  ])("reads %s as the event %s", (prop, event) => {
    expect(eventOfListenerProp(prop)).toBe(event);
  });

  it.each(["one", "only", "on", "online-status", "label"])("reads %s as no listener", (prop) => {
    expect(eventOfListenerProp(prop)).toBeUndefined();
  });

  it.each(["close", "row-click", "update:open", "click.once"])("reverses listenerPropOf for %s", (event) => {
    expect(eventOfListenerProp(listenerPropOf(event))).toBe(event);
  });
});
