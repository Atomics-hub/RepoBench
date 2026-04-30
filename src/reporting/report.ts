import fs from "node:fs/promises";
import path from "node:path";
import type { AgentScore, RunManifest } from "../types.js";

export interface RepoBenchReport {
  manifest: RunManifest;
  scores: AgentScore[];
  generatedAt: string;
}

export async function generateReports(runDir: string): Promise<RepoBenchReport> {
  const manifest = JSON.parse(await fs.readFile(path.join(runDir, "manifest.json"), "utf8")) as RunManifest;
  const scores = await loadScores(runDir);
  const report: RepoBenchReport = {
    manifest,
    scores: sortScores(scores),
    generatedAt: new Date().toISOString()
  };

  await fs.writeFile(path.join(runDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  await fs.writeFile(path.join(runDir, "report.md"), renderMarkdown(report), "utf8");
  await fs.writeFile(path.join(runDir, "report.html"), renderHtml(report), "utf8");
  return report;
}

export async function findRunDir(cwd: string, runsDir: string, runIdOrPath: string): Promise<string> {
  const asPath = path.resolve(cwd, runIdOrPath);
  try {
    const stat = await fs.stat(asPath);
    if (stat.isDirectory()) {
      return asPath;
    }
  } catch {
    // Fall through to runsDir lookup.
  }
  return path.resolve(cwd, runsDir, runIdOrPath);
}

async function loadScores(runDir: string): Promise<AgentScore[]> {
  const agentsDir = path.join(runDir, "agents");
  const agents = await fs.readdir(agentsDir).catch(() => []);
  const scores: AgentScore[] = [];
  for (const agent of agents) {
    const scorePath = path.join(agentsDir, agent, "score.json");
    try {
      scores.push(JSON.parse(await fs.readFile(scorePath, "utf8")) as AgentScore);
    } catch {
      // Ignore incomplete agent runs.
    }
  }
  return scores;
}

function sortScores(scores: AgentScore[]): AgentScore[] {
  return [...scores].sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.durationMs - b.durationMs;
  });
}

function renderMarkdown(report: RepoBenchReport): string {
  const rows = report.scores.map((score, index) => {
    const checks = score.checks.length
      ? `${score.checks.filter(check => check.passed).length}/${score.checks.length}`
      : "n/a";
    return [
      String(index + 1),
      score.agent,
      String(score.score),
      score.status,
      checks,
      formatDuration(score.durationMs),
      String(score.diff.filesChanged),
      String(score.diff.insertions),
      String(score.diff.deletions),
      path.relative(path.dirname(score.patchPath), score.patchPath) || "patch.diff"
    ].join(" | ");
  });

  return [
    `# RepoBench Report: ${report.manifest.task.title}`,
    "",
    `- Run: \`${report.manifest.runId}\``,
    `- Task: \`${report.manifest.task.id}\``,
    `- Base: \`${report.manifest.baseRef}\` (\`${report.manifest.baseSha.slice(0, 12)}\`)`,
    `- Sandbox: \`${report.manifest.sandbox}\``,
    "",
    "| Rank | Agent | Score | Status | Checks | Duration | Files | + | - | Patch |",
    "| ---: | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ...rows,
    "",
    "Scores are deterministic: patch application, command exit codes, check pass rate, and runtime metadata. No LLM judge is used by default.",
    ""
  ].join("\n");
}

function renderHtml(report: RepoBenchReport): string {
  const rows = report.scores.map((score, index) => {
    const checks = score.checks.length
      ? `${score.checks.filter(check => check.passed).length}/${score.checks.length}`
      : "n/a";
    return `<tr>
      <td>${index + 1}</td>
      <td>${escapeHtml(score.agent)}</td>
      <td>${score.score}</td>
      <td><span class="status ${escapeHtml(score.status)}">${escapeHtml(score.status)}</span></td>
      <td>${checks}</td>
      <td>${formatDuration(score.durationMs)}</td>
      <td>${score.diff.filesChanged}</td>
      <td>${score.diff.insertions}</td>
      <td>${score.diff.deletions}</td>
    </tr>`;
  }).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>RepoBench Report - ${escapeHtml(report.manifest.task.title)}</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 40px; color: #17202a; }
    h1 { font-size: 28px; margin-bottom: 8px; }
    p { color: #51606f; }
    table { border-collapse: collapse; width: 100%; margin-top: 24px; }
    th, td { border-bottom: 1px solid #e6e8eb; padding: 10px 12px; text-align: left; }
    th { background: #f7f8fa; font-size: 13px; text-transform: uppercase; color: #5f6b7a; }
    td:first-child, td:nth-child(3), td:nth-child(n+5) { text-align: right; }
    .status { padding: 3px 8px; border-radius: 999px; font-size: 12px; background: #eef2f7; }
    .status.passed { background: #e6f6ec; color: #17663a; }
    .status.failed, .status.patch_failed { background: #fdebea; color: #a42118; }
    .status.timeout { background: #fff3d6; color: #7a4d00; }
    code { background: #f2f4f7; padding: 2px 5px; border-radius: 4px; }
  </style>
</head>
<body>
  <h1>RepoBench Report</h1>
  <p>${escapeHtml(report.manifest.task.title)} · <code>${escapeHtml(report.manifest.runId)}</code> · base <code>${escapeHtml(report.manifest.baseSha.slice(0, 12))}</code></p>
  <table>
    <thead>
      <tr><th>Rank</th><th>Agent</th><th>Score</th><th>Status</th><th>Checks</th><th>Duration</th><th>Files</th><th>+</th><th>-</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>
`;
}

function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  return `${(ms / 1000).toFixed(1)}s`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
