/** Why a scan could not start. Each code maps to CLI exit code 1. */
export type ScanErrorCode = "PATH_NOT_FOUND" | "NOT_A_DIRECTORY" | "PATH_UNREADABLE";

const problems: Readonly<Record<ScanErrorCode, string>> = {
  PATH_NOT_FOUND: "Path not found",
  NOT_A_DIRECTORY: "Not a directory",
  PATH_UNREADABLE: "Cannot read directory",
};

/** A scan failure caused by the root path. The message names the path as the user entered it. */
export class ScanError extends Error {
  override readonly name = "ScanError";

  constructor(
    readonly code: ScanErrorCode,
    readonly path: string,
    options?: ErrorOptions,
  ) {
    super(`${problems[code]}: ${path}`, options);
  }
}
