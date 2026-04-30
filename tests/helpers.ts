import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function makeTempRepo(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "repobench-"));
  await fs.mkdir(path.join(dir, "src"), { recursive: true });
  await fs.writeFile(path.join(dir, "package.json"), JSON.stringify({
    name: "fixture",
    version: "0.0.0",
    type: "module",
    scripts: {
      test: "node test.mjs"
    }
  }, null, 2));
  await fs.writeFile(path.join(dir, "src", "math.mjs"), "export function add(a, b) {\n  return a - b;\n}\n");
  await fs.writeFile(path.join(dir, "test.mjs"), "import assert from 'node:assert/strict';\nimport { add } from './src/math.mjs';\nassert.equal(add(2, 3), 5);\n");
  await git(dir, ["init"]);
  await git(dir, ["add", "-A"]);
  await git(dir, ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-m", "initial"]);
  return dir;
}

export async function writeRepoBenchFiles(repo: string, config: string, task = defaultTask): Promise<void> {
  await fs.mkdir(path.join(repo, ".repobench", "tasks"), { recursive: true });
  await fs.writeFile(path.join(repo, ".repobench.yml"), config);
  await fs.writeFile(path.join(repo, ".repobench", "tasks", "sample.yml"), task);
}

export function fixtureAgent(name: string): string {
  return path.resolve("tests", "fixtures", "mock-agents", name);
}

export async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd });
  return stdout.trim();
}

const defaultTask = `id: sample-bugfix
title: Fix the sample failing test
prompt: |
  Fix the broken add function.
checks:
  test: node test.mjs
`;
