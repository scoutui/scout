"use client";
import { type FormEvent, type RefObject, useEffect, useId, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { AlertTriangle, Check } from "lucide-react";
import { addChannel, testWebhook } from "@/app/settings/slack-channel-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { actionErrorMessage } from "@/lib/action-error";
import { cn } from "@/lib/utils";
import type { SlackChannelFieldErrors } from "@/lib/slack-channels";

const CREATE_WEBHOOK = "https://scoutui.dev/docs/guides/get-slack-messages#create-a-webhook-in-slack";
const NO_ERRORS: SlackChannelFieldErrors = { url: null, name: null };

/**
 * Asks for a name and a Slack webhook URL, then adds the channel once Slack accepts the test message. Send test posts
 * the test message to the URL without adding it, and Add then doesn't post again unless the URL has changed. It can't
 * be closed while adding or testing, and closing clears it. Focus goes back to `openerRef` when it closes.
 */
export function AddSlackChannelDialog({ open, onOpenChange, onAdded, openerRef }: {
  open: boolean; onOpenChange: (open: boolean) => void; onAdded: (channelId: string) => void; openerRef: RefObject<HTMLButtonElement | null>;
}) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [testResult, setTestResult] = useState<{ url: string; ok: boolean }>();
  const testedUrl = testResult?.ok ? testResult.url : undefined;
  const [flash, setFlash] = useState<"ok" | "failed">();
  const [fieldErrors, setFieldErrors] = useState(NO_ERRORS);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const urlRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const ids = { url: useId(), urlError: useId(), name: useId(), nameError: useId() };

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(undefined), 3000);
    return () => clearTimeout(timer);
  }, [flash]);

  const close = () => {
    setUrl("");
    setName("");
    setTestResult(undefined);
    setFlash(undefined);
    setFieldErrors(NO_ERRORS);
    setError(null);
    onOpenChange(false);
  };

  const test = () => {
    if (pending) return;
    const sent = url;
    setTestResult(undefined);
    setFlash(undefined);
    setFieldErrors((errors) => ({ ...errors, url: null }));
    setError(null);
    startTransition(async () => {
      const result = await testWebhook(sent);
      if ("error" in result) {
        setError(actionErrorMessage(result.error, "change notifications", "Couldn't reach Slack. Try again."));
        setTestResult({ url: sent, ok: false });
        setFlash("failed");
      } else if (urlRef.current?.value === sent) {
        setTestResult({ url: sent, ok: result.ok });
        setFlash(result.ok ? "ok" : "failed");
        if (!result.ok) {
          flushSync(() => setFieldErrors((errors) => ({ ...errors, url: result.urlError })));
          urlRef.current.focus();
        }
      }
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setFieldErrors(NO_ERRORS);
    setError(null);
    startTransition(async () => {
      const result = await addChannel({ url, name, testedUrl });
      if (result.ok) {
        onAdded(result.id);
        close();
      } else if ("error" in result) {
        setError(actionErrorMessage(result.error, "change notifications", "Couldn't add the channel. Try again."));
      } else {
        flushSync(() => setFieldErrors(result.fieldErrors));
        (result.fieldErrors.name !== null ? nameRef : urlRef).current?.focus();
      }
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => {
        if (pending) details.cancel();
        else if (!next) close();
      }}
    >
      <DialogContent initialFocus={nameRef} finalFocus={openerRef}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogTitle>Add Slack channel</DialogTitle>
          <div className="space-y-1.5">
            <label htmlFor={ids.name} className="block text-xs font-medium">Name</label>
            <Input
              ref={nameRef}
              id={ids.name}
              required
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setFieldErrors((errors) => ({ ...errors, name: null }));
              }}
              placeholder="Design system team"
              autoComplete="off"
              aria-invalid={fieldErrors.name !== null || undefined}
              aria-describedby={fieldErrors.name !== null ? ids.nameError : undefined}
            />
            {fieldErrors.name !== null ? <p id={ids.nameError} role="alert" className="text-xs text-destructive">{fieldErrors.name}</p> : null}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={ids.url} className="text-xs font-medium">Webhook URL</label>
              <a
                href={CREATE_WEBHOOK}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-sm text-xs text-muted-foreground underline decoration-border underline-offset-3 hover:decoration-current"
              >
                Create one in Slack
              </a>
            </div>
            <Input
              ref={urlRef}
              id={ids.url}
              type="url"
              required
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                setTestResult(undefined);
                setFlash(undefined);
                setFieldErrors((errors) => ({ ...errors, url: null }));
              }}
              placeholder="https://hooks.slack.com/services/…"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={fieldErrors.url !== null || undefined}
              aria-describedby={fieldErrors.url !== null ? ids.urlError : undefined}
              className="font-mono"
            />
            {fieldErrors.url !== null ? <p id={ids.urlError} role="alert" className="text-xs text-destructive">{fieldErrors.url}</p> : null}
          </div>
          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={pending} focusableWhenDisabled onClick={test} className="relative">
              <span className={cn("transition-opacity", flash && "opacity-0")}>Send test</span>
              {flash ? (
                <span aria-hidden className="absolute inset-0 grid place-items-center">
                  {flash === "ok" ? <Check className="size-4 text-status-ok" /> : <AlertTriangle className="size-4 text-destructive" />}
                </span>
              ) : null}
            </Button>
            <output className="sr-only">{testResult?.url === url ? (testResult.ok ? "Test successful" : "Test failed") : ""}</output>
            <DialogClose disabled={pending} render={<Button type="button" variant="ghost" size="sm" className="ms-auto" />}>Cancel</DialogClose>
            <Button type="submit" size="sm" disabled={pending} focusableWhenDisabled>Add</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
