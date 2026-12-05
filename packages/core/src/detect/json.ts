export type JsonObject = Readonly<Record<string, unknown>>;

/**
 * The outcome of parsing a file as a JSON object. `reason` is a fixed phrase that never quotes
 * file content, so it is safe to show in a report.
 */
export type JsonObjectResult =
  | { readonly status: "ok"; readonly value: JsonObject }
  | { readonly status: "invalid"; readonly reason: "is not valid JSON" | "is not a JSON object" };

const byteOrderMark = "﻿";

/** Returns true for a plain JSON object, not an array or null. */
export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Parses text as a JSON object, accepting a leading byte order mark. */
export function parseJsonObject(text: string): JsonObjectResult {
  const source = text.startsWith(byteOrderMark) ? text.slice(byteOrderMark.length) : text;
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    // The native error message can quote file content, so it is replaced with a fixed reason.
    return { status: "invalid", reason: "is not valid JSON" };
  }
  return isJsonObject(value)
    ? { status: "ok", value }
    : { status: "invalid", reason: "is not a JSON object" };
}
