/** Every string in a figure that a viewer reads, a text or label with its mark as one, leaving out colours and the marks' kind. */
export function figureTexts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(figureTexts);
  if (value === null || typeof value !== "object") return [];
  const { mark, ...rest } = value as Record<string, unknown>;
  return Object.entries(rest).flatMap(([key, v]) =>
    ["color", "palette", "kind", "align"].includes(key) ? [] : mark && (key === "text" || key === "label") ? [`${v}${mark}`] : figureTexts(v),
  );
}
