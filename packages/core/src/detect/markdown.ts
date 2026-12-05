export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface Heading {
  readonly level: HeadingLevel;
  readonly text: string;
}

export interface Section {
  readonly heading: Heading;
  /** True when the section has a non-blank line that is not a heading, including nested sections. */
  readonly hasContent: boolean;
}

/** Stands for an inline code span in `prose`; it is neither whitespace nor part of a path. */
export const codePlaceholder = "\u0000";

/**
 * The parts of an instruction file that detection needs. The parser is line-based: it knows ATX
 * headings, fenced code (at any indentation, so fences in list items count), single-line inline
 * code, backslash escapes, and HTML comments.
 */
export interface MarkdownDocument {
  /** True when the text contains nothing but whitespace and HTML comments. */
  readonly isEmpty: boolean;
  /** One section per ATX heading outside code and comments, in document order. */
  readonly sections: readonly Section[];
  /** Inline code spans and lines of fenced code, in document order. */
  readonly code: readonly string[];
  /**
   * For each line outside fenced code, its text without HTML comments; each code span becomes
   * `codePlaceholder`.
   */
  readonly prose: readonly string[];
}

type ParsedLine =
  | { readonly kind: "heading"; readonly heading: Heading }
  | { readonly kind: "text" | "code"; readonly blank: boolean }
  | { readonly kind: "fence" };

interface Fence {
  readonly char: string;
  readonly length: number;
  /** For a fence on a list-marker line, the column where the list item's content starts. */
  readonly itemIndent: number | undefined;
}

interface ScannedLine {
  /** The line without HTML comments; code spans are kept with their backticks. */
  readonly visible: string;
  readonly prose: string;
  readonly code: readonly string[];
  readonly inComment: boolean;
}

