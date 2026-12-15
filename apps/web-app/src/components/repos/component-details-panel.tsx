"use client";
import { Fragment, type ReactNode, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, ChevronDown, ChevronUp, Code, X } from "lucide-react";
import type { ComponentRow, DeclaredVerdictLists, DiffMark, GovernanceTracking, TopProp, TopPropValue } from "@scoutui/web-shared";
import { friendlyKind, isWordValue, plural, valueLabel, valueSpeech } from "@scoutui/web-shared/client";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { MigrationLine } from "@/components/governance/migration-line";
import { InfoNote } from "@/components/info-note";
import { Track } from "@/components/component-detail/usage/usage-column";
import { PackageName } from "@/components/package-name";
import { ComponentStory } from "@/components/repos/component-story";
import type { ComponentPanelFacts } from "@/lib/component-panel";
import { kindLabel, NO_PACKAGE_TITLE } from "@/lib/component-facets";
import { changeText } from "@/lib/scan-diff-view";
import { type SourceRef, sourceFileUrl } from "@/lib/source-link";
import { componentHref } from "@/lib/component-href";
import { packageArea, serializeSel } from "@/lib/usage-url";
import { cn } from "@/lib/utils";

/** A finished read of a component's facts: the facts, or that the read failed. */
export type PanelFactsResult = { state: "ready"; facts: ComponentPanelFacts } | { state: "error" };

/**
 * The panel's read for the selected component: its result, or while it loads, the last result the panel showed, which
 * is another component's, with that component's id, and `slow` once the read has taken long enough to show a skeleton
 * when there's none.
 */
export type PanelFactsState = PanelFactsResult | { state: "loading"; previous: PanelFactsResult | null; previousId: string | null; slow: boolean };

/**
 * Where the panel sits: beside the table, or in a bottom sheet on tablets and phones, which has no previous and next
 * buttons. The sheet covers the row's numbers, so it repeats them.
 */
export type PanelMode = "column" | "sheet";

const TOP = 3;
/** Declared props named in a verdict list before "Show N more"; a list one longer shows in full rather than hide a single name. */
const UNUSED_SHOWN = 4;
/** A prop value or a declared prop's name: the one chip shape the panel uses. */
const CHIP = "inline-flex min-h-6 min-w-0 max-w-full items-center rounded-md border bg-secondary px-1.5 font-mono text-xs";
const CHIP_LINK = "hover:border-muted-foreground/70";
const LINK = "rounded-sm underline decoration-border underline-offset-3 hover:decoration-current";
const ROW = "grid grid-cols-[minmax(0,1fr)_6rem_3.5rem] items-center gap-x-2.5 gap-y-1.5 text-sm";
/** A Top props row: the name, with its values on the line below. */
const PROP_ROW = "space-y-1.5 text-sm";
/** The name row sticks to the top of its scroll container and covers the container's padding there. */
const STICKY: Record<PanelMode, string> = { column: "-top-5 -mx-5 -mt-5 px-5 pt-5", sheet: "-top-3 -mx-4 -mt-3 px-4 pt-3" };

/**
 * The selected component's details: name and status, where else it's used,
 * its replacement or retirement, the way to its usage and source, its story
 * over time, then its most set props and the packages that use it most.
 */
