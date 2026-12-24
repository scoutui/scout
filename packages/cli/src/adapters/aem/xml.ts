/**
 * A small XML reader for AEM's FileVault files (`.content.xml` and the other
 * XML under `jcr_root`): elements with their attributes, children and the
 * line and column of each start tag. Text content is not kept: FileVault
 * stores a node's properties as attributes. Comments, processing
 * instructions, CDATA and DOCTYPE are skipped.
 */

export type XmlElement = {
  readonly name: string;
  readonly attrs: Readonly<Record<string, string>>;
  readonly children: XmlElement[];
  /** 1-based position of the start tag's `<`. */
  readonly line: number;
  readonly column: number;
};

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** An attribute value with its entity and character references decoded. */
export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, ref: string) => {
    if (ref.startsWith("#x")) return safeCodePoint(Number.parseInt(ref.slice(2), 16)) ?? match;
    if (ref.startsWith("#")) return safeCodePoint(Number.parseInt(ref.slice(1), 10)) ?? match;
    return NAMED[ref] ?? match;
  });
}

function safeCodePoint(code: number): string | undefined {
  return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : undefined;
}

/** Offsets of each line's first character, for turning an offset into a line and column. */
function lineStarts(source: string): number[] {
  const starts = [0];
  for (let i = 0; i < source.length; i++) if (source.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}

function positionOf(starts: readonly number[], offset: number): { line: number; column: number } {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((starts[mid] ?? 0) <= offset) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo + 1, column: offset - (starts[lo] ?? 0) + 1 };
}

const TOKEN =
  /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
const ATTRIBUTE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/**
 * The document's root element. Throws when the file has no element, or when an
 * end tag doesn't match the open element, so a broken file is reported rather
 * than read wrongly.
 */
export function parseXml(source: string): XmlElement {
  const starts = lineStarts(source);
  const top: XmlElement[] = [];
  const stack: XmlElement[] = [];
  for (const match of source.matchAll(TOKEN)) {
    const [, closing, opening, attributeText, selfClosing] = match;
    if (closing !== undefined) {
      const open = stack.pop();
      if (open?.name !== closing) throw new Error(`</${closing}> at ${describe(starts, match.index)} doesn't close <${open?.name ?? "nothing"}>`);
      continue;
    }
    if (opening === undefined) continue;
    const attrs: Record<string, string> = {};
    for (const a of (attributeText ?? "").matchAll(ATTRIBUTE)) {
      const name = a[1];
      if (name !== undefined) attrs[name] = decodeEntities(a[2] ?? a[3] ?? "");
    }
    const element: XmlElement = { name: opening, attrs, children: [], ...positionOf(starts, match.index) };
    (stack.at(-1)?.children ?? top).push(element);
    if (selfClosing !== "/") stack.push(element);
  }
  if (stack.length > 0) throw new Error(`<${stack.at(-1)?.name}> is never closed`);
  const root = top[0];
  if (root === undefined) throw new Error("no XML element");
  return root;
}

function describe(starts: readonly number[], offset: number): string {
  const { line, column } = positionOf(starts, offset);
  return `${line}:${column}`;
}

/** Each match of `pattern` (global) in `source`: its first group that matched, and its position. */
export function matchesWithPositions(source: string, pattern: RegExp): { value: string; line: number; column: number }[] {
  const starts = lineStarts(source);
  const found: { value: string; line: number; column: number }[] = [];
  for (const match of source.matchAll(pattern)) {
    const value = match.slice(1).find((group) => group !== undefined);
    if (value !== undefined) found.push({ value, ...positionOf(starts, match.index) });
  }
  return found;
}
