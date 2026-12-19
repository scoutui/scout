"use client";
import { Check, CircleX, Copy, ListFilter, X } from "lucide-react";
import { type ReactNode, type RefObject, useState, useSyncExternalStore } from "react";
import { countText, filterText, isWordValue, pickGroups, pickVerb, plural, type UsageDue, type UsagePick, type UsageView, valueLabel, valueSpeech } from "@scoutui/web-shared/client";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { SwapIcon } from "@/components/ui/swap-icon";
import { cn } from "@/lib/utils";

/** The file list's inner edges: room for a row's chevron before the text, and the row's hover fill after it. */
export const GUTTERS = "ps-4 pe-4 sm:ps-6 sm:pe-3";

/** What the last copy from a Copy button did. */
export type CopyOutcome = "copied" | "failed";

const noSubscribe = () => () => {};
/** Whether the browser lets the page write to the clipboard. */
const canWriteClipboard = () => typeof navigator.clipboard?.writeText === "function";

/** A text link, or a button that reads as one. */
export const LINK =
  "cursor-pointer rounded-sm text-foreground underline decoration-muted-foreground/60 underline-offset-2 transition-colors hover:decoration-foreground motion-reduce:transition-none";

/**
 * The file list's toolbar, pinned under the top nav: the search, the Filter button below lg, the count, Clear filters from
 * sm and Copy list. The count starts a second line where the list is too narrow for one. With few calls it has no search
 * or Filter button and scrolls with the page. With `due` the count reads as work still to do.
 */
export function UsageToolbar({
  view,
  few,
  due,
  find,
  onFind,
  barRef,
  searchRef,
  onFilter,
  onClearFilters,
  onCopy,
  copyOutcome,
}: {
  view: UsageView;
  few: boolean;
  due: UsageDue | null;
  /** The search as the page URL holds it. */
  find: string;
  onFind: (find: string) => void;
  barRef: RefObject<HTMLDivElement | null>;
  searchRef: RefObject<HTMLInputElement | null>;
  onFilter: () => void;
  onClearFilters: () => void;
  onCopy: () => void;
  copyOutcome: CopyOutcome | null;
}) {
  return (
    <div ref={barRef} className={cn(GUTTERS, "-mt-2 flex flex-wrap items-center gap-2 bg-background py-2 @3xl:flex-nowrap", !few && "sticky z-20")} style={{ top: "var(--pin-top, 3.5rem)" }}>
      {few ? null : (
        <>
          <SearchBox inputRef={searchRef} find={find} onFind={onFind} />
          <Button
            variant="outline"
            aria-controls="usage-column-body"
            aria-keyshortcuts="f"
            title="Filter (F)"
            onClick={onFilter}
            className="cursor-pointer lg:hidden"
          >
            <ListFilter aria-hidden />
            Filter
            {view.active > 0 ? (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-xs font-semibold tabular-nums text-foreground">
                <span className="sr-only">, </span>
                {view.active}
                <span className="sr-only"> active</span>
              </span>
            ) : null}
          </Button>
        </>
      )}
      <div className="flex min-w-0 basis-full items-center gap-2 @3xl:flex-1 @3xl:basis-0">
        <span aria-live="polite" className={cn("text-xs tabular-nums text-muted-foreground", !few && "@3xl:ms-2")}>
          {countText(view, due)}
        </span>
        {/* Below sm, Clear filters sits after the pills instead. */}
        {view.active > 0 ? (
          <Button variant="ghost" size="xs" onClick={onClearFilters} className="cursor-pointer text-muted-foreground max-sm:hidden">
            Clear filters
          </Button>
        ) : null}
        <span className="ms-auto">
          <CopyListButton files={view.files} folder={null} disabled={view.shown === 0} outcome={copyOutcome} onCopy={onCopy} />
        </span>
      </div>
    </div>
  );
}

/**
 * The search box. It shows what the reader types at once and follows the URL when the URL's search changes some other
 * way, such as Back.
 */
function SearchBox({ inputRef, find, onFind }: { inputRef: RefObject<HTMLInputElement | null>; find: string; onFind: (find: string) => void }) {
  const [draft, setDraft] = useState(find);
  const [seen, setSeen] = useState(find);
  if (find !== seen) {
    setSeen(find);
    setDraft(find);
  }
  const change = (next: string) => {
    setDraft(next);
    onFind(next);
  };

  return (
    <SearchInput
      ref={inputRef}
      name="find"
      autoComplete="off"
      spellCheck={false}
      value={draft}
      onValueChange={change}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        if (draft) change("");
        else e.currentTarget.blur();
      }}
      aria-label="Search files and props"
      aria-keyshortcuts="/"
      placeholder="Search files and props…"
      shortcut="/"
      className="flex-1 sm:max-w-70"
      inputClassName="placeholder:text-sm"
    />
  );
}

