/** A short label that drops in under a `group/label` link on hover or focus, to say where the link goes. */
export function HoverLabel({ children }: { children: string }) {
  return (
    <span className="hover-label pointer-events-none absolute top-full left-0 mt-2 rounded-md bg-foreground px-2 py-0.5 font-sans text-xs leading-5 font-medium tracking-normal whitespace-nowrap text-background">
      {children}
    </span>
  );
}
