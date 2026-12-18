// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  addDestination: vi.fn(), editDestination: vi.fn(), testDestination: vi.fn(), sendTest: vi.fn(), removeDestination: vi.fn(),
}));
vi.mock("@/app/settings/destination-actions", () => actions);

import { Notifications } from "@/components/settings/notifications";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import type { Destination } from "@/lib/notification-destinations";
import type { NotificationMessage } from "@/lib/notification-kinds";
import { isSigningSecret } from "@/lib/signing-secret";

const WEBHOOK = "https://hooks.slack.com/services/T000/B000/token";
const TRACKER = "https://tracker.acme.example/hooks/scout";
const NAME_TAKEN = "This name is taken. Enter a different one.";
const REFUSED = "Slack refused the test message. Create a new webhook and paste its URL.";
const REFUSED_ON_ROW = "Slack refused the test message. Edit the channel and replace the webhook.";
const REPOS = ["acme/api", "acme/web", "acme/web-admin"];
const BOTH: NotificationMessage[] = ["new-deprecated-uses", "finished-migrations"];
/** What Add sends with nothing changed but the name and URL. */
const ADDED = { type: "slack", secret: null, url: WEBHOOK, name: "#design-system", messages: BOTH, allRepos: true, repoIds: [] };
const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000 - 60_000).toISOString();

const channel = (over: Partial<Destination> = {}): Destination => ({
  id: "c1", type: "slack", name: "#design-system", origin: null, messages: ["new-deprecated-uses"], allRepos: true, repoIds: [],
  lastSentAt: null, failedAt: null, failureReason: null, ...over,
});
/** The line under the channel's name. */
const statusLine = (): HTMLElement => screen.getByRole("listitem").querySelectorAll("p")[1] ?? expect.unreachable("The row has no line under its name");
const announced = () => document.querySelector("[aria-live]");
/** The icon shown in place of Send test's label: a check after a test that went through, a warning sign after one that didn't. */
const shownOn = (button: HTMLElement) => button.querySelector("svg.text-status-ok") ? "check" : button.querySelector("svg.text-destructive") ? "warning" : null;

