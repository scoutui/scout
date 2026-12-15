// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ addChannel: vi.fn(), testWebhook: vi.fn(), sendTest: vi.fn(), removeChannel: vi.fn() }));
vi.mock("@/app/settings/slack-channel-actions", () => actions);

import { SlackChannels } from "@/components/settings/slack-channels";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import type { SlackChannel } from "@/lib/slack-channels";

const WEBHOOK = "https://hooks.slack.com/services/T000/B000/token";
const NAME_TAKEN = "Another channel has this name. Enter a different one.";
const REFUSED = "Slack refused the test message. Create a new webhook and paste its URL.";
const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000 - 60_000).toISOString();

const channel = (over: Partial<SlackChannel> = {}): SlackChannel => ({ id: "c1", name: "#design-system", lastSentAt: null, failedAt: null, ...over });
/** The line under the channel's name. */
const statusLine = (): HTMLElement => screen.getByRole("listitem").querySelectorAll("p")[1] ?? expect.unreachable("The row has no line under its name");
const announced = () => document.querySelector("[aria-live]");
/** The icon shown in place of Send test's label: a check after a test that went through, a warning sign after one that didn't. */
const shownOn = (button: HTMLElement) => button.querySelector("svg.text-status-ok") ? "check" : button.querySelector("svg.text-destructive") ? "warning" : null;