export function ComponentDetailsPanel({
  repoId,
  row,
  linked,
  usedIn,
  mark,
  showChange,
  facts,
  previousUsesStory,
  entry,
  olderScanAt,
  otherRepos,
  source,
  mode,
  replacementHref,
  onPrevious,
  onNext,
  onClose,
}: {
  repoId: string;
  row: ComponentRow;
  /** The component has a usage page: the latest scan holds it. */
  linked: boolean;
  /** The Used in package the table is scoped to, if any. */
  usedIn: string | null;
  mark: DiffMark | undefined;
  /** Says the row's change since the previous scan, from `mark`. */
  showChange: boolean;
  facts: PanelFactsState;
  /** While the facts load, the last facts shown drew a uses story. */
  previousUsesStory: boolean;
  /** The stored tracking entry that charts the row's governing record in this repo, if any. */
  entry: GovernanceTracking | null;
  /** Where the shown scan sits in the repo's history when it isn't the latest; null on the latest. */
  olderScanAt: string | null;
  /** Other repos whose latest scan holds the component; null until it's known. */
  otherRepos: number | null;
  source: SourceRef | null;
  mode: PanelMode;
  /** The replacement's page, when this repo's latest scan holds the replacement. */
  replacementHref?: string | undefined;
  /** Undefined at the first row. */
  onPrevious?: (() => void) | undefined;
  /** Undefined at the last row. */
  onNext?: (() => void) | undefined;
  onClose: () => void;
}) {
  const usage = componentHref(repoId, row.componentId, packageArea(row.usedIn, usedIn));
  const ready = facts.state === "ready" ? facts.facts : null;
  const sourceHref = ready?.source && source ? sourceFileUrl(source.remote, source.commit, ready.source.filePath, ready.source.line ?? undefined) : null;
  // A uses story, or its place while the facts load, says the row's change after its summary, so the facts don't.
  const usesStory = entry === null && facts.state !== "error";
  const change = showChange && !usesStory ? changeText(mark, row.occurrenceCount) : null;
  const factItems = [
    ...(mode !== "column"
      ? [
          <span key="uses"><span className="font-medium tabular-nums text-foreground">{row.occurrenceCount.toLocaleString()}</span> {row.occurrenceCount === 1 ? "use" : "uses"}</span>,
          <span key="files"><span className="font-medium tabular-nums text-foreground">{row.fileCount.toLocaleString()}</span> {row.fileCount === 1 ? "file" : "files"}</span>,
        ]
      : []),
    ...(change ? [<span key="change" className="text-foreground">{change}</span>] : []),
    ...(otherRepos !== null && otherRepos > 0
      ? [
          <span key="repos">
            Used in{" "}
            <Link href={`/components/${encodeURIComponent(row.componentId)}`} className={LINK} title={`Opens ${row.displayName} across all repos`}>
              {plural(otherRepos, "other repo")}
            </Link>
          </span>,
        ]
      : mode === "column" && otherRepos === null
        ? [<span key="repos" aria-hidden className="h-5" />]
        : []),
  ];

  return (
    <div>
      <div className={cn("sticky z-10 flex items-start gap-2 bg-card pb-1.5", STICKY[mode])}>
        <h2 aria-label={row.displayName} className="min-w-0 flex-1 font-mono text-xl font-medium leading-tight text-balance wrap-anywhere">
          <WordBreaks text={row.displayName} />
        </h2>
        <div className="-mt-0.5 flex shrink-0 items-center gap-1">
          {mode !== "sheet" ? (
            <ButtonGroup>
              <Button variant="outline" size="icon-sm" aria-label="Previous component" disabled={!onPrevious} onClick={onPrevious}>
                <ChevronUp aria-hidden />
              </Button>
              <Button variant="outline" size="icon-sm" aria-label="Next component" disabled={!onNext} onClick={onNext}>
                <ChevronDown aria-hidden />
              </Button>
            </ButtonGroup>
          ) : null}
          <Button variant="ghost" size="icon-sm" aria-label="Close details" onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
      </div>

      <div className="space-y-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span className="min-w-0 font-mono" title={row.packageName ? undefined : NO_PACKAGE_TITLE}>
              {row.packageName ? <SlashSegments text={row.packageName} /> : "—"}
            </span>
            {row.disambiguator ? <span className="min-w-0 font-mono"><SlashSegments text={row.disambiguator} /></span> : null}
            <span>{kindLabel(friendlyKind(row.kind))}</span>
            {row.deprecated ? (
              <Badge variant="warning">
                <AlertTriangle aria-hidden />
                <span className="self-baseline leading-3.5">Deprecated</span>
              </Badge>
            ) : null}
          </div>

          {factItems.length > 0 ? (
            <p className={cn("flex gap-x-4 gap-y-1 text-sm text-muted-foreground", mode === "column" ? "flex-col" : "flex-wrap")}>{factItems}</p>
          ) : null}

          {row.migration ? <MigrationLine status={row.migration.status} replacementHref={replacementHref} /> : null}

          <div className="flex flex-wrap items-center gap-2">
            {linked ? (
              <Link href={usage} className={cn(buttonVariants({ size: "sm" }))}>
                Open usage
                <ArrowRight aria-hidden />
              </Link>
            ) : (
              <p className="text-xs text-muted-foreground">Not in the latest scan, so it has no usage page.</p>
            )}
            {sourceHref && ready?.source ? (
              <a
                href={sourceHref}
                target="_blank"
                rel="noopener noreferrer"
                title={ready.source.line === null ? ready.source.filePath : `${ready.source.filePath}:${ready.source.line}`}
                aria-label={`View ${row.displayName} source`}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                <Code aria-hidden />
                View source
              </a>
            ) : null}
          </div>
        </div>

        <ComponentStory repoId={repoId} row={row} mark={mark} showChange={showChange} entry={entry} facts={facts} previousUsesStory={previousUsesStory} olderScanAt={olderScanAt} usedIn={usedIn} />

        <TopProps repoId={repoId} row={row} linked={linked} facts={facts} />
        <TopPackages repoId={repoId} row={row} linked={linked} />
      </div>
    </div>
  );
}