/** Opens the Add dialog for the type `adding` names in the menu, or the row's Edit dialog, and returns it with its fields and buttons. */
async function openDialog(adding: string | null = "Slack channel", title = "Add Slack channel") {
  fireEvent.click(screen.getByRole("button", { name: adding === null ? "Edit" : "Add" }));
  if (adding !== null) fireEvent.click(await screen.findByRole("menuitem", { name: adding }));
  const dialog = await screen.findByRole("dialog", { name: title });
  return {
    dialog,
    url: within(dialog).getByLabelText(/^(Webhook )?URL$/),
    name: within(dialog).getByLabelText("Name"),
    test: within(dialog).getByRole("button", { name: "Send test" }),
    status: within(dialog).getAllByRole("status").at(-1),
    add: within(dialog).getByRole("button", { name: adding === null ? "Save" : "Add" }),
    cancel: within(dialog).getByRole("button", { name: "Cancel" }),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("Notifications", () => {
  it.each([
    ["has never sent", {}, "Slack · New deprecated uses", null],
    ["last sent 2 hours ago", { lastSentAt: twoHoursAgo }, "Slack · New deprecated uses · Last sent 2h ago", formatAbsoluteUtc(twoHoursAgo)],
    ["gets both messages about one repo", { messages: BOTH, allRepos: false, repoIds: ["acme/web"], lastSentAt: twoHoursAgo },
      "Slack · New deprecated uses, Finished migrations · acme/web only · Last sent 2h ago", formatAbsoluteUtc(twoHoursAgo)],
    ["gets new deprecated uses about several repos", { allRepos: false, repoIds: REPOS }, "Slack · New deprecated uses · 3 repos", null],
    ["gets finished migrations about repos that were all deleted", { messages: ["finished-migrations"], allRepos: false }, "Slack · Finished migrations · No repos", null],
    ["is a webhook", { type: "webhook", origin: "https://tracker.acme.example" }, "Webhook · New deprecated uses", null],
  ] satisfies [string, Partial<Destination>, string, string | null][])("says what a destination that %s gets, and when", (_name, over, line, title) => {
    render(<Notifications destinations={[channel(over)]} repoIds={REPOS} />);
    expect(statusLine().textContent).toBe(line);
    if (title !== null) expect(within(statusLine()).getByTitle(title)).toBeInTheDocument();
  });

  it.each([["HTTP 404", "Couldn't send on 4 Jul, 23:12 UTC · HTTP 404"], [null, "Couldn't send on 4 Jul, 23:12 UTC"]])(
    "says under what a destination gets when its last message couldn't be sent, with the reason %s", (failureReason, line) => {
      render(<Notifications destinations={[channel({ lastSentAt: twoHoursAgo, failedAt: "2026-07-04T23:12:00.000Z", failureReason })]} repoIds={REPOS} />);
      expect(statusLine().textContent).toBe("Slack · New deprecated uses · Last sent 2h ago");
      expect(screen.getByTitle("2026-07-04 23:12 UTC").closest("p")?.textContent).toBe(line);
    });

  it("asks in the row before removing, and moves focus to Add once it's removed", async () => {
    actions.removeDestination.mockResolvedValue({ ok: true });
    render(<Notifications destinations={[channel()]} repoIds={REPOS} />);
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
    expect(actions.removeDestination).not.toHaveBeenCalled();

    fireEvent.click(remove);
    fireEvent.click(remove);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add" })));
    expect(actions.removeDestination).toHaveBeenCalledExactlyOnceWith("c1");
  });

  it("shows a row's test result on Send test for 3 seconds, tells screen readers one went through, and shows an error in place of its last failure until Remove is pressed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let answer: (result: unknown) => void = () => {};
    actions.sendTest
      .mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }))
      .mockResolvedValueOnce({ ok: false, error: REFUSED_ON_ROW });
    render(<Notifications destinations={[channel({ lastSentAt: twoHoursAgo, failedAt: "2026-07-04T23:12:00.000Z", failureReason: "HTTP 410" })]} repoIds={REPOS} />);
    const send = screen.getByRole("button", { name: "Send test" });
    send.focus();
    fireEvent.click(send);
    expect(send).toHaveAttribute("aria-disabled", "true");
    expect(send).not.toBeDisabled();
    await act(async () => answer({ ok: true }));
    expect(shownOn(send)).toBe("check");
    expect(send).toHaveAccessibleName("Send test");
    expect(statusLine().textContent).toBe("Slack · New deprecated uses · Last sent 2h ago");
    expect(announced()).toHaveTextContent("Test successful");
    expect(document.activeElement).toBe(send);
    act(() => vi.advanceTimersByTime(2999));
    expect(shownOn(send)).toBe("check");
    act(() => vi.advanceTimersByTime(1));
    expect(shownOn(send)).toBeNull();

    await act(async () => fireEvent.click(send));
    expect(screen.getByRole("alert")).toHaveTextContent(REFUSED_ON_ROW);
    expect(screen.queryByText(/Couldn't send on/)).toBeNull();
    expect(shownOn(send)).toBe("warning");
    expect(announced()).toBeEmptyDOMElement();
    expect(actions.sendTest).toHaveBeenCalledWith("c1");

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(/Couldn't send on/)).toBeInTheDocument();
    expect(shownOn(screen.getByRole("button", { name: "Send test" }))).toBeNull();
  });

  it("shows each field's error under it, focuses the first, clears an error once its field is edited, and shows a refusal", async () => {
    actions.addDestination
      .mockResolvedValueOnce({ ok: false, fieldErrors: { url: "Enter a webhook URL.", name: "Enter a name.", messages: null, repos: null } })
      .mockResolvedValueOnce({ ok: false, fieldErrors: { url: null, name: NAME_TAKEN, messages: null, repos: null } })
      .mockResolvedValueOnce({ ok: false, error: "not_authenticated" });
    render(<Notifications destinations={[]} repoIds={REPOS} />);
    expect(screen.getByText("No channels or webhooks")).toBeInTheDocument();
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
    expect(actions.addDestination).toHaveBeenLastCalledWith(ADDED);

    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(add);
    expect(await screen.findByText("Your session has ended. Sign in again to change notifications.")).toHaveAttribute("role", "alert");
    expect(name).not.toHaveAttribute("aria-invalid");
  });

  it("shows the URL's test result on Send test and to screen readers, keeps focus on Send test, with a failure's reason under the URL, until the URL is edited", async () => {
    actions.testDestination.mockResolvedValueOnce({ ok: false, urlError: REFUSED }).mockResolvedValueOnce({ ok: true });
    render(<Notifications destinations={[]} repoIds={REPOS} />);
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
    expect(actions.testDestination).toHaveBeenLastCalledWith({ type: "slack", secret: null, url: WEBHOOK, messages: BOTH, id: null });

    fireEvent.change(url, { target: { value: `${WEBHOOK}-other` } });
    expect(status).toBeEmptyDOMElement();
    expect(shownOn(test)).toBeNull();
  });

  it("ignores a test's answer once the URL has changed", async () => {
    let answer: (result: unknown) => void = () => {};
    actions.testDestination.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    render(<Notifications destinations={[]} repoIds={REPOS} />);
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

  it("can't be closed while adding, then closes cleared, gives focus back to Add and says the channel was added", async () => {
    let answer: (result: unknown) => void = () => {};
    actions.addDestination.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { rerender } = render(<Notifications destinations={[]} repoIds={REPOS} />);
    const opener = screen.getByRole("button", { name: "Add" });
    const { dialog, url, name, add, cancel } = await openDialog();
    fireEvent.change(url, { target: { value: WEBHOOK } });
    fireEvent.change(name, { target: { value: "#design-system" } });
    fireEvent.click(add);
    expect(add).toHaveAttribute("aria-disabled", "true");
    expect(cancel).toBeDisabled();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await act(async () => answer({ ok: true, id: "c1" }));
    rerender(<Notifications destinations={[channel()]} repoIds={REPOS} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
    expect(statusLine().textContent).toBe("Slack · New deprecated uses");
    expect(announced()).toHaveTextContent("Channel added");

    const reopened = await openDialog();
    expect(reopened.url).toHaveValue("");
    expect(reopened.name).toHaveValue("");
  });

  it("opens Edit with the channel's settings and its webhook hidden, tests and keeps the webhook until Replace, and gives focus back to Edit once saved", async () => {
    actions.editDestination.mockResolvedValue({ ok: true });
    actions.testDestination.mockResolvedValue({ ok: true });
    render(<Notifications destinations={[channel({ messages: ["finished-migrations"], allRepos: false, repoIds: ["acme/web"] })]} repoIds={REPOS} />);
    const edit = screen.getByRole("button", { name: "Edit" });
    expect(edit).toHaveAccessibleDescription("#design-system");
    const { dialog, url, name, add: save } = await openDialog(null, "Edit Slack channel");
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
    await waitFor(() => expect(actions.testDestination).toHaveBeenCalledExactlyOnceWith({ type: "slack", secret: null, url: null, messages: ["finished-migrations"], id: "c1" }));
    await waitFor(() => expect(save).toHaveAttribute("aria-disabled", "false"));

    fireEvent.click(save);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(actions.editDestination).toHaveBeenLastCalledWith({ type: "slack", secret: null, id: "c1", url: null, name: "#design-system", messages: ["finished-migrations"], allRepos: false, repoIds: ["acme/web"] });
    expect(document.activeElement).toBe(edit);
    expect(announced()).toHaveTextContent("Channel saved");

    const again = await openDialog(null, "Edit Slack channel");
    fireEvent.click(within(again.dialog).getByRole("button", { name: "Replace webhook URL" }));
    const replaced = within(again.dialog).getByLabelText("Webhook URL");
    expect(replaced).toHaveValue("");
    expect(replaced).not.toHaveAttribute("readonly");
    expect(document.activeElement).toBe(replaced);
    fireEvent.change(replaced, { target: { value: WEBHOOK } });
    fireEvent.click(again.add);
    await waitFor(() => expect(actions.editDestination).toHaveBeenLastCalledWith(expect.objectContaining({ id: "c1", url: WEBHOOK })));
  });

  it("lists every repo under Only selected repos, narrows them by search, and adds the channel with the ticked ones", async () => {
    actions.addDestination.mockResolvedValue({ ok: true, id: "c1" });
    render(<Notifications destinations={[]} repoIds={REPOS} />);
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
    await waitFor(() => expect(actions.addDestination).toHaveBeenLastCalledWith({ ...ADDED, allRepos: false, repoIds: ["acme/web-admin"] }));
  });

  it("shows each fieldset's error under its legend, focuses where Tab enters the first fieldset with one, and clears an error once its fieldset changes", async () => {
    const errors = { url: null, name: null, messages: "Tick at least one message.", repos: "Tick at least one repo." };
    actions.addDestination.mockResolvedValueOnce({ ok: false, fieldErrors: errors }).mockResolvedValueOnce({ ok: false, fieldErrors: { ...errors, messages: null } });
    render(<Notifications destinations={[]} repoIds={REPOS} />);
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
    expect(actions.addDestination).toHaveBeenLastCalledWith({ ...ADDED, url: "", name: "", messages: [], allRepos: false, repoIds: [] });

    fireEvent.click(finished as HTMLElement);
    expect(messages).toHaveAccessibleDescription("");
    expect(repos).toHaveAccessibleDescription("Tick at least one repo.");
    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(add);
    await waitFor(() => expect(document.activeElement).toBe(onlySelected));
    expect(repos).toHaveAccessibleDescription("Tick at least one repo.");
  });

  it("adds, lists and edits a Discord channel", async () => {
    const discordWebhook = "https://discord.com/api/webhooks/123/token";
    actions.addDestination.mockResolvedValue({ ok: true, id: "d1" });
    actions.testDestination.mockResolvedValue({ ok: true });
    const { unmount } = render(<Notifications destinations={[]} repoIds={REPOS} />);
    const { url, name, test, add } = await openDialog("Discord channel", "Add Discord channel");
    expect(screen.getByRole("link", { name: "Create one in Discord" })).toHaveAttribute("href", "https://scoutui.dev/docs/guides/get-discord-messages#create-a-webhook-in-discord");
    fireEvent.change(name, { target: { value: "#web-platform" } });
    fireEvent.change(url, { target: { value: discordWebhook } });
    fireEvent.click(test);
    await waitFor(() => expect(actions.testDestination).toHaveBeenCalledExactlyOnceWith({ type: "discord", secret: null, url: discordWebhook, messages: BOTH, id: null }));
    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(add);
    await waitFor(() => expect(actions.addDestination).toHaveBeenCalledExactlyOnceWith({ ...ADDED, type: "discord", url: discordWebhook, name: "#web-platform" }));
    unmount();

    render(<Notifications destinations={[channel({ type: "discord" })]} repoIds={REPOS} />);
    expect(statusLine().textContent).toBe("Discord · New deprecated uses");
    await openDialog(null, "Edit Discord channel");
  });

  it("adds a webhook with the new signing secret it shows, which Copy copies and a test is signed with", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    actions.testDestination.mockResolvedValue({ ok: true });
    actions.addDestination.mockResolvedValue({ ok: true, id: "w1" });
    render(<Notifications destinations={[]} repoIds={REPOS} />);
    const { dialog, url, name, test, add } = await openDialog("Webhook", "Add webhook");
    const shown = within(dialog).getByLabelText<HTMLInputElement>("Signing secret");
    const secret = shown.value;
    expect(isSigningSecret(secret)).toBe(true);
    expect(shown).toHaveAttribute("readonly");
    expect(shown).toHaveAccessibleDescription("You won't see it again.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Copy" }));
    expect(await within(dialog).findByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(secret);

    fireEvent.change(name, { target: { value: "Release tracker" } });
    fireEvent.change(url, { target: { value: TRACKER } });
    fireEvent.click(test);
    await waitFor(() => expect(actions.testDestination).toHaveBeenCalledExactlyOnceWith({ type: "webhook", url: TRACKER, secret, messages: BOTH, id: null }));
    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(add);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(actions.addDestination).toHaveBeenCalledExactlyOnceWith({ type: "webhook", url: TRACKER, secret, name: "Release tracker", messages: BOTH, allRepos: true, repoIds: [] });
    expect(announced()).toHaveTextContent("Webhook added");

    const again = await openDialog("Webhook", "Add webhook");
    expect(within(again.dialog).getByLabelText<HTMLInputElement>("Signing secret").value).not.toBe(secret);
  });

  it("opens Edit on a webhook with only the start of its URL, and keeps its signing secret until Regenerate", async () => {
    actions.editDestination.mockResolvedValue({ ok: true });
    const tracker = channel({ id: "w1", type: "webhook", name: "Release tracker", origin: "https://tracker.acme.example" });
    render(<Notifications destinations={[tracker]} repoIds={REPOS} />);
    const { dialog, url, add: save } = await openDialog(null, "Edit webhook");
    expect(url).toHaveValue("https://tracker.acme.example/••••••••");
    expect(within(dialog).getByLabelText("Signing secret")).toHaveValue("••••••••••••");
    fireEvent.click(save);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(actions.editDestination).toHaveBeenLastCalledWith(expect.objectContaining({ type: "webhook", id: "w1", url: null, secret: null }));
    expect(announced()).toHaveTextContent("Webhook saved");

    const again = await openDialog(null, "Edit webhook");
    fireEvent.click(within(again.dialog).getByRole("button", { name: "Regenerate signing secret" }));
    const shown = within(again.dialog).getByLabelText<HTMLInputElement>("Signing secret");
    expect(isSigningSecret(shown.value)).toBe(true);
    expect(shown).toHaveAccessibleDescription("You won't see it again. The old one stops working when you save.");
    expect(document.activeElement).toBe(within(again.dialog).getByRole("button", { name: "Copy" }));
    fireEvent.click(again.add);
    await waitFor(() => expect(actions.editDestination).toHaveBeenLastCalledWith(expect.objectContaining({ id: "w1", url: null, secret: shown.value })));
  });
});
