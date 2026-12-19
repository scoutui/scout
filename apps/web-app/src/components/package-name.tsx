/** How much of a scope stays, ellipsis included, when a name is cut: `@acme…`. */
const SCOPE_KEPT = 6;

/**
 * A package's name in the monospace face, its scope muted unless `mutedScope` is false. Where the whole name doesn't
 * fit its box, the scope is cut just before its slash, down to its first few characters (`@acme-ve…/button`), and the
 * rest is cut at its end only when it alone doesn't fit. While its table row is hovered or holds keyboard focus, a cut
 * part scrolls to show its end. The whole name stays in the page. The box takes its width from where it sits, such as a
 * grid cell, not from the name.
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
  if (slash < 0) return <span className="block min-w-0 truncate font-mono">{name}</span>;
  const kept = `${Math.min(slash, SCOPE_KEPT)}ch`;
  const rest = name.slice(slash);
  const restWidth = `min(${rest.length}ch + 0.5px, 100% - ${kept})`;
  // The scope's width is a whole number of characters, so its ellipsis meets the slash.
  const scopeWidth = { minWidth: `calc(${kept} + 0.1px)`, maxWidth: `calc(round(down, 100% - ${restWidth} + 0.25px, 1ch) + 0.1px)` };
  return (
    <span className="flex min-w-0 font-mono">
      <span className={mutedScope ? "shrink-0 truncate-reveal text-muted-foreground" : "shrink-0 truncate-reveal"} style={scopeWidth}>
        <span>{name.slice(0, slash)}</span>
      </span>
      <span className="truncate-reveal" style={{ minWidth: restWidth }}>
        <span>{rest}</span>
      </span>
    </span>
  );
}
