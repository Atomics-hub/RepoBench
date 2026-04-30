import fs from "node:fs/promises";
import path from "node:path";
import { loadConfig } from "../core/config.js";
import { isGitRepo, repoRoot } from "../core/git.js";
import { cleanupRun } from "../core/runner.js";

export async function cleanCommand(cwd: string, options: { configPath?: string; runId?: string } = {}): Promise<string[]> {
  const loaded = await loadConfig(cwd, options.configPath);
  const repoCandidate = path.resolve(loaded.configDir, loaded.config.repo);
  const root = await repoRoot(repoCandidate);
  const runsDir = path.resolve(root, loaded.config.runsDir);
  const targets = options.runId
    ? [path.join(runsDir, options.runId)]
    : (await fs.readdir(runsDir).catch(() => [])).map(entry => path.join(runsDir, entry));

  const removed: string[] = [];
  const canUseGit = await isGitRepo(root);
  for (const target of targets) {
    if (canUseGit) {
      await cleanupRun(root, target);
    } else {
      await fs.rm(target, { recursive: true, force: true });
    }
    removed.push(target);
  }
  return removed;
}
