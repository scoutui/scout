/** Props for a page's main heading, where the skip link moves focus. */
export const MAIN_HEADING = { id: "content", tabIndex: -1 } as const;

/** "Skip to content": the first Tab stop on every page, hidden until it has focus. */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_HEADING.id}`}
      className="absolute top-2.5 left-2.5 z-40 inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground not-focus:sr-only"
    >
      Skip to content
    </a>
  );
}
