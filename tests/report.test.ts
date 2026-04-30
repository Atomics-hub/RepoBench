import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { generateReports } from "../src/reporting/report.js";

describe("report generation", () => {
  it("writes json, markdown, and html reports", async () => {
    const runDir = await fs.mkdtemp(path.join(process.cwd(), ".tmp-report-"));
    await fs.mkdir(path.join(runDir, "agents", "mock"), { recursive: true });
    await fs.writeFile(path.join(runDir, "manifest.json"), JSON.stringify({
      runId: "run-1",
      runDir,
      task: { id: "task", title: "Task", path: "task.yml" },
      repoRoot: process.cwd(),
      baseRef: "HEAD",
      baseSha: "abc123456789",
      agents: ["mock"],
      sandbox: "local",
      startedAt: new Date().toISOString()
    }));
    await fs.writeFile(path.join(runDir, "agents", "mock", "score.json"), JSON.stringify({
      agent: "mock",
      score: 100,
      status: "passed",
      patchApplied: true,
      agentExitCode: 0,
      timedOut: false,
      durationMs: 10,
      checks: [],
      diff: { filesChanged: 1, insertions: 1, deletions: 1, files: ["src/a.ts"] },
      patchPath: path.join(runDir, "agents", "mock", "patch.diff"),
      stdoutPath: "",
      stderrPath: ""
    }));

    const report = await generateReports(runDir);
    expect(report.scores[0].agent).toBe("mock");
    await expect(fs.stat(path.join(runDir, "report.json"))).resolves.toBeTruthy();
    await expect(fs.stat(path.join(runDir, "report.md"))).resolves.toBeTruthy();
    await expect(fs.stat(path.join(runDir, "report.html"))).resolves.toBeTruthy();
    await fs.rm(runDir, { recursive: true, force: true });
  });
});
