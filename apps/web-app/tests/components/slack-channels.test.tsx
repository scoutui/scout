// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ addChannel: vi.fn(), editChannel: vi.fn(), testWebhook: vi.fn(), sendTest: vi.fn(), removeChannel: vi.fn() }));
vi.mock("@/app/settings/slack-channel-actions", () => actions);

import { SlackChannels } from "@/components/settings/slack-channels";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import type { Destination } from "@/lib/notification-destinations";
import type { NotificationMessage } from "@/lib/notification-messages";

const WEBHOOK = "https://hooks.slack.com/services/T000/B000/token";
const NAME_TAKEN = "Another channel has this name. Enter a different one.";
const REFUSED = "Slack refused the test message. Create a new webhook and paste its URL.";
const REFUSED_ON_ROW = "Slack refused the test message. Edit the channel and replace the webhook.";
const REPOS = ["acme/api", "acme/web", "acme/web-admin"];
const BOTH: NotificationMessage[] = ["new-deprecated-uses", "finished-migrations"];
/** What Add sends with nothing changed but the name and URL. */
const ADDED = { url: WEBHOOK, name: "#design-system", messages: BOTH, allRepos: true, repoIds: [] };
const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000 - 60_000).toISOString();

const channel = (over: Partial<Destination> = {}): Destination => ({
  id: "c1", name: "#design-system", messages: ["new-deprecated-uses"], allRepos: true, repoIds: [], lastSentAt: null, failedAt: null, ...over,
});
/** The line under the channel's name. */
const statusLine = (): HTMLElement => screen.getByRole("listitem").querySelectorAll("p")[1] ?? expect.unreachable("The row has no line under its name");
const announced = () => document.querySelector("[aria-live]");
/** The icon shown in place of Send test's label: a check after a test that went through, a warning sign after one that didn't. */
const shownOn = (button: HTMLElement) => button.querySelector("svg.text-status-ok") ? "check" : button.querySelector("svg.text-destructive") ? "warning" : null;

