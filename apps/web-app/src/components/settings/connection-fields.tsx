"use client";
import { type ReactNode, type RefObject, useId } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ConnectionFieldProps } from "./destination-dialog";

export const MASK = "••••••••••••";

/** A read-only field standing in for a saved value, described as Hidden, with a button that replaces it. */
export function SavedValue({ id, text, inputRef, errorId, button, buttonLabel, onReplace }: {
  id: string; text: string; inputRef?: RefObject<HTMLInputElement | null>;
  /** The id of the error shown under the field, or null for none. */
  errorId: string | null;
  button: string; buttonLabel: string; onReplace: () => void;
}) {
  const hiddenId = `${id}-hidden`;
  return (
    <div className="flex gap-2">
      <Input
        ref={inputRef}
        id={id}
        readOnly
        value={text}
        aria-invalid={errorId !== null || undefined}
        aria-describedby={errorId !== null ? `${hiddenId} ${errorId}` : hiddenId}
        className="border-border font-mono text-muted-foreground"
      />
      <span id={hiddenId} className="sr-only">Hidden</span>
      <Button type="button" variant="outline" size="sm" className="h-8" aria-label={buttonLabel} onClick={onReplace}>{button}</Button>
    </div>
  );
}

/**
 * A destination's URL field, with a link to its docs. With a null `value` it's the saved URL as `savedText`, and Replace
 * swaps in an empty field and focuses it.
 */
export function UrlField({ value, onChange, error, errorId, inputRef, label, placeholder, savedText, replaceLabel, docs }: ConnectionFieldProps<string | null> & {
  label: string; placeholder: string; savedText: string; replaceLabel: string; docs: { href: string; text: ReactNode };
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-xs font-medium">{label}</label>
        <a
          href={docs.href}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-sm text-xs text-muted-foreground underline decoration-border underline-offset-3 hover:decoration-current"
        >
          {docs.text}
        </a>
      </div>
      {value === null ? (
        <SavedValue
          id={id}
          text={savedText}
          inputRef={inputRef}
          errorId={error !== null ? errorId : null}
          button="Replace"
          buttonLabel={replaceLabel}
          onReplace={() => {
            flushSync(() => onChange(""));
            inputRef.current?.focus();
          }}
        />
      ) : (
        <Input
          ref={inputRef}
          id={id}
          type="url"
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error !== null || undefined}
          aria-describedby={error !== null ? errorId : undefined}
          className="font-mono"
        />
      )}
      {error !== null ? <p id={errorId} role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
