import { describe, expect, it } from "vitest";

import { isJsonObject, parseJsonObject } from "./json.js";

describe("parseJsonObject", () => {
  it("parses an object", () => {
    expect(parseJsonObject('{"hooks": {"Stop": []}}')).toEqual({
      status: "ok",
      value: { hooks: { Stop: [] } },
    });
  });

  it("accepts a leading byte order mark", () => {
    expect(parseJsonObject('﻿{"name": "repo"}')).toEqual({
      status: "ok",
      value: { name: "repo" },
    });
  });

  it("rejects invalid JSON with a fixed reason", () => {
    expect(parseJsonObject("{ not json")).toEqual({
      status: "invalid",
      reason: "is not valid JSON",
    });
  });

  it("never includes file content in the reason", () => {
    const secret = "sk-live-0123456789";
    const result = parseJsonObject(`{"token": "${secret}", }`);

    expect(result.status).toBe("invalid");
    expect(JSON.stringify(result)).not.toContain(secret);
  });

  it("rejects empty text", () => {
    expect(parseJsonObject("")).toEqual({ status: "invalid", reason: "is not valid JSON" });
  });

  it.each(["[]", "null", "42", '"text"', "true"])("rejects %s as not an object", (text) => {
    expect(parseJsonObject(text)).toEqual({ status: "invalid", reason: "is not a JSON object" });
  });

  it("keeps __proto__ as an own property without changing the prototype", () => {
    const result = parseJsonObject('{"__proto__": {"polluted": true}}');

    expect(result.status).toBe("ok");
    expect(Object.getPrototypeOf(result.status === "ok" ? result.value : null)).toBe(
      Object.prototype,
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("isJsonObject", () => {
  it("accepts a plain object", () => {
    expect(isJsonObject({ a: 1 })).toBe(true);
  });

  it.each([null, [], "x", 1, undefined])("rejects %s", (value) => {
    expect(isJsonObject(value)).toBe(false);
  });
});
