"use client";
import { type FormEvent, type ReactNode, type RefObject, type TransitionStartFunction, useCallback, useId, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { CheckRow, GroupedSearch, marked, rowHover } from "@/components/grouped-search";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { actionErrorMessage } from "@/lib/action-error";
import { type RepoRow, searchRepos } from "@/lib/identity-search";
import type { Destination, DestinationFieldErrors, DestinationSettings } from "@/lib/notification-destinations";
import { NOTIFICATION_MESSAGE_NAMES, NOTIFICATION_MESSAGES, type NotificationMessage } from "@/lib/notification-kinds";
import { cn } from "@/lib/utils";
import { SendTestButton, useTestResult } from "./send-test-button";

const NO_ERRORS: DestinationFieldErrors = { name: null, url: null, messages: null, repos: null };
const NEW_DESTINATION: DestinationSettings = { name: "", messages: [...NOTIFICATION_MESSAGES], allRepos: true, repoIds: [] };

export type DestinationSaveResult = { ok: true } | { ok: false; fieldErrors: DestinationFieldErrors } | { ok: false; error: string };
export type DestinationTestResult = { ok: true } | { ok: false; urlError: string } | { ok: false; error: string };

/** What a destination type's own fields are drawn with: their value, and the error to show under them with the control it focuses. */
export type ConnectionFieldProps<C> = {
  value: C;
  onChange: (value: C) => void;
  error: string | null;
  errorId: string;
  inputRef: RefObject<HTMLInputElement | null>;
};

/** What every destination type's own dialog takes. */
export type TypeDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button focus goes back to when the dialog closes. */
  openerRef: RefObject<HTMLButtonElement | null>;
  /** The destination to edit, or null to add one. */
  destination: Destination | null;
  /** Every repo, for Only selected repos. */
  repoIds: string[];
  onSaved: () => void;
};

type DestinationDialogProps<C> = TypeDialogProps & {
  title: string;
  submitLabel: string;
  /** Gives what the type's own fields open with. */
  connection: () => C;
  /** Draws the type's own fields, after Name. */
  renderConnection: (field: ConnectionFieldProps<C>) => ReactNode;
  save: (settings: DestinationSettings, connection: C) => Promise<DestinationSaveResult>;
  /** Posts the example of the first of `messages` through the type's own fields, saving nothing. */
  test: (messages: NotificationMessage[], connection: C) => Promise<DestinationTestResult>;
};

/**
 * The dialog every destination type adds and edits through: Name, the type's own fields, Messages and Repos, then Send
 * test, Cancel and the submit button. Errors show under their fields, and a failed save focuses the first. It opens
 * with `destination`'s settings, or both messages about all repos, and can't be closed while saving or testing.
 */
export function DestinationDialog<C>(props: DestinationDialogProps<C>) {
  const [pending, startTransition] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);
  return (
    <Dialog
      open={props.open}
      onOpenChange={(next, details) => {
        if (pending) details.cancel();
        else props.onOpenChange(next);
      }}
    >
      <DialogContent initialFocus={nameRef} finalFocus={props.openerRef} className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
        <DestinationForm {...props} nameRef={nameRef} pending={pending} startTransition={startTransition} />
      </DialogContent>
    </Dialog>
  );
}

