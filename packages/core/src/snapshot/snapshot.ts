import { parseMarkdown } from "../detect/markdown.js";
import { createPathLookup, type PathLookup } from "../fs/exact-path.js";
import { joinPath, type DirResult, type RepoFs } from "../fs/repo-fs.js";
import type { InstructionFile, RepoSnapshot } from "../types.js";
import { createImportReader, type ImportReader } from "./imports.js";
import { compareCodeUnits, walk } from "./walk.js";

/** Instruction files at the root, in check order, and whether their imports are followed. */
const instructionPaths: readonly { readonly path: string; readonly followImports: boolean }[] = [
  { path: "CLAUDE.md", followImports: true },
  { path: ".claude/CLAUDE.md", followImports: true },
  { path: "AGENTS.md", followImports: false },
];

const skillsDirectory = ".claude/skills";
const subagentsDirectory = ".claude/agents";

/**
 * Collects everything the rules need from the repository. Fixed paths must match exactly,
 * including case. Nested read failures never reject.
 */
export async function collectSnapshot(fs: RepoFs): Promise<RepoSnapshot> {
  const lookup = createPathLookup(fs);
  const reader = createImportReader(fs, lookup);
  const [files, instructions, packageJson, makefile, settings, mcp, skills, subagents] =
    await Promise.all([
      walk(fs),
      collectInstructions(reader),
      reader.read("package.json"),
      reader.read("Makefile"),
      reader.read(".claude/settings.json"),
      reader.read(".mcp.json"),
      collectSkills(fs, lookup),
      collectSubagents(fs, lookup),
    ]);

  return {
    files,
    instructions: instructions.files,
    instructionProblems: instructions.problems,
    packageJson,
    makefile,
    settings,
    mcp,
    skills,
    subagents,
  };
}

async function collectInstructions(
  reader: ImportReader,
): Promise<{ files: InstructionFile[]; problems: string[] }> {
  const files: InstructionFile[] = [];
  const problems: string[] = [];
  // Sequential reads keep import order and the shared read cache deterministic.
  for (const { path, followImports } of instructionPaths) {
    const content = await reader.read(path);
    if (content.status === "unreadable") {
      problems.push(path);
    } else if (content.status === "ok" && !parseMarkdown(content.text).isEmpty) {
      const imports = followImports ? await reader.importsOf(path, content.text) : [];
      files.push({ path, text: content.text, imports });
    }
  }
  return { files, problems };
}

/** Paths of `.claude/skills/<name>/SKILL.md`; skill directories may be links inside the root. */
async function collectSkills(fs: RepoFs, lookup: PathLookup): Promise<string[]> {
  const listing = await listExactDirectory(fs, lookup, skillsDirectory);
  if (listing.status !== "ok") {
    return [];
  }
  const skills = await Promise.all(
    listing.entries
      .filter((entry) => entry.kind === "directory")
      .map(async (entry) => {
        const directory = joinPath(skillsDirectory, entry.name);
        const skill = await fs.readDir(directory);
        const hasSkillFile =
          skill.status === "ok" &&
          skill.entries.some((file) => file.name === "SKILL.md" && file.kind === "file");
        return hasSkillFile ? joinPath(directory, "SKILL.md") : undefined;
      }),
  );
  return skills.filter((path) => path !== undefined).sort(compareCodeUnits);
}

/** Paths of `.claude/agents/*.md`, without looking into subdirectories. */
async function collectSubagents(fs: RepoFs, lookup: PathLookup): Promise<string[]> {
  const listing = await listExactDirectory(fs, lookup, subagentsDirectory);
  if (listing.status !== "ok") {
    return [];
  }
  return listing.entries
    .filter((entry) => entry.kind === "file" && entry.name.endsWith(".md"))
    .map((entry) => joinPath(subagentsDirectory, entry.name))
    .sort(compareCodeUnits);
}

/** Lists a fixed directory only when every segment of its path matches exactly, including case. */
async function listExactDirectory(
  fs: RepoFs,
  lookup: PathLookup,
  path: string,
): Promise<DirResult> {
  const found = await lookup(path);
  return found === "found" ? fs.readDir(path) : { status: found };
}
