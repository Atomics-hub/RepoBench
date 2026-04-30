import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initCommand } from "../src/commands/init.js";
import { loadConfig, loadTask, mergeChecks } from "../src/core/config.js";
import { makeTempRepo, writeRepoBenchFiles } from "./helpers.js";

describe("config and task loading", () => {
  it("loads defaults and task overrides", async () => {
    const repo = await makeTempRepo();
    await writeRepoBenchFiles(repo, `version: 1
agents:
  mock:
    command: node mock.mjs
checks:
  test: npm test
limits:
  timeoutMinutes: 2
`);

    const loaded = await loadConfig(repo);
    const task = await loadTask(repo, ".repobench/tasks/sample.yml");
    const checks = mergeChecks(loaded.config.checks, task.task.checks);

    expect(loaded.config.repo).toBe(".");
    expect(loaded.config.runsDir).toBe(".repobench/runs");
    expect(loaded.config.agents.mock.command).toBe("node mock.mjs");
    expect(checks.test).toBe("node test.mjs");
  });

  it("initializes sample files without overwriting by default", async () => {
    const repo = await makeTempRepo();
    const written = await initCommand(repo);
    expect(written.map(file => path.relative(repo, file))).toEqual([
      ".repobench.yml",
      ".repobench/.gitignore",
      ".repobench/tasks/sample.yml"
    ]);

    await fs.writeFile(path.join(repo, ".repobench.yml"), "custom: true\n");
    await initCommand(repo);
    await expect(fs.readFile(path.join(repo, ".repobench.yml"), "utf8")).resolves.toBe("custom: true\n");
  });
});
