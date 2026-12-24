"use client";
import { useRef, useState } from "react";
import { FolderGit2, Package } from "lucide-react";
import type { PackageSummary, RepoSummary } from "@scoutui/web-shared";
import { plural } from "@scoutui/web-shared/client";
import { type PickerList, SearchPicker } from "@/components/ui/search-picker";
import { type Loaded, loadLists } from "@/lib/load-lists";

export type SubjectKind = "repo" | "package";

type Subject = { name: string; componentCount: number };

const KINDS = {
  repo: {
    Icon: FolderGit2,
    noun: "repo",
    url: "/api/repos",
    subjects: (rows: unknown[]) => (rows as RepoSummary[]).map((r) => ({ name: r.repoId, componentCount: r.componentCount })),
  },
  package: {
    Icon: Package,
    noun: "package",
    url: "/api/packages",
    subjects: (rows: unknown[]) => (rows as PackageSummary[]).map((p) => ({ name: p.packageName, componentCount: p.componentCount })),
  },
};

/** The page `name` opens. A repo keeps the section being shown, without its filters or scan. */
function hrefFor(kind: SubjectKind, name: string): string {
  if (kind === "package") return `/packages/${encodeURIComponent(name)}`;
  const repo = `/repos/${encodeURIComponent(name)}`;
  const { pathname, search } = window.location;
  if (/^\/repos\/[^/]+\/scans$/.test(pathname)) return `${repo}/scans`;
  const tab = /^\/repos\/[^/]+$/.test(pathname) ? new URLSearchParams(search).get("tab") : null;
  // `adoption` was the Migrations tab's earlier name.
  return tab === "migrations" || tab === "adoption" ? `${repo}?tab=migrations` : repo;
}

/** Keeps the name one word where no stylesheet says these spans sit side by side, so the heading reads exactly it. */
const JOINED = { display: "inline" };

/** A name in two tones. A long one loses its owner, down to nothing, before the name itself shortens. */
function Name({ name }: { name: string }) {
  const slash = name.lastIndexOf("/") + 1;
  return (
    <span className="flex min-w-0 flex-1">
      <span style={JOINED} className="min-w-0 truncate text-muted-foreground">{name.slice(0, slash)}</span>
      <span style={JOINED} className="max-w-full shrink-0 truncate font-semibold">{name.slice(slash)}</span>
    </span>
  );
}

/** The shown repo's or package's name, which opens the others to switch to. The list loads on the first open. */
export function SubjectPicker({ kind, name }: { kind: SubjectKind; name: string }) {
  const { Icon, url, subjects, noun } = KINDS[kind];
  const [loaded, setLoaded] = useState<Loaded<[unknown[]]> | null>(null);
  const loading = useRef(false);

  /** A load that fails runs again on the next open. */
  function load() {
    if (loading.current || (loaded && "data" in loaded)) return;
    loading.current = true;
    setLoaded(null);
    loadLists<[unknown[]]>(`Couldn't load ${noun}s.`, url).then((result) => {
      loading.current = false;
      setLoaded(result);
    });
  }

  const list: PickerList =
    loaded === null ? { message: "Loading…" }
    : "problem" in loaded ? { message: loaded.problem }
    : {
        options: subjects(loaded.data[0]).map((subject) => ({
          // Read as the list is drawn, which is only in the browser.
          href: hrefFor(kind, subject.name),
          name: subject.name,
          label: `${subject.name}, ${plural(subject.componentCount, "component")}`,
          current: subject.name === name,
          content: (
            <>
              <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <Name name={subject.name} />
              <span className="shrink-0 ps-2 text-xs text-muted-foreground tabular-nums">{plural(subject.componentCount, "component")}</span>
            </>
          ),
        })),
      };

  return (
    <span title={name} className="flex min-w-0 items-center pe-3">
      <SearchPicker label={name} findLabel={`Find a ${noun}`} noun={noun} list={list} onOpen={load} className="py-1">
        <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <Name name={name} />
      </SearchPicker>
    </span>
  );
}
