import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { DiffStats } from "../types.js";

const execFileAsync = promisify(execFile);

export class GitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitError";
  }
}

export async function git(args: string[], cwd: string): Promise<string> {
  return (await gitRaw(args, cwd)).trim();
}

export async function gitRaw(args: string[], cwd: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd,
      maxBuffer: 32 * 1024 * 1024
    });
    return stdout;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new GitError(`git ${args.join(" ")} failed in ${cwd}: ${detail}`);
  }
}

export async function isGitRepo(cwd: string): Promise<boolean> {
  try {
    const result = await git(["rev-parse", "--is-inside-work-tree"], cwd);
    return result === "true";
  } catch {
    return false;
  }
}

export async function repoRoot(cwd: string): Promise<string> {
  return git(["rev-parse", "--show-toplevel"], cwd);
}

export async function revParse(cwd: string, ref: string): Promise<string> {
  return git(["rev-parse", ref], cwd);
}

export async function addWorktree(repo: string, target: string, baseSha: string): Promise<void> {
  await fs.rm(target, { recursive: true, force: true });
  await fs.mkdir(path.dirname(target), { recursive: true });
  await git(["worktree", "add", "--detach", target, baseSha], repo);
}

export async function removeWorktree(repo: string, target: string): Promise<void> {
  try {
    await git(["worktree", "remove", "--force", target], repo);
  } catch {
    await fs.rm(target, { recursive: true, force: true });
    try {
      await git(["worktree", "prune"], repo);
    } catch {
      // Best-effort cleanup only.
    }
  }
}

export async function hasChanges(cwd: string): Promise<boolean> {
  const status = await git(["status", "--porcelain"], cwd);
  return status.length > 0;
}

export async function commitAll(cwd: string, message: string): Promise<void> {
  await git(["add", "-A"], cwd);
  if (!(await hasChanges(cwd))) {
    return;
  }
  await git([
    "-c",
    "user.name=RepoBench",
    "-c",
    "user.email=repobench@example.invalid",
    "commit",
    "--no-verify",
    "-m",
    message
  ], cwd);
}

export async function diffFromBase(cwd: string, baseSha: string): Promise<string> {
  return gitRaw(["diff", "--binary", `${baseSha}..HEAD`], cwd);
}

export async function applyPatch(cwd: string, patchPath: string): Promise<void> {
  await git(["apply", "--binary", patchPath], cwd);
}

export async function diffStats(cwd: string, baseSha: string): Promise<DiffStats> {
  const shortstat = await git(["diff", "--shortstat", baseSha], cwd).catch(() => "");
  const files = await git(["diff", "--name-only", baseSha], cwd).catch(() => "");
  return {
    ...parseShortstat(shortstat),
    files: files ? files.split("\n").filter(Boolean) : []
  };
}

export function parseShortstat(shortstat: string): Omit<DiffStats, "files"> {
  const filesChanged = Number(shortstat.match(/(\d+) files? changed/)?.[1] ?? 0);
  const insertions = Number(shortstat.match(/(\d+) insertions?\(\+\)/)?.[1] ?? 0);
  const deletions = Number(shortstat.match(/(\d+) deletions?\(-\)/)?.[1] ?? 0);
  return { filesChanged, insertions, deletions };
}
