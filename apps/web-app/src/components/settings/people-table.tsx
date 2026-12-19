"use client";
import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { changeRole, removeFromPeople } from "@/app/settings/people-actions";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE_NAMES, ROLES, type Role } from "@/lib/access";
import { actionErrorMessage } from "@/lib/action-error";
import { formatAbsoluteUtc } from "@/lib/format-absolute";
import type { PeopleResult, PersonListing } from "@/lib/people";
import { relativeTime } from "@/lib/relative-time";

/** The role a row shows as text, naming where an Admin set at install or a role from a group comes from. */
function roleLabel({ role, roleSource }: Pick<PersonListing, "role" | "roleSource">): string {
  if (roleSource === "install") return "Admin (set at install)";
  if (roleSource === "group") return `${ROLE_NAMES[role]} (from SSO group)`;
  return ROLE_NAMES[role];
}

const STACKED_CELL = "max-md:block max-md:p-0";

/**
 * Everyone who can sign in, with a role picker on each row whose `canChangeRole` is set and Remove on each row whose
 * `canRemove` is set. Last signed in counts back from `now`, the server's time. Below `md`
 * each person is a stacked block instead of a table row.
 */
export function PeopleTable({ people, now }: { people: PersonListing[]; now: Date }) {
  const [pending, startTransition] = useTransition();
  const [shown, showRole] = useOptimistic(people, (rows, change: { userId: string; role: Role }) =>
    rows.map((row) => (row.userId === change.userId ? { ...row, role: change.role } : row)));
  const [error, setError] = useState<string | null>(null);

  const report = (result: PeopleResult) => {
    if (!result.ok) setError(actionErrorMessage(result.error, "change roles", "Couldn't change the role. Try again."));
  };

  const pickRole = (userId: string, role: Role) => {
    setError(null);
    startTransition(async () => {
      showRole({ userId, role });
      report(await changeRole(userId, role));
    });
  };

  const remove = (userId: string) => {
    setError(null);
    startTransition(async () => {
      report(await removeFromPeople(userId));
    });
  };

  return (
    <div className="space-y-2">
      <div className="panel overflow-hidden">
        <Table className="max-md:block">
          <TableHeader className="hidden md:table-header-group">
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Last signed in</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="w-44" />
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block max-md:divide-y">
            {shown.map((person) => {
              return (
                <TableRow
                  key={person.userId}
                  className="max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:px-3 max-md:py-3"
                >
                  <TableCell className={`${STACKED_CELL} max-md:col-span-2 whitespace-normal font-medium max-md:empty:hidden`}>
                    {person.name}
                  </TableCell>
                  <TableCell className={`${STACKED_CELL} max-md:col-span-2 whitespace-normal wrap-anywhere text-muted-foreground`}>
                    {person.email}
                  </TableCell>
                  <TableCell className={`${STACKED_CELL} max-md:col-span-2 text-muted-foreground max-md:text-xs`}>
                    <span className="md:hidden">Last signed in </span>
                    {person.lastSignedInAt ? (
                      <span title={formatAbsoluteUtc(person.lastSignedInAt)}>{relativeTime(person.lastSignedInAt, now)}</span>
                    ) : "—"}
                  </TableCell>
                  <TableCell className={`${STACKED_CELL} py-0.5 max-md:pt-1`}>
                    {person.canChangeRole ? (
                      <Select
                        value={person.role}
                        disabled={pending}
                        onValueChange={(role: Role | null) => { if (role) pickRole(person.userId, role); }}
                        items={ROLES.map((role) => ({ value: role, label: ROLE_NAMES[role] }))}
                      >
                        <SelectTrigger aria-label={`Role for ${person.email}`} className="w-auto">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLES.map((role) => (
                            <SelectItem key={role} value={role}>{ROLE_NAMES[role]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : roleLabel(person)}
                  </TableCell>
                  <TableCell className={`${STACKED_CELL} max-md:pt-1 whitespace-normal max-md:empty:hidden`}>
                    {person.canRemove ? (
                      <RemoveButton email={person.email} pending={pending} onRemove={() => remove(person.userId)} />
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

function RemoveButton({ email, pending, onRemove }: { email: string; pending: boolean; onRemove: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const removeRef = useRef<HTMLButtonElement>(null);
  const promptId = useId();
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {confirming ? <span id={promptId} className="text-right text-xs wrap-anywhere">{`Remove ${email}?`}</span> : null}
      <div className="flex items-center gap-2">
        <Button
          ref={removeRef}
          variant={confirming ? "destructive" : "ghost"}
          size="xs"
          disabled={pending}
          aria-describedby={confirming ? promptId : undefined}
          onClick={confirming ? onRemove : () => setConfirming(true)}
          className={confirming ? undefined : "text-muted-foreground hover:text-destructive"}
        >
          Remove
        </Button>
        {confirming ? (
          <Button
            variant="ghost"
            size="xs"
            disabled={pending}
            onClick={() => {
              setConfirming(false);
              removeRef.current?.focus();
            }}
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
}
