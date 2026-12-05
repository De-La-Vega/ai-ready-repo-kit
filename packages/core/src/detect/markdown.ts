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

/**
 * The parts of an instruction file that detection needs. The parser is line-based: it knows ATX
 * headings, fenced code, single-line inline code, backslash escapes, and HTML comments.
 */
export interface MarkdownDocument {
  /** True when the text contains nothing but whitespace and HTML comments. */
  readonly isEmpty: boolean;
  /** One section per ATX heading outside code and comments, in document order. */
  readonly sections: readonly Section[];
  /** Inline code spans and lines of fenced code, in document order. */
  readonly code: readonly string[];
  /** For each line outside fenced code, its text without HTML comments; code spans become a space. */
  readonly prose: readonly string[];
}

type ParsedLine =
  | { readonly kind: "heading"; readonly heading: Heading }
  | { readonly kind: "text" | "code"; readonly blank: boolean }
  | { readonly kind: "fence" };

interface Fence {
  readonly char: string;
  readonly length: number;
}

interface ScannedLine {
  /** The line without HTML comments; code spans are kept with their backticks. */
  readonly visible: string;
  readonly prose: string;
  readonly code: readonly string[];
  readonly inComment: boolean;
}

const openingFencePattern = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const closingFencePattern = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const headingPattern = /^ {0,3}(#{1,6})(?=[ \t]|$)(.*)$/;
const closingSequencePattern = /(?:^|[ \t]+)#+$/;

export function parseMarkdown(text: string): MarkdownDocument {
  const lines: ParsedLine[] = [];
  const code: string[] = [];
  const prose: string[] = [];
  let fence: Fence | undefined;
  let inComment = false;

  for (const line of text.split(/\r\n|\r|\n/)) {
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
    const scanned = scanLine(line, inComment);
    inComment = scanned.inComment;
    code.push(...scanned.code);
    prose.push(scanned.prose);
    const heading = parseHeading(scanned.visible);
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
  const marker = match?.[1];
  if (marker === undefined) {
    return undefined;
  }
  const char = marker.charAt(0);
  // A backtick fence cannot have a backtick in its info string.
  if (char === "`" && (match?.[2] ?? "").includes("`")) {
    return undefined;
  }
  return { char, length: marker.length };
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
      index += 4;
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
        prose += " ";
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

function collectSections(lines: readonly ParsedLine[]): Section[] {
  const sections: Section[] = [];
  lines.forEach((line, index) => {
    if (line.kind !== "heading") {
      return;
    }
    let hasContent = false;
    for (const next of lines.slice(index + 1)) {
      if (next.kind === "heading") {
        if (next.heading.level <= line.heading.level) {
          break;
        }
        continue;
      }
      if ((next.kind === "text" || next.kind === "code") && !next.blank) {
        hasContent = true;
        break;
      }
    }
    sections.push({ heading: line.heading, hasContent });
  });
  return sections;
}
