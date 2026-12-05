import type { FileContent } from "./fs/repo-fs.js";

/** A document imported from an instruction file with `@path`. */
export interface ImportedDocument {
  readonly path: string;
  readonly text: string;
}

/** A non-empty instruction file and the documents it imports, in import order. */
export interface InstructionFile {
  readonly path: string;
  readonly text: string;
  readonly imports: readonly ImportedDocument[];
}

/** Everything the rules need, collected once from the repository. */
export interface RepoSnapshot {
  /** Sorted root-relative file paths, excluding ignored directories. */
  readonly files: readonly string[];
  readonly instructions: readonly InstructionFile[];
  /** Paths of instruction files that exist but could not be read. */
  readonly instructionProblems: readonly string[];
  readonly packageJson: FileContent;
  readonly makefile: FileContent;
  readonly settings: FileContent;
  readonly mcp: FileContent;
  /** Sorted paths of `.claude/skills/<name>/SKILL.md`. */
  readonly skills: readonly string[];
  /** Sorted paths of `.claude/agents/*.md`. */
  readonly subagents: readonly string[];
}

export interface RuleOutcome {
  /** Integer from 0 to the rule's weight. */
  readonly points: number;
  /** What was or was not found, without configuration values. */
  readonly summary: string;
}

export interface Rule {
  /** Unique, stable, kebab-case. */
  readonly id: string;
  readonly title: string;
  readonly description: string;
  /** Positive integer; all weights sum to 100. */
  readonly weight: number;
  /** A pure function of the snapshot. */
  check(snapshot: RepoSnapshot): RuleOutcome;
}

/** `pass` at maximum, `fail` at 0, otherwise `partial`. */
export type CheckStatus = "pass" | "partial" | "fail";

export interface CheckResult {
  readonly id: string;
  readonly title: string;
  readonly status: CheckStatus;
  readonly points: number;
  readonly maxPoints: number;
  readonly summary: string;
}

export interface Report {
  readonly schemaVersion: 1;
  /** Version of the CLI package. */
  readonly toolVersion: string;
  /** Path exactly as entered. */
  readonly path: string;
  /** Sum of `checks[].points`. */
  readonly score: number;
  /** One result per rule, in rule order. */
  readonly checks: readonly CheckResult[];
}

export interface ScanOptions {
  /** Path as entered by the user. */
  readonly path: string;
  readonly toolVersion: string;
}
