"use client";
import { SearchInput } from "@/components/ui/search-input";

/**
 * In-panel record filter. Filters on the client and isn't kept in the URL.
 */
export function RecordSearch({
  value,
  onChange,
  count,
}: {
  value: string;
  onChange: (value: string) => void;
  count: number;
}) {
  return (
    <div className="max-w-sm space-y-1">
      <SearchInput
        type="search"
        value={value}
        onValueChange={onChange}
        placeholder="Search records…"
        aria-label="Search records by package, component or replacement"
      />
      <p aria-live="polite" className="text-xs tabular-nums text-muted-foreground">
        {value.trim() && count > 0
          ? `${count.toLocaleString()} ${count === 1 ? "record" : "records"} match`
          : " "}
      </p>
    </div>
  );
}
