import type { CSSProperties } from "react";

/**
 * A package's name in the monospace face, its scope muted unless `mutedScope` is false. Where the whole name doesn't
 * fit its box, the scope reads `@…`, and a name still too long is cut at the end. CSS picks the form from the name's
 * length in characters. The box takes its width from where it sits, such as a grid cell, not from the name.
 *
 * With `wrap`, the whole name always shows, in two parts that each keep to one line where they fit, so a name that wraps
 * breaks after its scope: for lists to pick a package from, where the scope is what tells `@acme/remix` from
 * `@sentry/remix`.
 */
export function PackageName({ name, mutedScope = true, wrap = false }: { name: string; mutedScope?: boolean; wrap?: boolean }) {
  const slash = name.startsWith("@") ? name.indexOf("/") : -1;
  if (wrap) {
    return (
      <span className="block min-w-0 font-mono [overflow-wrap:anywhere]">
        {slash < 0 ? (
          name
        ) : (
          <>
            <span className="inline-block">
              <span className={mutedScope ? "text-muted-foreground" : undefined}>{name.slice(0, slash)}</span>/
            </span>
            <span className="inline-block">{name.slice(slash + 1)}</span>
          </>
        )}
      </span>
    );
  }
  if (slash < 0) return <span className="block min-w-0 truncate font-mono">{name}</span>;
  const scope = mutedScope ? "shrink-0 text-muted-foreground" : "shrink-0";
  return (
    <span className="@container flex min-w-0 font-mono" style={{ "--chars": name.length } as CSSProperties}>
      <span className={`if-name-fits ${scope}`}>{name.slice(0, slash)}</span>
      <span aria-hidden className={`if-name-overflows ${scope}`}>@…</span>
      <span className="min-w-0 truncate">{name.slice(slash)}</span>
    </span>
  );
}