/**
 * Copies a list of files: the toolbar's copies every file in view, a folder or package heading's (`folder` is its
 * label) only that folder's or package's. It reads "Copied" or "Couldn't copy" while `outcome` says so, and doesn't
 * show where the browser can't write to the clipboard.
 */
export function CopyListButton({ files, folder, disabled = false, outcome, onCopy }: { files: number; folder: string | null; disabled?: boolean; outcome: CopyOutcome | null; onCopy: () => void }) {
  const supported = useSyncExternalStore(noSubscribe, canWriteClipboard, () => true);
  const label = folder === null ? `Copy the list of ${plural(files, "file")}` : `Copy the list of ${plural(files, "file")} in ${folder}`;
  if (!supported) return null;
  return (
    <Button
      variant={folder === null ? "outline" : "ghost"}
      size={folder === null ? "default" : "xs"}
      onClick={onCopy}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn("cursor-pointer motion-reduce:transition-none", folder === null ? "max-sm:w-8 max-sm:px-0" : "text-muted-foreground", outcome === "failed" && "text-status-err hover:text-status-err")}
    >
      <SwapIcon shown={outcome ?? "ready"} icons={{ ready: <Copy />, copied: <Check />, failed: <CircleX /> }} />
      <span className={folder === null ? "max-sm:sr-only" : "max-md:sr-only"}>
        {outcome === "copied" ? "Copied" : outcome === "failed" ? "Couldn't copy" : folder === null ? "Copy list" : "Copy"}
      </span>
    </Button>
  );
}

/**
 * One pill per filtered prop, in the order first picked, then the package or folder; below sm, Clear filters after
 * them. Each pill's × removes that filter and tells `onRemoving` its position first.
 */
export function FilterPills({
  view,
  picks,
  onRemoveProp,
  onRemoveArea,
  onRemoving,
  onClearFilters,
}: {
  view: UsageView;
  picks: readonly UsagePick[];
  onRemoveProp: (prop: string) => void;
  onRemoveArea: () => void;
  onRemoving: (index: number) => void;
  onClearFilters: () => void;
}) {
  const groups = pickGroups(picks);
  const area = view.areas.find((a) => a.picked);
  return (
    <div className={cn(GUTTERS, "flex flex-wrap items-center gap-1.5 pb-2")}>
      {groups.map((group, i) => (
        <Pill
          key={group.prop}
          label={`Remove the filter ${filterText(group.picks, null, "", valueSpeech)}`}
          title={group.picks.length > 1 ? filterText(group.picks, null, "") : undefined}
          onRemove={() => {
            onRemoving(i);
            onRemoveProp(group.prop);
          }}
        >
          <span className="truncate font-mono">{group.prop}</span>
          <span className="truncate font-medium">
            {pickVerb(group.prop, group.picks) === "has" ? <span className="font-sans font-normal text-muted-foreground">has </span> : <span className="font-mono">= </span>}
            <PickedValues picks={group.picks} />
          </span>
        </Pill>
      ))}
      {area ? (
        <Pill
          label={`Remove the filter ${view.byPackage ? "package" : "folder"} ${area.label}`}
          onRemove={() => {
            onRemoving(groups.length);
            onRemoveArea();
          }}
        >
          <span className="text-muted-foreground">Used in</span>
          <span className="truncate font-mono font-medium">{area.label}</span>
        </Pill>
      ) : null}
      <Button variant="ghost" size="xs" onClick={onClearFilters} className="cursor-pointer text-muted-foreground motion-reduce:transition-none sm:hidden">
        Clear filters
      </Button>
    </div>
  );
}

/** A prop's picked values as its pill shows them: `ghost or outline`, with Expression, Unknown and Not set in words and a default marked `(default)`. */
function PickedValues({ picks }: { picks: readonly UsagePick[] }) {
  return picks.map((pick, i) => (
    <span key={`${pick.kind}:${pick.label}`}>
      {i > 0 ? <span className="font-sans font-normal text-muted-foreground">{i === picks.length - 1 ? " or " : ", "}</span> : null}
      {isWordValue(pick) ? <span className="font-sans font-normal text-muted-foreground">{valueLabel(pick)}</span> : <span className="font-mono">{valueLabel(pick)}</span>}
      {pick.kind === "default" ? <span className="font-sans font-normal text-muted-foreground"> (default)</span> : null}
    </span>
  ));
}

function Pill({ label, title, onRemove, children }: { label: string; title?: string | undefined; onRemove: () => void; children: ReactNode }) {
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-md border bg-background pl-2 pr-0.5 text-xs">
      <span className="flex min-w-0 items-center gap-1.5 truncate" title={title}>
        {children}
      </span>
      <Button
        variant="ghost"
        size="icon-xs"
        data-pill
        onClick={onRemove}
        aria-label={label}
        title="Remove filter"
        className="text-muted-foreground"
      >
        <X aria-hidden className="size-3.5" />
      </Button>
    </span>
  );
}
