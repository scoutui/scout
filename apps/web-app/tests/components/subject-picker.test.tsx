// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SubjectPicker } from "@/components/nav/subject-picker";

const repos = [{ repoId: "acme/shop", componentCount: 166 }, { repoId: "acme/docs", componentCount: 1 }];
const packages = [{ packageName: "@acme/ui", componentCount: 2 }, { packageName: "@acme/icons", componentCount: 40 }];
let answers: Record<string, () => Response>;
const fetchMock = vi.fn(async (url: string) => (answers[url] as () => Response)());
/** The address each pressed row would have gone to. */
let visited: string[];
const visit = (e: MouseEvent) => {
  const link = (e.target as Element).closest("a");
  if (link && !e.defaultPrevented) visited.push(link.getAttribute("href") ?? "");
  e.preventDefault();
};

beforeEach(() => {
  answers = { "/api/repos": () => Response.json(repos), "/api/packages": () => Response.json(packages) };
  visited = [];
  vi.stubGlobal("fetch", fetchMock);
  window.addEventListener("click", visit);
});
afterEach(() => {
  window.removeEventListener("click", visit);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
});

const trigger = (name = "acme/shop") => screen.getByRole("button", { name });
const find = (noun = "repo") => screen.findByRole("combobox", { name: `Find a ${noun}` });
async function open(name = "acme/shop", noun = "repo") {
  fireEvent.click(trigger(name));
  const input = await find(noun);
  await waitFor(() => expect(input).toHaveFocus());
  return input;
}
const rows = () => screen.getAllByRole("option").map((row) => `${row.textContent} > ${row.getAttribute("href")}`);

describe("SubjectPicker", () => {
  it("loads on the first open only, counts and lists the repos, and marks the current one", async () => {
    render(<SubjectPicker kind="repo" name="acme/shop" />);
    expect(fetchMock).not.toHaveBeenCalled();
    const input = await open();
    await screen.findByText("2 repos");
    expect(rows()).toEqual(["acme/shop166 components > /repos/acme%2Fshop", "acme/docs1 component > /repos/acme%2Fdocs"]);
    expect(screen.getAllByRole("option").map((row) => row.getAttribute("aria-current"))).toEqual(["true", null]);
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
    await waitFor(() => expect(trigger()).toHaveFocus());
    await open();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("finds by name, opens the highlighted row on Enter after the arrow keys, and closes", async () => {
    render(<SubjectPicker kind="repo" name="acme/shop" />);
    const input = await open();
    await screen.findByText("2 repos");
    fireEvent.change(input, { target: { value: "zzz" } });
    expect(screen.getByText("No matches for “zzz”")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "acme" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(visited).toEqual(["/repos/acme%2Fdocs"]);
    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
  });

  it("goes nowhere from the current repo, so the page keeps its filters", async () => {
    render(<SubjectPicker kind="repo" name="acme/shop" />);
    await open();
    fireEvent.click(await screen.findByRole("option", { name: /acme\/shop/ }));
    expect(visited).toEqual([]);
    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
  });

  it.each([
    ["/repos/acme%2Fshop?package=x&scan=s1", "/repos/acme%2Fdocs"],
    ["/repos/acme%2Fshop?tab=migrations&q=a", "/repos/acme%2Fdocs?tab=migrations"],
    ["/repos/acme%2Fshop?tab=adoption", "/repos/acme%2Fdocs?tab=migrations"],
    ["/repos/acme%2Fshop/scans", "/repos/acme%2Fdocs/scans"],
    ["/repos/acme%2Fshop/settings", "/repos/acme%2Fdocs"],
    ["/repos/acme%2Fshop/components/c1?tab=migrations", "/repos/acme%2Fdocs"],
  ])("keeps the section from %s and drops filters and scan", async (from, to) => {
    window.history.replaceState(null, "", from);
    render(<SubjectPicker kind="repo" name="acme/shop" />);
    await open();
    expect(await screen.findByRole("option", { name: /acme\/docs/ })).toHaveAttribute("href", to);
  });

  it("lists packages, each opening its page", async () => {
    render(<SubjectPicker kind="package" name="@acme/ui" />);
    await open("@acme/ui", "package");
    await screen.findByText("2 packages");
    expect(rows()).toEqual(["@acme/ui2 components > /packages/%40acme%2Fui", "@acme/icons40 components > /packages/%40acme%2Ficons"]);
  });

  it.each([
    ["while the scan data is prepared", () => Response.json({ state: "preparing", scans: [], retryable: true }, { status: 503 }), /prepar/i],
    ["when the list fails", () => new Response(null, { status: 500 }), "Couldn't load repos."],
  ])("says so %s, and loads again on the next open", async (_, answer, message) => {
    answers["/api/repos"] = answer;
    render(<SubjectPicker kind="repo" name="acme/shop" />);
    const input = await open();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole("option")).toBeNull();
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
    answers["/api/repos"] = () => Response.json(repos);
    await open();
    expect(await screen.findByText("2 repos")).toBeInTheDocument();
  });

  it("says it is loading until the list arrives", async () => {
    fetchMock.mockImplementationOnce(() => new Promise<Response>(() => {}));
    render(<SubjectPicker kind="repo" name="acme/shop" />);
    await open();
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  });
});
