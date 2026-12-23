import { cn } from "@/lib/utils";

/** A scope this long or shorter is never cut. */
const SHORT_SCOPE = 6;

/**
 * A package's name, its scope muted unless `mutedScope` is false. Where the whole name doesn't fit its box, a scope of
 * more than a few characters is cut just before its slash, down to its start (`@acme-ve…/button`), and the rest is cut
 * at its end only when it alone doesn't fit. While its table row is hovered or holds keyboard focus, a cut
 * part scrolls to show its end. The whole name stays in the page.
 *
 * With `wrap`, the whole name always shows, in two parts that each keep to one line where they fit, so a name that wraps
 * breaks after its scope: for lists to pick a package from, where the scope is what tells `@acme/remix` from
 * `@sentry/remix`. It takes its typeface from where it sits.
 */
export function PackageName({ name, mutedScope = true, wrap = false }: { name: string; mutedScope?: boolean; wrap?: boolean }) {
  const slash = name.startsWith("@") ? name.indexOf("/") : -1;
  if (wrap) {
    return (
      <span className="block min-w-0 [overflow-wrap:anywhere]">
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
  if (slash < 0) return <span className="block min-w-0 truncate">{name}</span>;
  const short = slash <= SHORT_SCOPE;
  return (
    <span className="flex min-w-0">
      <span className={cn("truncate-reveal", short ? "shrink-0" : "min-w-[3em]", mutedScope && "text-muted-foreground")}>
        <span>{name.slice(0, slash)}</span>
      </span>
      <span className={cn("truncate-reveal", !short && "max-w-[calc(100%-3em)] shrink-0")}>
        <span>{name.slice(slash)}</span>
      </span>
    </span>
  );
}
