import { describe, expect, it } from "vitest";

import { ScanError, type ScanErrorCode } from "./errors.js";

describe("ScanError", () => {
  const cases: readonly { code: ScanErrorCode; problem: string }[] = [
    { code: "PATH_NOT_FOUND", problem: "Path not found" },
    { code: "NOT_A_DIRECTORY", problem: "Not a directory" },
    { code: "PATH_UNREADABLE", problem: "Cannot read directory" },
  ];

  it.each(cases)("names the problem and the path for $code", ({ code, problem }) => {
    const error = new ScanError(code, "./my repo");

    expect(error.code).toBe(code);
    expect(error.path).toBe("./my repo");
    expect(error.message).toBe(`${problem}: ./my repo`);
  });

  it("keeps the path exactly as entered", () => {
    const error = new ScanError("PATH_NOT_FOUND", "../Some Dir/");

    expect(error.message).toBe("Path not found: ../Some Dir/");
  });

  it("is an Error named ScanError", () => {
    const error = new ScanError("NOT_A_DIRECTORY", "file.txt");

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(ScanError);
    expect(error.name).toBe("ScanError");
  });

  it("keeps the underlying cause", () => {
    const cause = new Error("EACCES: permission denied");
    const error = new ScanError("PATH_UNREADABLE", "repo", { cause });

    expect(error.cause).toBe(cause);
  });

  it("has no cause when none is given", () => {
    const error = new ScanError("PATH_NOT_FOUND", "repo");

    expect(error.cause).toBeUndefined();
  });

  it("is thrown as a ScanError with its message", () => {
    const scan = (): never => {
      throw new ScanError("NOT_A_DIRECTORY", "README.md");
    };

    expect(scan).toThrow(ScanError);
    expect(scan).toThrow("Not a directory: README.md");
  });
});
