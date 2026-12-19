import type { TagRef } from "@scoutui/web-shared"

import { Badge } from "@/components/ui/badge"
import { paletteToken } from "@/lib/chart-palette"
import { cn } from "@/lib/utils"

/**
 * A single tag chip: the tag's colour is a small dot on the neutral chip rather
 * than a tinted background, so the label's contrast never depends on it.
 */
export function TagChip({
  tag,
  className,
}: {
  tag: TagRef
  className?: string
}) {
  return (
    <Badge
      variant="secondary"
      aria-label={tag.category ? `${tag.category}: ${tag.value}` : tag.value}
      className={cn("gap-1.5 border-border font-mono", className)}
    >
      <span
        aria-hidden
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: paletteToken(tag.color) }}
      />
      {tag.value}
    </Badge>
  )
}

/**
 * A row of tag chips kept to one line, so a tag-dense row never grows the
 * table's row height: up to `max` chips, then a "+N" chip with the hidden
 * values in its title. Renders nothing when there are no tags.
 */
export function TagChips({ tags, max = 2 }: { tags: TagRef[]; max?: number }) {
  if (tags.length === 0) return null

  const visible = tags.slice(0, max)
  const hidden = tags.slice(max)

  return (
    <span className="inline-flex items-center gap-1">
      {visible.map((tag) => (
        <TagChip key={tag.id} tag={tag} />
      ))}
      {hidden.length > 0 ? (
        <Badge
          variant="secondary"
          title={hidden.map((t) => t.value).join(", ")}
          aria-label={`${hidden.length} more: ${hidden.map((t) => t.value).join(", ")}`}
          className="border-border font-mono text-muted-foreground"
        >
          +{hidden.length.toLocaleString()}
        </Badge>
      ) : null}
    </span>
  )
}
