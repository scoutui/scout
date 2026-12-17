"use client";
import { type MouseEvent, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { Plus, Search, X } from "lucide-react";
import type { ComponentSummary, PackageSummary, RepoSummary } from "@scoutui/web-shared";
import { typing } from "@/components/component-detail/usage/usage-layout-hooks";
import { DeprecatedBadge } from "@/components/deprecated-mark";
import { ANNOUNCE_AFTER_MS, count, localLabel, marked } from "@/components/grouped-search";
import { PackageName } from "@/components/package-name";
import { shortenPath } from "@/components/repos/components-table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { componentHref } from "@/lib/component-href";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import { type ComponentRow, searchEverything, type SummaryMatch } from "@/lib/identity-search";
import { type ReadModelUnavailable, readModelTitle } from "@/lib/read-model-state";
import { relativeTime } from "@/lib/relative-time";
import { slashKeyClaim } from "@/lib/slash-key";
import { cn } from "@/lib/utils";

type SearchData = { components: ComponentSummary[]; packages: PackageSummary[]; repos: RepoSummary[] };
type Loaded = { data: SearchData } | { problem: string };

/** A row of the list: the page it opens, and what it shows. */
type Row = { href: string; content: ReactNode };
/** A group of rows under its heading. `total` counts every match, or is null for a group that isn't search results. */
type RowGroup = { value: string; total: number | null; items: Row[] };

const MAX_GROUP_ROWS = 5;
const COULDNT_LOAD = "Couldn't load search results.";

const noSubscribe = () => () => {};
const onMac = () => /Mac/.test(navigator.userAgent);
/** The platform's command key as a hint writes it, or null until the browser has rendered the page. */
const useCommandKey = () => useSyncExternalStore(noSubscribe, () => (onMac() ? "⌘" : "Ctrl "), () => null);

/** Whether a dialog or drawer is open. */
const modalOpen = () => document.querySelector('[data-slot="dialog-content"][data-open], [data-slot="drawer-content"][data-open]') !== null;

/** Everything search looks through, or the line that says why it can't be shown. */
async function load(): Promise<Loaded> {
  try {
    const responses = await Promise.all(["/api/components", "/api/packages", "/api/repos"].map((url) => fetch(url)));
    const unavailable = responses.find((r) => r.status === 503);
    if (unavailable) {
      const { state } = (await unavailable.json()) as ReadModelUnavailable;
      return { problem: readModelTitle(state) };
    }
    if (responses.some((r) => !r.ok)) return { problem: COULDNT_LOAD };
    const [components, packages, repos] = await Promise.all(responses.map((r) => r.json()));
    return { data: { components, packages, repos } };
  } catch {
    return { problem: COULDNT_LOAD };
  }
}

/**
 * The top bar's search: a button, and the window it opens over components, packages and repos. ⌘K or Ctrl+K opens it
 * from anywhere, and so does "/" outside a text field unless the page claims that key with `useSlashKey`. Neither key
 * does anything while another dialog or drawer is open. What it searches loads on the first open and is kept; a load
 * that fails runs again on the next open.
 */
export function GlobalSearch({ canEdit }: { canEdit: boolean }) {
  const router = useRouter();
  const commandKey = useCommandKey();
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const loading = useRef(false);
  // What had focus when search opened, where focus goes back to.
  const opener = useRef<HTMLElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);

  /** Where focus goes as search closes: back to the opener, or nowhere once something outside search has it. */
  function returnFocus() {
    const active = document.activeElement;
    if (active !== document.body && !popup.current?.contains(active)) return false;
    return opener.current ?? false;
  }

  function show(from: Element | null) {
    opener.current = from instanceof HTMLElement && from !== document.body ? from : null;
    setOpen(true);
    if (loading.current || (loaded && "data" in loaded)) return;
    loading.current = true;
    setLoaded(null);
    load().then((result) => {
      loading.current = false;
      setLoaded(result);
    });
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const command = (e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
      if (open) {
        if (command) e.preventDefault();
        return;
      }
      if (!command && (e.key !== "/" || typing(e))) return;
      if (modalOpen()) return;
      e.preventDefault();
      const claimed = command ? null : slashKeyClaim();
      if (claimed) claimed();
      else show(document.activeElement);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <Button
        variant="outline"
        size="icon"
        aria-label="Search"
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={(e) => show(e.currentTarget)}
        className="font-normal text-muted-foreground md:w-44 md:justify-start md:gap-2 md:ps-2.5 md:pe-1.5 lg:w-60"
      >
        <Search aria-hidden strokeWidth={1.75} className="size-3.5" />
        <span className="flex-1 text-start max-md:hidden">Search</span>
        {commandKey ? <Key className="max-md:hidden">{commandKey}K</Key> : null}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          ref={popup}
          aria-label="Search"
          initialFocus={input}
          finalFocus={returnFocus}
          className="top-0 left-0 flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col overflow-hidden rounded-none p-0 [--dialog-top:clamp(1rem,8dvh,4.5rem)] sm:top-(--dialog-top) sm:left-1/2 sm:h-auto sm:max-h-[calc(100dvh-2*var(--dialog-top))] sm:w-[calc(100%-2rem)] sm:max-w-160 sm:-translate-x-1/2 sm:rounded-xl"
        >
          <SearchWindow
            inputRef={input}
            loaded={loaded}
            canEdit={canEdit}
            commandKey={commandKey}
            onOpen={(href) => {
              setOpen(false);
              router.push(href);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The window's field, its rows and its key hints. Arrow keys move through the rows while focus stays in the field. */
function SearchWindow({ inputRef, loaded, canEdit, commandKey, onOpen }: {
  inputRef: RefObject<HTMLInputElement | null>; loaded: Loaded | null; canEdit: boolean; commandKey: string | null; onOpen: (href: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [announced, setAnnounced] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const highlighted = useRef<Row | undefined>(undefined);
  const data = loaded && "data" in loaded ? loaded.data : null;
  const typed = query.trim();
  const groups = useMemo(() => {
    if (typed === "") return canEdit ? [ACTIONS] : [];
    return data ? resultGroups(data, typed) : [];
  }, [data, typed, canEdit]);

  const problem = loaded && "problem" in loaded ? loaded.problem : null;
  const message = problem ?? (typed === "" ? null : !data ? "Loading…" : groups.length === 0 ? `No matches for “${typed}”` : null);
  const total = groups.reduce((n, g) => n + (g.total ?? 0), 0);
  const status = message ?? (total > 0 ? count(total, "result") : "");

  // Says how many results the search finds, or what the message says, once typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => setAnnounced(status), ANNOUNCE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [status]);

  function onRowClick(e: MouseEvent, href: string) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onOpen(href);
  }

  return (
    <Autocomplete.Root
      open
      inline
      mode="none"
      autoHighlight="always"
      keepHighlight
      items={groups}
      value={query}
      onValueChange={(next) => {
        setQuery(next);
        if (list.current) list.current.scrollTop = 0;
      }}
      onItemHighlighted={(row: Row | undefined) => {
        highlighted.current = row;
      }}
    >
      <div className="flex h-13 shrink-0 items-center gap-2.5 ps-4 pe-2 sm:pe-4">
        <Search aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-muted-foreground" />
        <Autocomplete.Input
          ref={inputRef}
          aria-label="Search"
          aria-autocomplete="list"
          aria-expanded={groups.length > 0}
          placeholder="Search components, packages and repos"
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || !highlighted.current) return;
            e.preventDefault();
            window.open(highlighted.current.href, "_blank", "noopener");
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
        <DialogClose render={<Button variant="ghost" size="icon" aria-label="Close" className="text-muted-foreground sm:hidden" />}>
          <X strokeWidth={1.5} />
        </DialogClose>
      </div>
      <Autocomplete.Status className="sr-only">{announced}</Autocomplete.Status>
      <div ref={list} className="min-h-0 flex-1 scroll-pt-9 scroll-pb-2 overflow-y-auto overscroll-contain border-t empty:hidden">
        {groups.length > 0 ? (
          <Autocomplete.List aria-label="Results" className="px-2 pb-2 outline-none">
            {(group: RowGroup) => (
              <Autocomplete.Group key={group.value} items={group.items}>
                <Autocomplete.GroupLabel className="px-3 pt-2.5 pb-1 text-label text-muted-foreground">
                  {group.value}
                  {group.total === null ? null : <span className="text-faint tabular-nums"> {group.total.toLocaleString()}</span>}
                </Autocomplete.GroupLabel>
                <Autocomplete.Collection>
                  {(row: Row) => (
                    <Autocomplete.Item
                      key={row.href}
                      value={row}
                      tabIndex={-1}
                      render={<a href={row.href}>{row.content}</a>}
                      onClick={(e) => {
                        e.preventBaseUIHandler();
                        onRowClick(e, row.href);
                      }}
                      className="flex min-h-10 flex-wrap items-center gap-x-2.5 rounded-lg px-3 py-1.5 outline-none data-highlighted:focus-current data-highlighted:bg-muted sm:flex-nowrap"
                    />
                  )}
                </Autocomplete.Collection>
              </Autocomplete.Group>
            )}
          </Autocomplete.List>
        ) : null}
        {message ? (
          <p aria-hidden className={cn("text-sm text-muted-foreground wrap-anywhere", groups.length > 0 ? "px-5 pb-4" : "px-4 py-9 text-center")}>
            {message}
          </p>
        ) : null}
      </div>
      <div className="hidden shrink-0 items-center gap-4 border-t bg-muted px-4 py-2.5 text-label text-muted-foreground sm:flex">
        <KeyHint label="Navigate">↑↓</KeyHint>
        <KeyHint label="Open">↵</KeyHint>
        <KeyHint label="New tab">{commandKey}↵</KeyHint>
        <KeyHint label="Close" className="ms-auto">
          Esc
        </KeyHint>
      </div>
    </Autocomplete.Root>
  );
}

function Key({ children, className }: { children: ReactNode; className?: string | undefined }) {
  return (
    <kbd aria-hidden className={cn("inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded border bg-card px-1 font-sans text-label text-muted-foreground", className)}>
      {children}
    </kbd>
  );
}

function KeyHint({ label, children, className }: { label: string; children: ReactNode; className?: string | undefined }) {
  return (
    <span aria-hidden className={cn("inline-flex items-center gap-1.5", className)}>
      {label}
      <Key>{children}</Key>
    </span>
  );
}

const action = (href: string, label: string): Row => ({
  href,
  content: (
    <span className="flex items-center gap-2 text-sm">
      <Plus aria-hidden strokeWidth={1.75} className="size-3.5 text-muted-foreground" />
      {label}
    </span>
  ),
});

const ACTIONS: RowGroup = {
  value: "Actions",
  total: null,
  items: [action("/migrations?add=record", "Add migration record"), action("/charts/new", "New chart")],
};

/** The groups with a match, each with its first rows and how many matches it has in all. */
function resultGroups(data: SearchData, query: string): RowGroup[] {
  const found = searchEverything({ ...data, query });
  return [
    { value: "Components", total: found.components.length, items: found.components.slice(0, MAX_GROUP_ROWS).map(componentRow) },
    { value: "Packages", total: found.packages.length, items: found.packages.slice(0, MAX_GROUP_ROWS).map(packageRow) },
    { value: "Repos", total: found.repos.length, items: found.repos.slice(0, MAX_GROUP_ROWS).map(repoRow) },
  ].filter((g) => g.total > 0);
}

/** A row's name and badge, which share the first of two lines below sm. From sm the badge comes after the row's other text. */
function RowName({ children, badge }: { children: ReactNode; badge?: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2 max-sm:basis-full sm:contents">
      <span className="truncate font-mono text-sm">{children}</span>
      {badge ? <span className="flex shrink-0 sm:order-1">{badge}</span> : null}
    </span>
  );
}

const FACTS = "shrink-0 text-xs text-muted-foreground tabular-nums sm:order-2 sm:ms-auto";

/** A component in one repo opens that repo's page for it, and one in several opens its page across repos. */
function componentRow(row: ComponentRow<ComponentSummary>): Row {
  const { componentId, deprecated, totalOccurrences, repoCount, repoId } = row.pick;
  return {
    href: repoId === null ? `/components/${encodeURIComponent(componentId)}` : componentHref(repoId, componentId),
    content: (
      <>
        <RowName badge={deprecated ? <DeprecatedBadge /> : null}>
          {marked(row.exportName, row.matched)}
          {row.disambiguator ? (
            <span title={row.disambiguator} className="text-muted-foreground"> {shortenPath(row.disambiguator)}</span>
          ) : null}
        </RowName>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground sm:flex-initial sm:shrink-9999">
          {row.local ? localLabel(row) : row.packageName === null ? null : <PackageName name={row.packageName} />}
        </span>
        <span className={FACTS}>
          {count(totalOccurrences, "use")} · {count(repoCount, "repo")}
        </span>
      </>
    ),
  };
}

function packageRow({ summary, matched }: SummaryMatch<PackageSummary>): Row {
  return {
    href: `/packages/${encodeURIComponent(summary.packageName)}`,
    content: (
      <>
        <RowName>{marked(summary.packageName, matched)}</RowName>
        <span className={FACTS}>
          {count(summary.componentCount, "component")}
          {summary.deprecatedCount > 0 ? (
            <> · <span className="font-medium text-status-warn-text">{summary.deprecatedCount.toLocaleString()} deprecated</span></>
          ) : null}
          {" · "}{count(summary.consumerCount, "repo")}
        </span>
      </>
    ),
  };
}

function repoRow({ summary, matched }: SummaryMatch<RepoSummary>): Row {
  return {
    href: `/repos/${encodeURIComponent(summary.repoId)}`,
    content: (
      <>
        <RowName>{marked(summary.repoId, matched)}</RowName>
        <time dateTime={summary.arrivedAt} title={formatAbsoluteUtc(summary.arrivedAt)} className={FACTS}>
          Scanned {relativeTime(summary.arrivedAt)}
        </time>
      </>
    ),
  };
}