/** The dialog's form, drawn afresh each time it opens. */
function DestinationForm<C>({
  onOpenChange, title, submitLabel, destination, repoIds, connection: openedWith, renderConnection, save, test, onSaved, nameRef, pending,
  startTransition,
}: DestinationDialogProps<C> & { nameRef: RefObject<HTMLInputElement | null>; pending: boolean; startTransition: TransitionStartFunction }) {
  const opened: DestinationSettings = destination ?? NEW_DESTINATION;
  const [name, setName] = useState(opened.name);
  const [messages, setMessages] = useState(opened.messages);
  const [allRepos, setAllRepos] = useState(opened.allRepos);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(opened.repoIds));
  const [connection, setConnection] = useState(openedWith);
  const [tested, setTested] = useState<boolean>();
  const [flash, setFlash] = useTestResult();
  const [fieldErrors, setFieldErrors] = useState(NO_ERRORS);
  const [error, setError] = useState<string | null>(null);
  const connectionEdits = useRef(0);
  const urlRef = useRef<HTMLInputElement>(null);
  const messagesRef = useRef<HTMLInputElement>(null);
  const reposRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const search = useCallback((query: string) => searchRepos(repoIds, query), [repoIds]);

  const clearError = (field: keyof DestinationFieldErrors) => setFieldErrors((errors) => ({ ...errors, [field]: null }));

  const changeConnection = (next: C) => {
    connectionEdits.current += 1;
    setConnection(next);
    setTested(undefined);
    setFlash(undefined);
    clearError("url");
  };

  const runTest = () => {
    if (pending) return;
    const edits = connectionEdits.current;
    setTested(undefined);
    setFlash(undefined);
    clearError("url");
    setError(null);
    startTransition(async () => {
      const result = await test(messages, connection);
      const current = connectionEdits.current === edits;
      if ("error" in result) setError(actionErrorMessage(result.error, "change notifications", "Couldn't send the test. Try again."));
      else if (current && !result.ok) setFieldErrors((errors) => ({ ...errors, url: result.urlError }));
      if (current) {
        setTested(result.ok);
        setFlash(result.ok ? "ok" : "failed");
      }
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setFieldErrors(NO_ERRORS);
    setError(null);
    startTransition(async () => {
      const result = await save({ name, messages, allRepos, repoIds: [...chosen] }, connection);
      if (result.ok) {
        onSaved();
        onOpenChange(false);
      } else if ("error" in result) {
        setError(actionErrorMessage(result.error, "change notifications", "Couldn't save. Try again."));
      } else {
        flushSync(() => setFieldErrors(result.fieldErrors));
        const fields = [["name", nameRef], ["url", urlRef], ["messages", messagesRef], ["repos", reposRef]] as const;
        fields.find(([field]) => result.fieldErrors[field] !== null)?.[1].current?.focus();
      }
    });
  };

  const fieldError = (field: keyof DestinationFieldErrors) =>
    fieldErrors[field] !== null ? <p id={`${id}-${field}-error`} role="alert" className="text-xs text-destructive">{fieldErrors[field]}</p> : null;
  const describedBy = (field: keyof DestinationFieldErrors) => (fieldErrors[field] !== null ? `${id}-${field}-error` : undefined);

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogTitle>{title}</DialogTitle>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-name`} className="block text-xs font-medium">Name</label>
        <Input
          ref={nameRef}
          id={`${id}-name`}
          required
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            clearError("name");
          }}
          placeholder="Design system team"
          autoComplete="off"
          aria-invalid={fieldErrors.name !== null || undefined}
          aria-describedby={describedBy("name")}
        />
        {fieldError("name")}
      </div>
      {renderConnection({ value: connection, onChange: changeConnection, error: fieldErrors.url, errorId: `${id}-url-error`, inputRef: urlRef })}
      <fieldset className="min-w-0" aria-describedby={describedBy("messages")}>
        <legend className="mb-1.5 text-xs font-medium">Messages</legend>
        {fieldError("messages")}
        {NOTIFICATION_MESSAGES.map((message, index) => (
          <Choice
            key={message}
            ref={index === 0 ? messagesRef : undefined}
            id={`${id}-${message}`}
            type="checkbox"
            name={`${id}-messages`}
            checked={messages.includes(message)}
            onChange={(checked) => {
              setMessages((ticked) => NOTIFICATION_MESSAGES.filter((m) => (m === message ? checked : ticked.includes(m))));
              clearError("messages");
            }}
          >
            {NOTIFICATION_MESSAGE_NAMES[message]}
          </Choice>
        ))}
      </fieldset>
      <fieldset className="min-w-0" aria-describedby={describedBy("repos")}>
        <legend className="mb-1.5 text-xs font-medium">Repos</legend>
        {fieldError("repos")}
        {([true, false] as const).map((all) => (
          <Choice
            key={String(all)}
            ref={all ? undefined : reposRef}
            id={`${id}-${all ? "all" : "only"}-repos`}
            type="radio"
            name={`${id}-repos`}
            checked={allRepos === all}
            onChange={() => {
              setAllRepos(all);
              clearError("repos");
            }}
          >
            {all ? "All repos" : "Only selected repos"}
          </Choice>
        ))}
        {allRepos ? null : (
          <GroupedSearch<never, RepoRow>
            inputId={`${id}-search`}
            label="Search repos"
            placeholder="Search repos"
            search={search}
            emptyText="No repos scanned yet"
            className="ms-6.5 mt-1"
            listClassName="max-h-57"
            sections={(rows) => rows.map(({ repoId, matched }) => (
              <div key={repoId} className={cn("flex min-w-0", rowHover)}>
                <CheckRow
                  checked={chosen.has(repoId)}
                  onToggle={(input) => {
                    const next = new Set(chosen);
                    if (input.checked) next.add(repoId);
                    else next.delete(repoId);
                    setChosen(next);
                    clearError("repos");
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{marked(repoId, matched)}</span>
                </CheckRow>
              </div>
            ))}
            renderPackage={() => null}
            renderComponent={() => null}
          />
        )}
      </fieldset>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
      <div className="flex items-center gap-2">
        <SendTestButton type="button" result={flash} disabled={pending} focusableWhenDisabled onClick={runTest} />
        <output className="sr-only">{tested === undefined ? "" : tested ? "Test successful" : "Test failed"}</output>
        <DialogClose disabled={pending} render={<Button type="button" variant="ghost" size="sm" className="ms-auto" />}>Cancel</DialogClose>
        <Button type="submit" size="sm" disabled={pending} focusableWhenDisabled>{submitLabel}</Button>
      </div>
    </form>
  );
}

/** A checkbox or radio with its label after it. */
function Choice({ ref, id, type, name, checked, onChange, children }: {
  ref?: RefObject<HTMLInputElement | null> | undefined; id: string; type: "checkbox" | "radio"; name: string; checked: boolean;
  onChange: (checked: boolean) => void; children: ReactNode;
}) {
  return (
    <div className="flex min-h-7 items-center gap-2.5">
      <input ref={ref} id={id} type={type} name={name} checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 shrink-0 accent-foreground" />
      <label htmlFor={id} className="text-sm">{children}</label>
    </div>
  );
}
