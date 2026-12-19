"use client";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Check, Copy } from "lucide-react";
import { addDestination, editDestination, testDestination } from "@/app/settings/destination-actions";
import { Button } from "@/components/ui/button";
import { SwapIcon } from "@/components/ui/swap-icon";
import { Input } from "@/components/ui/input";
import { newSigningSecret } from "@/lib/signing-secret";
import { MASK, SavedValue, UrlField } from "./connection-fields";
import { DestinationDialog, type TypeDialogProps } from "./destination-dialog";

const WHAT_SCOUT_SENDS = "https://scoutui.dev/docs/reference/webhook-messages";

/** A webhook's URL and signing secret, with null for a saved one that's kept. */
type WebhookConnection = { url: string | null; secret: string | null };

/**
 * Adds a webhook, or edits `destination`, through the destination dialog with a URL and a signing secret as the webhook's
 * own fields. Add opens with a new secret. In Edit the saved URL shows only its origin and the saved secret stays hidden,
 * and saving or testing uses them until they're replaced.
 */
export function WebhookDialog({ destination, ...dialog }: TypeDialogProps) {
  return (
    <DestinationDialog<WebhookConnection>
      {...dialog}
      destination={destination}
      title={destination ? "Edit webhook" : "Add webhook"}
      submitLabel={destination ? "Save" : "Add"}
      connection={() => (destination ? { url: null, secret: null } : { url: "", secret: newSigningSecret() })}
      renderConnection={({ value, onChange, ...field }) => (
        <>
          <UrlField
            {...field}
            value={value.url}
            onChange={(url) => onChange({ ...value, url })}
            label="URL"
            placeholder="https://example.com/hooks/scout"
            savedText={destination?.origin ? `${destination.origin}/••••••••` : MASK}
            replaceLabel="Replace URL"
            docs={{ href: WHAT_SCOUT_SENDS, text: "What Scout sends" }}
          />
          <SigningSecretField
            value={value.secret}
            onChange={(secret) => onChange({ ...value, secret })}
            note={destination ? "You won't see it again. The old one stops working when you save." : "You won't see it again."}
          />
        </>
      )}
      save={(settings, connection) => {
        const input = { ...settings, ...connection, type: "webhook" } as const;
        return destination ? editDestination({ ...input, id: destination.id }) : addDestination(input);
      }}
      test={(messages, connection) => testDestination({ ...connection, type: "webhook", messages, id: destination?.id ?? null })}
    />
  );
}

/**
 * A new signing secret with Copy and `note` under it, or with a null `value`, the saved one hidden, and Regenerate, which
 * shows a new one and focuses Copy.
 */
function SigningSecretField({ value, onChange, note }: { value: string | null; onChange: (secret: string) => void; note: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  const copy = async (secret: string) => {
    setError(null);
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Couldn't copy the secret. Select it and copy it instead.");
    }
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium">Signing secret</label>
      {value === null ? (
        <SavedValue
          id={id}
          text={MASK}
          errorId={null}
          button="Regenerate"
          buttonLabel="Regenerate signing secret"
          onReplace={() => {
            flushSync(() => onChange(newSigningSecret()));
            copyRef.current?.focus();
          }}
        />
      ) : (
        <>
          <div className="flex gap-2">
            <Input id={id} readOnly value={value} aria-describedby={`${id}-note`} onFocus={(event) => event.target.select()} className="font-mono" />
            <Button ref={copyRef} type="button" variant="outline" onClick={() => void copy(value)}>
              <SwapIcon shown={copied ? "copied" : "ready"} icons={{ ready: <Copy />, copied: <Check /> }} />
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p id={`${id}-note`} className="text-xs text-muted-foreground">{note}</p>
          {error !== null ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
        </>
      )}
    </div>
  );
}
