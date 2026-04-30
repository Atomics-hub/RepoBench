import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runBenchmark } from "../src/core/runner.js";
import { fixtureAgent, makeTempRepo, writeRepoBenchFiles } from "./helpers.js";

describe("runner", () => {
  it("runs mock agents in worktrees and ranks the passing patch first", async () => {
    const repo = await makeTempRepo();
    await writeRepoBenchFiles(repo, `version: 1
agents:
  mock-pass:
    command: node ${fixtureAgent("pass.mjs")}
  mock-noop:
    command: node ${fixtureAgent("noop.mjs")}
checks:
  test: node test.mjs
limits:
  timeoutMinutes: 1
`);

    const manifest = await runBenchmark({
      cwd: repo,
      taskPath: ".repobench/tasks/sample.yml",
      agents: ["mock-pass", "mock-noop"]
    });

    const report = JSON.parse(await fs.readFile(path.join(manifest.runDir, "report.json"), "utf8"));
    expect(report.scores[0].agent).toBe("mock-pass");
    expect(report.scores[0].status).toBe("passed");
    expect(report.scores[0].costUsd).toBe(0.01);
    expect(report.scores[1].agent).toBe("mock-noop");
    expect(report.scores[1].status).toBe("failed");
    await expect(fs.stat(path.join(manifest.runDir, "agents", "mock-pass", "patch.diff"))).resolves.toBeTruthy();
  });

  it("records agent timeouts as failed runs", async () => {
    const repo = await makeTempRepo();
    await writeRepoBenchFiles(repo, `version: 1
agents:
  slow:
    command: node ${fixtureAgent("timeout.mjs")}
checks:
  test: node test.mjs
limits:
  timeoutMinutes: 0.002
`);

    const manifest = await runBenchmark({
      cwd: repo,
      taskPath: ".repobench/tasks/sample.yml",
      agents: ["slow"]
    });

    const score = JSON.parse(await fs.readFile(path.join(manifest.runDir, "agents", "slow", "score.json"), "utf8"));
    expect(score.timedOut).toBe(true);
    expect(score.status).toBe("timeout");
  });
});