/** Opens the Add or Edit dialog and returns it with its fields and buttons. */
async function openDialog(opener = "Add Slack channel", title = "Add Slack channel") {
  fireEvent.click(screen.getByRole("button", { name: opener }));
  const dialog = await screen.findByRole("dialog", { name: title });
  return {
    dialog,
    url: within(dialog).getByLabelText("Webhook URL"),
    name: within(dialog).getByLabelText("Name"),
    test: within(dialog).getByRole("button", { name: "Send test" }),
    status: within(dialog).getAllByRole("status").at(-1),
    add: within(dialog).getByRole("button", { name: title === "Add Slack channel" ? "Add" : "Save" }),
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
    ["gets both messages about one repo", { messages: BOTH, allRepos: false, repoIds: ["acme/web"], lastSentAt: twoHoursAgo },
      "New deprecated uses, Finished migrations · acme/web only · Last sent 2h ago", formatAbsoluteUtc(twoHoursAgo)],
    ["gets new deprecated uses about several repos", { allRepos: false, repoIds: REPOS }, "New deprecated uses · 3 repos", null],
    ["gets finished migrations about repos that were all deleted", { messages: ["finished-migrations"], allRepos: false }, "Finished migrations · No repos", null],
  ] satisfies [string, Partial<Destination>, string, string | null][])("says what a channel that %s posts, and when", (_name, over, line, title) => {
    render(<SlackChannels channels={[channel(over)]} repoIds={REPOS} />);
    expect(statusLine().textContent).toBe(line);
    if (title !== null) expect(within(statusLine()).getByTitle(title)).toBeInTheDocument();
  });

  it("asks in the row before removing, and moves focus to Add Slack channel once it's removed", async () => {
    actions.removeChannel.mockResolvedValue({ ok: true });
    render(<SlackChannels channels={[channel()]} repoIds={REPOS} />);
    const remove = screen.getByRole("button", { name: "Remove" });
    fireEvent.click(remove);
    expect(screen.getByText("Remove #design-system?")).toBeInTheDocument();
    expect(remove).toHaveAccessibleDescription("Remove #design-system?");
    expect(document.activeElement).toBe(remove);
    expect(screen.queryByRole("button", { name: "Send test" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();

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
      .mockResolvedValueOnce({ ok: false, error: REFUSED_ON_ROW });
    render(<SlackChannels channels={[channel({ lastSentAt: twoHoursAgo })]} repoIds={REPOS} />);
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
    expect(screen.getByRole("alert")).toHaveTextContent(REFUSED_ON_ROW);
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
      .mockResolvedValueOnce({ ok: false, fieldErrors: { url: "Enter a webhook URL.", name: "Enter a name.", messages: null, repos: null } })
      .mockResolvedValueOnce({ ok: false, fieldErrors: { url: null, name: NAME_TAKEN, messages: null, repos: null } })
      .mockResolvedValueOnce({ ok: false, error: "not_authenticated" });
    render(<SlackChannels channels={[]} repoIds={REPOS} />);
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
    expect(actions.addChannel).toHaveBeenLastCalledWith(ADDED);

    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(add);
    expect(await screen.findByText("Your session has ended. Sign in again to change notifications.")).toHaveAttribute("role", "alert");
    expect(name).not.toHaveAttribute("aria-invalid");
  });

  it("shows the URL's test result on Send test and to screen readers, keeps focus on Send test, with a failure's reason under the URL, until the URL is edited", async () => {
    actions.testWebhook.mockResolvedValueOnce({ ok: false, urlError: REFUSED }).mockResolvedValueOnce({ ok: true });
    render(<SlackChannels channels={[]} repoIds={REPOS} />);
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
    expect(actions.testWebhook).toHaveBeenLastCalledWith({ url: WEBHOOK, messages: BOTH, channelId: null });

    fireEvent.change(url, { target: { value: `${WEBHOOK}-other` } });
    expect(status).toBeEmptyDOMElement();
    expect(shownOn(test)).toBeNull();
  });

  it("ignores a test's answer once the URL has changed", async () => {
    let answer: (result: unknown) => void = () => {};
    actions.testWebhook.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    render(<SlackChannels channels={[]} repoIds={REPOS} />);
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
    const { rerender } = render(<SlackChannels channels={[]} repoIds={REPOS} />);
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
    rerender(<SlackChannels channels={[channel()]} repoIds={REPOS} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
    expect(statusLine().textContent).toBe("New deprecated uses");
    expect(announced()).toHaveTextContent("Channel added");

    const reopened = await openDialog();
    expect(reopened.url).toHaveValue("");
    expect(reopened.name).toHaveValue("");
  });

  it("opens Edit with the channel's settings and its webhook hidden, tests and keeps the webhook until Replace, and gives focus back to Edit once saved", async () => {
    actions.editChannel.mockResolvedValue({ ok: true });
    actions.testWebhook.mockResolvedValue({ ok: true });
    render(<SlackChannels channels={[channel({ messages: ["finished-migrations"], allRepos: false, repoIds: ["acme/web"] })]} repoIds={REPOS} />);
    const edit = screen.getByRole("button", { name: "Edit" });
    expect(edit).toHaveAccessibleDescription("#design-system");
    const { dialog, url, name, add: save } = await openDialog("Edit", "Edit Slack channel");
    expect(name).toHaveValue("#design-system");
    expect(url).toHaveValue("••••••••••••");
    expect(url).toHaveAccessibleDescription("Hidden");
    expect(url).toHaveAttribute("readonly");
    expect(within(dialog).getByLabelText("New deprecated uses")).not.toBeChecked();
    expect(within(dialog).getByLabelText("Finished migrations")).toBeChecked();
    expect(within(dialog).getByLabelText("Only selected repos")).toBeChecked();
    expect(within(dialog).getByLabelText("acme/web")).toBeChecked();
    expect(within(dialog).getByLabelText("acme/api")).not.toBeChecked();
    fireEvent.click(within(dialog).getByRole("button", { name: "Send test" }));
    await waitFor(() => expect(actions.testWebhook).toHaveBeenCalledExactlyOnceWith({ url: null, messages: ["finished-migrations"], channelId: "c1" }));
    await waitFor(() => expect(save).toHaveAttribute("aria-disabled", "false"));

    fireEvent.click(save);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(actions.editChannel).toHaveBeenLastCalledWith({ id: "c1", url: null, name: "#design-system", messages: ["finished-migrations"], allRepos: false, repoIds: ["acme/web"] });
    expect(document.activeElement).toBe(edit);
    expect(announced()).toHaveTextContent("Channel saved");

    const again = await openDialog("Edit", "Edit Slack channel");
    fireEvent.click(within(again.dialog).getByRole("button", { name: "Replace webhook URL" }));
    const replaced = within(again.dialog).getByLabelText("Webhook URL");
    expect(replaced).toHaveValue("");
    expect(replaced).not.toHaveAttribute("readonly");
    expect(document.activeElement).toBe(replaced);
    fireEvent.change(replaced, { target: { value: WEBHOOK } });
    fireEvent.click(again.add);
    await waitFor(() => expect(actions.editChannel).toHaveBeenLastCalledWith(expect.objectContaining({ id: "c1", url: WEBHOOK })));
  });

  it("lists every repo under Only selected repos, narrows them by search, and adds the channel with the ticked ones", async () => {
    actions.addChannel.mockResolvedValue({ ok: true, id: "c1" });
    render(<SlackChannels channels={[]} repoIds={REPOS} />);
    const { dialog, url, name, add } = await openDialog();
    expect(within(dialog).getByLabelText("All repos")).toBeChecked();
    expect(within(dialog).queryByRole("searchbox")).toBeNull();

    fireEvent.click(within(dialog).getByLabelText("Only selected repos"));
    const search = within(dialog).getByRole("searchbox", { name: "Search repos" });
    const listed = () => within(dialog).getAllByRole("checkbox").slice(BOTH.length).map((box) => box.closest("label")?.textContent);
    expect(listed()).toEqual(REPOS);
    fireEvent.change(search, { target: { value: "web" } });
    expect(listed()).toEqual(["acme/web", "acme/web-admin"]);
    fireEvent.click(within(dialog).getByLabelText("acme/web-admin"));
    fireEvent.change(search, { target: { value: "payments" } });
    expect(within(dialog).getByText("No matches")).toBeInTheDocument();

    fireEvent.change(name, { target: { value: "#design-system" } });
    fireEvent.change(url, { target: { value: WEBHOOK } });
    fireEvent.click(add);
    await waitFor(() => expect(actions.addChannel).toHaveBeenLastCalledWith({ ...ADDED, allRepos: false, repoIds: ["acme/web-admin"] }));
  });

  it("shows each fieldset's error under its legend, focuses where Tab enters the first fieldset with one, and clears an error once its fieldset changes", async () => {
    const errors = { url: null, name: null, messages: "Tick at least one message.", repos: "Tick at least one repo." };
    actions.addChannel.mockResolvedValueOnce({ ok: false, fieldErrors: errors }).mockResolvedValueOnce({ ok: false, fieldErrors: { ...errors, messages: null } });
    render(<SlackChannels channels={[]} repoIds={REPOS} />);
    const { dialog, name, add } = await openDialog();
    await waitFor(() => expect(document.activeElement).toBe(name));
    const messages = within(dialog).getByRole("group", { name: "Messages" });
    const repos = within(dialog).getByRole("group", { name: "Repos" });
    const [newUses, finished] = BOTH.map((message) => within(dialog).getByLabelText(message === "new-deprecated-uses" ? "New deprecated uses" : "Finished migrations"));
    const onlySelected = within(dialog).getByLabelText("Only selected repos");
    fireEvent.click(newUses as HTMLElement);
    fireEvent.click(finished as HTMLElement);
    fireEvent.click(onlySelected);

    fireEvent.click(add);
    await waitFor(() => expect(messages).toHaveAccessibleDescription("Tick at least one message."));
    expect(repos).toHaveAccessibleDescription("Tick at least one repo.");
    expect(within(messages).getByRole("alert")).toHaveTextContent("Tick at least one message.");
    expect(document.activeElement).toBe(newUses);
    expect(actions.addChannel).toHaveBeenLastCalledWith({ url: "", name: "", messages: [], allRepos: false, repoIds: [] });

    fireEvent.click(finished as HTMLElement);
    expect(messages).toHaveAccessibleDescription("");
    expect(repos).toHaveAccessibleDescription("Tick at least one repo.");
    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(add);
    await waitFor(() => expect(document.activeElement).toBe(onlySelected));
    expect(repos).toHaveAccessibleDescription("Tick at least one repo.");
  });
});
