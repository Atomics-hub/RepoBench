import fs from "node:fs/promises";
import path from "node:path";
import { CONFIG_FILE } from "../core/config.js";

const sampleConfig = `version: 1
repo: .
base: HEAD
runsDir: .repobench/runs
sandbox: local

agents:
  codex:
    command: codex exec --full-auto --sandbox workspace-write
  claude:
    command: claude -p --verbose --output-format stream-json --permission-mode bypassPermissions
  cursor:
    command: cursor-agent -p --output-format stream-json
  copilot:
    command: copilot -p

checks:
  install: npm ci
  lint: npm run lint --if-present
  test: npm test
  build: npm run build --if-present

limits:
  timeoutMinutes: 45
  maxBudgetUsd: 5
`;

const sampleTask = `id: sample-bugfix
title: Fix the sample failing test
prompt: |
  Fix the failing test without changing the public API.
base: HEAD
checks:
  test: npm test
`;

const repoBenchGitignore = `runs/
`;

export async function initCommand(cwd: string, options: { force?: boolean } = {}): Promise<string[]> {
  const written: string[] = [];
  const configPath = path.join(cwd, CONFIG_FILE);
  const gitignorePath = path.join(cwd, ".repobench", ".gitignore");
  const taskPath = path.join(cwd, ".repobench", "tasks", "sample.yml");

  await writeIfMissing(configPath, sampleConfig, options.force, written);
  await writeIfMissing(gitignorePath, repoBenchGitignore, options.force, written);
  await writeIfMissing(taskPath, sampleTask, options.force, written);

  return written;
}

async function writeIfMissing(file: string, contents: string, force: boolean | undefined, written: string[]): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const exists = await fs.access(file).then(() => true).catch(() => false);
  if (exists && !force) {
    return;
  }
  await fs.writeFile(file, contents, "utf8");
  written.push(file);
}