/** Opens the dialog and returns it with its fields and buttons. */
async function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "Add Slack channel" }));
  const dialog = await screen.findByRole("dialog", { name: "Add Slack channel" });
  return {
    dialog,
    url: within(dialog).getByLabelText("Webhook URL"),
    name: within(dialog).getByLabelText("Name"),
    test: within(dialog).getByRole("button", { name: "Send test" }),
    status: within(dialog).getByRole("status"),
    add: within(dialog).getByRole("button", { name: "Add" }),
    cancel: within(dialog).getByRole("button", { name: "Cancel" }),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("SlackChannels", () => {
  it.each([
    ["has never sent", {}, "New deprecated uses", null],
    ["last sent 2 hours ago", { lastSentAt: twoHoursAgo }, "New deprecated uses · Last sent 2h ago", formatAbsoluteUtc(twoHoursAgo)],
    ["couldn't send its last message", { lastSentAt: twoHoursAgo, failedAt: "2026-07-04T23:12:00.000Z" }, "Couldn't send on 4 Jul, 23:12 UTC", "2026-07-04 23:12 UTC"],
  ])("says what a channel that %s posts, and when", (_name, over, line, title) => {
    render(<SlackChannels channels={[channel(over)]} />);
    expect(statusLine().textContent).toBe(line);
    if (title !== null) expect(within(statusLine()).getByTitle(title)).toBeInTheDocument();
  });

  it("asks in the row before removing, and moves focus to Add Slack channel once it's removed", async () => {
    actions.removeChannel.mockResolvedValue({ ok: true });
    render(<SlackChannels channels={[channel()]} />);
    const remove = screen.getByRole("button", { name: "Remove" });
    fireEvent.click(remove);
    expect(screen.getByText("Remove #design-system?")).toBeInTheDocument();
    expect(remove).toHaveAccessibleDescription("Remove #design-system?");
    expect(document.activeElement).toBe(remove);
    expect(screen.queryByRole("button", { name: "Send test" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("#design-system")).toBeInTheDocument();
    expect(document.activeElement).toBe(remove);
    expect(actions.removeChannel).not.toHaveBeenCalled();

    fireEvent.click(remove);
    fireEvent.click(remove);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add Slack channel" })));
    expect(actions.removeChannel).toHaveBeenCalledExactlyOnceWith("c1");
  });

  it("shows a row's test result on Send test for 3 seconds, tells screen readers one went through, and shows an error under the row, until Remove is pressed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let answer: (result: unknown) => void = () => {};
    actions.sendTest
      .mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }))
      .mockResolvedValueOnce({ ok: false, error: "Slack refused the test message. Remove the channel and add it again with a new webhook." });
    render(<SlackChannels channels={[channel({ lastSentAt: twoHoursAgo })]} />);
    const send = screen.getByRole("button", { name: "Send test" });
    send.focus();
    fireEvent.click(send);
    expect(send).toHaveAttribute("aria-disabled", "true");
    expect(send).not.toBeDisabled();
    await act(async () => answer({ ok: true }));
    expect(shownOn(send)).toBe("check");
    expect(send).toHaveAccessibleName("Send test");
    expect(statusLine().textContent).toBe("New deprecated uses · Last sent 2h ago");
    expect(announced()).toHaveTextContent("Test successful");
    expect(document.activeElement).toBe(send);
    act(() => vi.advanceTimersByTime(2999));
    expect(shownOn(send)).toBe("check");
    act(() => vi.advanceTimersByTime(1));
    expect(shownOn(send)).toBeNull();

    await act(async () => fireEvent.click(send));
    expect(screen.getByRole("alert")).toHaveTextContent("Slack refused the test message. Remove the channel and add it again with a new webhook.");
    expect(shownOn(send)).toBe("warning");
    expect(announced()).toBeEmptyDOMElement();
    expect(actions.sendTest).toHaveBeenCalledWith("c1");

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(shownOn(screen.getByRole("button", { name: "Send test" }))).toBeNull();
  });

  it("shows each field's error under it, focuses the first, clears an error once its field is edited, and shows a refusal", async () => {
    actions.addChannel
      .mockResolvedValueOnce({ ok: false, fieldErrors: { url: "Enter a webhook URL.", name: "Enter a name." } })
      .mockResolvedValueOnce({ ok: false, fieldErrors: { url: null, name: NAME_TAKEN } })
      .mockResolvedValueOnce({ ok: false, error: "not_authenticated" });
    render(<SlackChannels channels={[]} />);
    expect(screen.getByText("No Slack channels")).toBeInTheDocument();
    const { url, name, add } = await openDialog();
    await waitFor(() => expect(document.activeElement).toBe(name));

    url.focus();
    fireEvent.click(add);
    await waitFor(() => expect(url).toHaveAccessibleDescription("Enter a webhook URL."));
    expect(url).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription("Enter a name.");
    expect(document.activeElement).toBe(name);

    fireEvent.change(url, { target: { value: WEBHOOK } });
    expect(url).not.toHaveAttribute("aria-invalid");
    expect(url).toHaveAccessibleDescription("");
    expect(name).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(name, { target: { value: "#design-system" } });
    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(add);
    await waitFor(() => expect(name).toHaveAccessibleDescription(NAME_TAKEN));
    expect(document.activeElement).toBe(name);
    expect(actions.addChannel).toHaveBeenLastCalledWith({ url: WEBHOOK, name: "#design-system" });

    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(add);
    expect(await screen.findByText("Your session has ended. Sign in again to change notifications.")).toHaveAttribute("role", "alert");
    expect(name).not.toHaveAttribute("aria-invalid");
  });

  it("shows the URL's test result on Send test and to screen readers, keeps focus on Send test, with a failure's reason under the URL, until the URL is edited", async () => {
    actions.testWebhook.mockResolvedValueOnce({ ok: false, urlError: REFUSED }).mockResolvedValueOnce({ ok: true });
    render(<SlackChannels channels={[]} />);
    const { url, name, test, status } = await openDialog();
    await waitFor(() => expect(document.activeElement).toBe(name));
    fireEvent.change(url, { target: { value: WEBHOOK } });

    test.focus();
    fireEvent.click(test);
    await waitFor(() => expect(url).toHaveAccessibleDescription(REFUSED));
    expect(document.activeElement).toBe(test);
    expect(shownOn(test)).toBe("warning");
    expect(status).toHaveTextContent("Test failed");

    await waitFor(() => expect(test).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(test);
    await waitFor(() => expect(status).toHaveTextContent("Test successful"));
    expect(shownOn(test)).toBe("check");
    expect(test).toHaveAccessibleName("Send test");
    expect(url).toHaveAccessibleDescription("");
    expect(actions.testWebhook).toHaveBeenLastCalledWith(WEBHOOK);

    fireEvent.change(url, { target: { value: `${WEBHOOK}-other` } });
    expect(status).toBeEmptyDOMElement();
    expect(shownOn(test)).toBeNull();
  });

  it("ignores a test's answer once the URL has changed", async () => {
    let answer: (result: unknown) => void = () => {};
    actions.testWebhook.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    render(<SlackChannels channels={[]} />);
    const { url, name, test, status } = await openDialog();
    await waitFor(() => expect(document.activeElement).toBe(name));
    fireEvent.change(url, { target: { value: WEBHOOK } });

    fireEvent.click(test);
    fireEvent.change(url, { target: { value: `${WEBHOOK}-other` } });
    name.focus();
    await act(async () => answer({ ok: false, urlError: REFUSED }));
    expect(url).toHaveAccessibleDescription("");
    expect(status).toBeEmptyDOMElement();
    expect(shownOn(test)).toBeNull();
    expect(document.activeElement).toBe(name);
  });

  it("can't be closed while adding, then closes cleared, gives focus back to Add Slack channel and says the channel was added", async () => {
    let answer: (result: unknown) => void = () => {};
    actions.addChannel.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { rerender } = render(<SlackChannels channels={[]} />);
    const opener = screen.getByRole("button", { name: "Add Slack channel" });
    const { dialog, url, name, add, cancel } = await openDialog();
    fireEvent.change(url, { target: { value: WEBHOOK } });
    fireEvent.change(name, { target: { value: "#design-system" } });
    fireEvent.click(add);
    expect(add).toHaveAttribute("aria-disabled", "true");
    expect(cancel).toBeDisabled();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await act(async () => answer({ ok: true, id: "c1" }));
    rerender(<SlackChannels channels={[channel()]} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
    expect(statusLine().textContent).toBe("New deprecated uses");
    expect(announced()).toHaveTextContent("Channel added");

    const reopened = await openDialog();
    expect(reopened.url).toHaveValue("");
    expect(reopened.name).toHaveValue("");
  });
});
