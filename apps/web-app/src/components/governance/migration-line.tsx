import Link from "next/link";
import type { MigrationStatus } from "@scoutui/web-shared";
import { PackageName } from "@/components/package-name";
import { cn } from "@/lib/utils";

/**
 * The lifecycle line on a detail page: the replacement, linking to `replacementHref` when it's given, or why the
 * component was retired. `className` can set a smaller size than the default `text-sm`.
 */
export function MigrationLine({ status, replacementHref, className }: { status: MigrationStatus; replacementHref?: string | undefined; className?: string | undefined }) {
  if (status.status === "active") return null;
  if (status.status === "retired") return <p className={cn("text-sm text-muted-foreground", className)}>Retired: {status.reason}</p>;

  const { packageName, exportName } = status.by;
  const full = exportName ? `${packageName}/${exportName}` : packageName;
  const nameClassName = "grid min-w-0 font-mono text-foreground";
  const width = { flex: `0 1 calc(${full.length}ch + 1px)` };
  const name = <PackageName name={full} mutedScope={false} />;

  return (
    <p className={cn("flex items-baseline gap-x-1.5 text-sm text-muted-foreground", className)}>
      <span className="shrink-0">Replaced by</span>
      {replacementHref ? (
        <Link href={replacementHref} aria-label={full} title={full} className={cn(nameClassName, "underline-offset-3 hover:underline")} style={width}>
          {name}
        </Link>
      ) : (
        <span title={full} className={nameClassName} style={width}>{name}</span>
      )}
    </p>
  );
}
