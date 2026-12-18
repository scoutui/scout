import Link from "next/link";
import type { MigrationStatus } from "@scoutui/web-shared";
import { PackageName } from "@/components/package-name";
import { cn } from "@/lib/utils";

/**
 * The lifecycle line on a detail page: the replacement, or why the component was retired. `className` can set a smaller
 * size than the default `text-sm`.
 */
export function MigrationLine({ status, className }: { status: MigrationStatus; className?: string | undefined }) {
  if (status.status === "active") return null;
  if (status.status === "retired") return <p className={cn("text-sm text-muted-foreground", className)}>Retired: {status.reason}</p>;

  return (
    <p className={cn("flex items-baseline gap-x-1.5 text-sm text-muted-foreground", className)}>
      <span className="shrink-0">Replaced by</span>
      <ReplacementName by={status.by} />
    </p>
  );
}

/** A replacement's package and name, linking to `href` when it's given. Sits in a flex row, as wide as the name where it fits. */
export function ReplacementName({ by, href }: { by: Extract<MigrationStatus, { status: "superseded" }>["by"]; href?: string | undefined }) {
  const { packageName, exportName } = by;
  const full = exportName ? `${packageName}/${exportName}` : packageName;
  const className = "grid min-w-0 font-mono text-foreground";
  const width = { flex: `0 1 calc(${full.length}ch + 1px)` };
  const name = <PackageName name={full} mutedScope={false} />;

  return href ? (
    <Link href={href} aria-label={full} title={full} className={cn(className, "underline decoration-border underline-offset-3 hover:decoration-current")} style={width}>
      {name}
    </Link>
  ) : (
    <span title={full} className={className} style={width}>{name}</span>
  );
}
