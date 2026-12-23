"use client";
import { type ReactNode, useRef, useState, useTransition } from "react";
import { FileX, Trash2, UserCog, UserMinus } from "lucide-react";
import { showMoreAuditLog } from "@/app/settings/audit-log-actions";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_NAMES, type Role } from "@/lib/access";
import { actionErrorMessage } from "@/lib/action-error";
import type { AuditLogEntry, AuditLogPage } from "@/lib/audit-log";
import { formatDateTimeUtc } from "@/lib/format-absolute";

const ARTICLE: Record<Role, string> = { viewer: "a", editor: "an", admin: "an" };
const STACKED_CELL = "max-md:block max-md:p-0";

/**
 * The Settings page's Audit log tab: when each change was made, who made it and what it was, with Show more while there
 * are older ones than the `latest`. Below `md` each is a stacked block instead of a table row.
 */
export function AuditLog({ latest }: { latest: AuditLogPage }) {
  const [{ entries, more }, setPage] = useState(latest);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);

  const showMore = () => {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const result = await showMoreAuditLog(entries.length);
      if (!result.ok) return setError(actionErrorMessage(result.error, "see the audit log", "Couldn't load more. Try again."));
      setPage(result);
      if (!result.more) listRef.current?.focus({ preventScroll: true });
    });
  };

  if (entries.length === 0) return <p className="text-muted-foreground">No changes</p>;
  return (
    <div className="space-y-2">
      <div ref={listRef} tabIndex={-1} className="outline-none">
        <Table flush className="max-md:block">
          <TableHeader className="max-md:hidden">
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead className="w-3/10">Who</TableHead>
              <TableHead>Change</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block max-md:divide-y">
            {entries.map((entry) => (
              <TableRow key={entry.id} className="max-md:flex max-md:flex-wrap max-md:justify-between max-md:gap-x-3 max-md:gap-y-1 max-md:p-3 max-md:first:pt-0">
                <TableCell className={`${STACKED_CELL} text-muted-foreground max-md:order-3 max-md:text-xs`}>
                  {formatDateTimeUtc(entry.at)}
                </TableCell>
                <TableCell className={`${STACKED_CELL} whitespace-normal wrap-anywhere max-md:order-2 max-md:text-xs max-md:text-muted-foreground`}>
                  {entry.actorEmail}
                </TableCell>
                <TableCell className={`${STACKED_CELL} whitespace-normal max-md:w-full wrap-anywhere max-md:order-1`}>
                  <Change entry={entry} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {more ? <Button variant="ghost" className="-ms-3 mt-1.5" disabled={pending} focusableWhenDisabled onClick={showMore}>Show more</Button> : null}
      </div>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

/** What an entry changed, with an icon for its kind and the person or repo it was about in bold. */
function Change({ entry }: { entry: AuditLogEntry }) {
  if ("subjectEmail" in entry) {
    const person = <strong className="font-medium">{entry.subjectEmail}</strong>;
    return entry.toRole === null
      ? <WithIcon icon={<UserMinus aria-hidden />}>Removed {person}</WithIcon>
      : <WithIcon icon={<UserCog aria-hidden />}>Made {person} {ARTICLE[entry.toRole]} {ROLE_NAMES[entry.toRole]}</WithIcon>;
  }
  const repo = <strong className="font-medium">{entry.repoId}</strong>;
  return entry.commitSha === null
    ? <WithIcon icon={<Trash2 aria-hidden />}>Deleted {repo}</WithIcon>
    : <WithIcon icon={<FileX aria-hidden />}>Removed a scan of {repo} <span className="text-muted-foreground">({entry.commitSha.slice(0, 7)})</span></WithIcon>;
}

function WithIcon({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-start gap-2 [&_svg]:mt-0.75 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
      {icon}
      <span>{children}</span>
    </span>
  );
}
