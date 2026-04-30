import path from "node:path";
import { loadConfig } from "../core/config.js";
import { findRunDir, generateReports } from "../reporting/report.js";

export async function reportCommand(cwd: string, runIdOrPath: string, configPath?: string): Promise<string> {
  let runsDir = ".repobench/runs";
  try {
    const loaded = await loadConfig(cwd, configPath);
    runsDir = loaded.config.runsDir;
    cwd = path.resolve(loaded.configDir, loaded.config.repo);
  } catch {
    // Allow rendering a direct run path even outside a configured repo.
  }

  const runDir = await findRunDir(cwd, runsDir, runIdOrPath);
  await generateReports(runDir);
  return runDir;
}