// A fence may follow list markers on the same line, as in "- ```sh" or "1. ```".
const openingFencePattern = /^([ \t]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)*)(`{3,}|~{3,})(.*)$/;
const leadingWhitespacePattern = /^[ \t]*/;
const closingFencePattern = /^[ \t]*(`{3,}|~{3,})[ \t]*$/;
const commentStartPattern = /^ {0,3}<!--/;
const byteOrderMark = "\uFEFF";
const headingPattern = /^ {0,3}(#{1,6})(?=[ \t]|$)(.*)$/;
const closingSequencePattern = /(?:^|[ \t]+)#+$/;

export function parseMarkdown(text: string): MarkdownDocument {
  const lines: ParsedLine[] = [];
  const code: string[] = [];
  const prose: string[] = [];
  let fence: Fence | undefined;
  let inComment = false;

  const source = text.startsWith(byteOrderMark) ? text.slice(byteOrderMark.length) : text;
  for (const line of source.split(/\r\n|\r|\n/)) {
    if (fence !== undefined && endsListItem(line, fence)) {
      // An unclosed fence in a list item ends with the item; this line is read as Markdown.
      fence = undefined;
    }
    if (fence !== undefined) {
      if (closesFence(line, fence)) {
        fence = undefined;
        lines.push({ kind: "fence" });
      } else {
        code.push(line);
        lines.push({ kind: "code", blank: line.trim() === "" });
      }
      continue;
    }
    if (!inComment) {
      fence = openingFence(line);
      if (fence !== undefined) {
        lines.push({ kind: "fence" });
        continue;
      }
    }
    // A line that starts or continues an HTML comment belongs to an HTML block, never a heading.
    const inHtmlBlock = inComment || commentStartPattern.test(line);
    const scanned = scanLine(line, inComment);
    inComment = scanned.inComment;
    for (const span of scanned.code) {
      code.push(span);
    }
    prose.push(scanned.prose);
    // The heading marker is checked on the original line, so "##<!-- -->Text" is not a heading.
    const heading =
      inHtmlBlock || !headingPattern.test(line) ? undefined : parseHeading(scanned.visible);
    lines.push(
      heading === undefined
        ? { kind: "text", blank: scanned.visible.trim() === "" }
        : { kind: "heading", heading },
    );
  }

  return {
    isEmpty: lines.every((line) => line.kind === "text" && line.blank),
    sections: collectSections(lines),
    code,
    prose,
  };
}

function openingFence(line: string): Fence | undefined {
  const match = openingFencePattern.exec(line);
  const prefix = match?.[1] ?? "";
  const marker = match?.[2];
  if (marker === undefined) {
    return undefined;
  }
  const char = marker.charAt(0);
  // A backtick fence cannot have a backtick in its info string.
  if (char === "`" && (match?.[3] ?? "").includes("`")) {
    return undefined;
  }
  const itemIndent = prefix.trim() === "" ? undefined : columnWidth(prefix);
  return { char, length: marker.length, itemIndent };
}

/** True when a non-blank line is indented less than the content of the fence's list item. */
function endsListItem(line: string, fence: Fence): boolean {
  if (fence.itemIndent === undefined || line.trim() === "") {
    return false;
  }
  const indent = leadingWhitespacePattern.exec(line)?.[0] ?? "";
  return columnWidth(indent) < fence.itemIndent;
}

/** The width of text in columns, with tab stops every four columns as in CommonMark. */
function columnWidth(text: string): number {
  let column = 0;
  for (const char of text) {
    column += char === "\t" ? 4 - (column % 4) : 1;
  }
  return column;
}

function closesFence(line: string, fence: Fence): boolean {
  const marker = closingFencePattern.exec(line)?.[1];
  return marker !== undefined && marker.charAt(0) === fence.char && marker.length >= fence.length;
}

function parseHeading(line: string): Heading | undefined {
  const match = headingPattern.exec(line);
  const marker = match?.[1];
  if (marker === undefined) {
    return undefined;
  }
  const text = (match?.[2] ?? "").trim().replace(closingSequencePattern, "").trim();
  // The pattern matches one to six hashes, so the length is a valid level.
  return { level: marker.length as HeadingLevel, text };
}

/** Splits one line outside fenced code into visible text, prose, and inline code. */
function scanLine(line: string, startsInComment: boolean): ScannedLine {
  let visible = "";
  let prose = "";
  const code: string[] = [];
  let inComment = startsInComment;
  let index = 0;

  while (index < line.length) {
    if (inComment) {
      const end = line.indexOf("-->", index);
      if (end === -1) {
        break;
      }
      inComment = false;
      index = end + 3;
      continue;
    }
    const char = line.charAt(index);
    if (char === "\\" && index + 1 < line.length) {
      const escaped = line.slice(index, index + 2);
      visible += escaped;
      prose += escaped;
      index += 2;
      continue;
    }
    if (line.startsWith("<!--", index)) {
      inComment = true;
      // The closing "-->" may overlap the opener, as in "<!-->" and "<!--->".
      index += 2;
      continue;
    }
    if (char === "`") {
      const length = backtickRunLength(line, index);
      const close = findClosingRun(line, index + length, length);
      if (close === -1) {
        visible += line.slice(index, index + length);
        prose += line.slice(index, index + length);
      } else {
        code.push(codeSpanContent(line.slice(index + length, close)));
        visible += line.slice(index, close + length);
        prose += codePlaceholder;
      }
      index = close === -1 ? index + length : close + length;
      continue;
    }
    visible += char;
    prose += char;
    index += 1;
  }

  return { visible, prose, code, inComment };
}

function backtickRunLength(line: string, start: number): number {
  let end = start;
  while (line.charAt(end) === "`") {
    end += 1;
  }
  return end - start;
}

/** Finds the next run of exactly `length` backticks, or -1. */
function findClosingRun(line: string, from: number, length: number): number {
  let index = from;
  while (index < line.length) {
    if (line.charAt(index) === "`") {
      const runLength = backtickRunLength(line, index);
      if (runLength === length) {
        return index;
      }
      index += runLength;
    } else {
      index += 1;
    }
  }
  return -1;
}

function codeSpanContent(raw: string): string {
  const padded = raw.length >= 2 && raw.startsWith(" ") && raw.endsWith(" ") && raw.trim() !== "";
  return padded ? raw.slice(1, -1) : raw;
}

/** Marks each section that has content, in one pass over a stack of open headings. */
function collectSections(lines: readonly ParsedLine[]): Section[] {
  const sections: { heading: Heading; hasContent: boolean }[] = [];
  // Levels on the stack strictly increase, so it never holds more than six sections.
  const open: { heading: Heading; hasContent: boolean }[] = [];
  for (const line of lines) {
    if (line.kind === "heading") {
      while ((open.at(-1)?.heading.level ?? 0) >= line.heading.level) {
        open.pop();
      }
      const section = { heading: line.heading, hasContent: false };
      sections.push(section);
      open.push(section);
    } else if (line.kind !== "fence" && !line.blank) {
      for (const section of open) {
        section.hasContent = true;
      }
    }
  }
  return sections;
}