/** A component name that may break before each capital that starts a word: `DataTableRow` before Table and Row, `HTMLInput` before Input. */
function WordBreaks({ text }: { text: string }) {
  return text.split(/(?<!^|[A-Z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/).map((word, i, all) => (
    <Fragment key={all.slice(0, i + 1).join("")}>
      {i > 0 ? <wbr /> : null}
      {word}
    </Fragment>
  ));
}

/** A package or path that breaks only after a `/`, or inside a part too long for the line on its own. */
function SlashSegments({ text }: { text: string }) {
  return text.split(/(?<=\/)/).map((segment, i, all) => (
    <Fragment key={all.slice(0, i + 1).join("")}>
      {i > 0 ? <wbr /> : null}
      <span className="inline-block max-w-full wrap-anywhere">{segment}</span>
    </Fragment>
  ));
}

function ListHead({ id, title, more, uses = true, info }: { id: string; title: string; more?: string | undefined; uses?: boolean; info?: ReactNode }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-2 text-label text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <h3 id={id}>
          {title}
          {more ? <span className="font-normal"> · {more}</span> : null}
        </h3>
        {info}
      </span>
      {uses ? <span aria-hidden>uses</span> : null}
    </div>
  );
}

/**
 * The three most set props with their most used values, each linking to usage filtered to it, then the declared props no
 * use passes, by verdict, each possibly unused one linking to its Unknown uses in usage when the component has some.
 * While they load, the last ones shown, faded, their chips unlinked, or with none, a skeleton once the read is slow, its
 * space held until then.
 */
function TopProps({ repoId, row, linked, facts }: { repoId: string; row: ComponentRow; linked: boolean; facts: PanelFactsState }) {
  if (facts.state === "error") return <p className="text-xs text-muted-foreground">Couldn't load some details.</p>;
  if (facts.state === "loading" && facts.previous) {
    return (
      <div aria-busy="true" className="opacity-60">
        <div className="space-y-6">
          <TopProps repoId={repoId} row={row} linked={false} facts={facts.previous} />
        </div>
      </div>
    );
  }
  if (facts.state === "loading") {
    return (
      <div aria-hidden className={cn(!facts.slow && "invisible")}>
        <div className="mb-2 h-[0.825rem] w-20 rounded bg-muted" />
        <ul className="space-y-3">
          {["first", "second", "third"].map((key) => (
            <li key={key} className={PROP_ROW}>
              <span className="block h-5 w-1/3 rounded bg-muted" />
              <span className="block h-6 w-2/3 rounded-md bg-muted" />
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const { props } = facts.facts;
  if (!props.kept) return <p className="text-xs text-muted-foreground">Top props are kept for the latest scan only.</p>;
  const unused = props.declared?.unused ?? [];
  const possiblyUnused = props.declared?.possiblyUnused ?? [];
  if (props.top.length === 0 && unused.length + possiblyUnused.length === 0) return null;
  return (
    <>
      {props.top.length > 0 ? (
        <section aria-labelledby="details-props">
          <ListHead id="details-props" title="Top props" uses={false} />
          <ul className="space-y-3">
            {props.top.map((p) => (
              <li key={p.name} className={PROP_ROW}>
                <span className="block truncate font-mono" title={p.name}>{p.name}</span>
                <span className="flex flex-wrap gap-1.5">
                  {p.values.slice(0, TOP).map((v) => (
                    <ValueChip
                      key={`${v.kind}:${v.label}`}
                      prop={p}
                      value={v}
                      href={linked ? componentHref(repoId, row.componentId, [["sel", serializeSel([{ prop: p.name, kind: v.kind, label: v.label }])]]) : null}
                    />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <VerdictList key={`unused:${row.componentId}`} id="details-unused" title="Unused props" names={unused} />
      <VerdictList
        key={`possibly-unused:${row.componentId}`}
        id="details-possibly-unused"
        title="Possibly unused props"
        names={possiblyUnused}
        info={props.declared ? <WhyPossiblyUnused repoId={repoId} row={row} why={props.declared.why} /> : null}
        unknown={
          props.declared && props.declared.why.unseenUses > 0
            ? { uses: props.declared.why.unseenUses, hrefOf: linked ? (name) => componentHref(repoId, row.componentId, [["sel", serializeSel([{ prop: name, kind: "unseen", label: "" }])]]) : null }
            : undefined
        }
      />
    </>
  );
}

/**
 * Why props on this component might be unused, a sentence for each reason that applies: uses Scout can't fully see, a
 * package component whose uses might set them, defaults Scout couldn't read.
 */
function WhyPossiblyUnused({ repoId, row, why }: { repoId: string; row: ComponentRow; why: DeclaredVerdictLists["why"] }) {
  const { unseenUses, packageComponentId, unreadDefaults } = why;
  return (
    <InfoNote label="Why these props might be unused" interactive={packageComponentId !== null}>
      {unseenUses > 0 ? <p>{plural(unseenUses, "use")} {unseenUses === 1 ? "spreads props or comes" : "spread props or come"} through a call or wrapper that can add props.</p> : null}
      {packageComponentId !== null ? (
        <p>
          Uses of{" "}
          <Link href={componentHref(repoId, packageComponentId)} className={cn(LINK, "font-mono")}>
            {row.packageName ? `${row.packageName}'s ${row.displayName}` : row.displayName}
          </Link>{" "}
          might set them.
        </p>
      ) : null}
      {unreadDefaults ? <p>Scout couldn't read their defaults.</p> : null}
    </InfoNote>
  );
}

/**
 * The declared props with one verdict, by name: the first few, then a button that shows the rest. With `unknown`, each
 * name is a chip that links to its Unknown uses, `uses` of them, unless `hrefOf` is null; without, a dimmed name.
 * Nothing when it has none.
 */
function VerdictList({
  id,
  title,
  names,
  info,
  unknown,
}: {
  id: string;
  title: string;
  names: string[];
  info?: ReactNode;
  unknown?: { uses: number; hrefOf: ((name: string) => string) | null } | undefined;
}) {
  const [open, setOpen] = useState(false);
  if (names.length === 0) return null;
  const capped = names.length > UNUSED_SHOWN + 1;
  const shown = capped && !open ? names.slice(0, UNUSED_SHOWN) : names;
  return (
    <section aria-labelledby={id}>
      <ListHead id={id} title={title} uses={false} info={info} />
      <ul className={cn("flex flex-wrap", unknown ? "gap-1.5" : "gap-x-3 gap-y-1.5")}>
        {shown.map((name) => (
          <li key={name} className="min-w-0 max-w-full">
            {unknown?.hrefOf ? (
              <Link href={unknown.hrefOf(name)} aria-label={`${name} Unknown, ${plural(unknown.uses, "use")}`} title={`Opens usage filtered to ${name} Unknown`} className={cn(CHIP, CHIP_LINK)}>
                <span className="truncate">{name}</span>
              </Link>
            ) : unknown ? (
              <span className={CHIP}><span className="truncate">{name}</span></span>
            ) : (
              <span className="flex min-h-6 items-center font-mono text-xs text-muted-foreground"><span className="truncate">{name}</span></span>
            )}
          </li>
        ))}
        {capped ? (
          <li className="flex items-center">
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn(LINK, "text-xs text-muted-foreground hover:text-foreground")}>
              {open ? "Show fewer" : `Show ${(names.length - UNUSED_SHOWN).toLocaleString()} more`}
            </button>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

/**
 * One of a prop's values with its uses: Expression muted for variables and expressions, and the default marked
 * `(default)`. A link's name starts with what it shows.
 */
function ValueChip({ prop, value, href }: { prop: TopProp; value: TopPropValue; href: string | null }) {
  const mark = value.kind === "default" ? " (default)" : "";
  const speech = valueSpeech(value);
  const body = (
    <>
      <span className={cn("min-w-0 truncate", isWordValue(value) && "font-sans text-muted-foreground")}>{valueLabel(value)}</span>
      {mark ? <span className="ms-1 shrink-0 font-sans text-muted-foreground">(default)</span> : null}
      <span className="ms-1 shrink-0 tabular-nums text-muted-foreground">{value.count.toLocaleString()}</span>
    </>
  );
  return href ? (
    <Link href={href} aria-label={`${speech}${mark}, ${plural(value.count, "use")}, ${prop.name}`} title={`Opens usage filtered to ${prop.name} ${speech}${mark}`} className={cn(CHIP, CHIP_LINK)}>
      {body}
    </Link>
  ) : (
    <span className={CHIP}>
      {body}
      <span className="sr-only"> {value.count === 1 ? "use" : "uses"}</span>
    </span>
  );
}

/** The packages in the scan with the most uses of the component, each linking to usage filtered to it. */
function TopPackages({ repoId, row, linked }: { repoId: string; row: ComponentRow; linked: boolean }) {
  const packages = Object.entries(row.usedIn ?? {}).sort(([a, x], [b, y]) => y.occurrenceCount - x.occurrenceCount || a.localeCompare(b));
  if (packages.length === 0) return null;
  const total = packages.reduce((n, [, counts]) => n + counts.occurrenceCount, 0);
  return (
    <section aria-labelledby="details-packages">
      <ListHead id="details-packages" title="Top packages" more={packages.length > TOP ? `${TOP} of ${packages.length.toLocaleString()}` : undefined} />
      <ul className="space-y-2">
        {packages.slice(0, TOP).map(([name, counts]) => (
          <li key={name} className={ROW}>
            {linked ? (
              <Link href={componentHref(repoId, row.componentId, packageArea(row.usedIn, name))} className="min-w-0 underline-offset-3 hover:underline" aria-label={name} title={`Opens usage filtered to ${name}`}>
                <PackageName name={name} />
              </Link>
            ) : (
              <span className="min-w-0" title={name}><PackageName name={name} /></span>
            )}
            <Track share={total > 0 ? counts.occurrenceCount / total : 0} />
            <span className="text-end tabular-nums text-muted-foreground">{counts.occurrenceCount.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
