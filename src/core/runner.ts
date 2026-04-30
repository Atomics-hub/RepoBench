import fs from "node:fs/promises";
import path from "node:path";
import { buildAgentCommand, buildAgentPrompt, extractUsage } from "../adapters/adapter.js";
import type { AgentScore, CheckResult, RepoBenchConfig, RunManifest } from "../types.js";
import { loadConfig, loadTask, mergeChecks } from "./config.js";
import { appendEvent, event } from "./events.js";
import { addWorktree, applyPatch, commitAll, diffFromBase, diffStats, hasChanges, isGitRepo, removeWorktree, repoRoot, revParse } from "./git.js";
import { runCommand } from "./process.js";
import { generateReports } from "../reporting/report.js";

export interface RunBenchmarkOptions {
  cwd: string;
  configPath?: string;
  taskPath: string;
  agents?: string[];
}

const checkOrder = ["install", "lint", "test", "build", "playwright"];

export async function runBenchmark(options: RunBenchmarkOptions): Promise<RunManifest> {
  const loaded = await loadConfig(options.cwd, options.configPath);
  const config = loaded.config;
  const task = await loadTask(options.cwd, options.taskPath);
  const repoCandidate = path.resolve(loaded.configDir, config.repo);

  if (!(await isGitRepo(repoCandidate))) {
    throw new Error(`RepoBench requires a git repository. "${repoCandidate}" is not inside a git worktree.`);
  }

  const root = await repoRoot(repoCandidate);
  const baseRef = task.task.base ?? config.base;
  const baseSha = await revParse(root, baseRef);
  const selectedAgents = options.agents?.length ? options.agents : Object.keys(config.agents);
  validateAgents(config, selectedAgents);

  const runId = createRunId(task.task.id);
  const runDir = path.resolve(root, config.runsDir, runId);
  const eventsPath = path.join(runDir, "events.jsonl");
  await fs.mkdir(path.join(runDir, "agents"), { recursive: true });

  const manifest: RunManifest = {
    runId,
    runDir,
    task: {
      id: task.task.id,
      title: task.task.title,
      path: task.taskPath
    },
    repoRoot: root,
    baseRef,
    baseSha,
    agents: selectedAgents,
    sandbox: config.sandbox,
    startedAt: new Date().toISOString()
  };

  await writeJson(path.join(runDir, "manifest.json"), manifest);
  await appendEvent(eventsPath, event(runId, "run_start", { task: task.task.id, agents: selectedAgents }));

  const checks = mergeChecks(config.checks, task.task.checks);
  await Promise.all(selectedAgents.map(agent => runAgent({
    agent,
    config,
    runId,
    runDir,
    eventsPath,
    root,
    baseSha,
    prompt: buildAgentPrompt({
      taskId: task.task.id,
      title: task.task.title,
      prompt: task.task.prompt,
      checks
    }),
    checks
  })));

  manifest.finishedAt = new Date().toISOString();
  await writeJson(path.join(runDir, "manifest.json"), manifest);
  await generateReports(runDir);
  await appendEvent(eventsPath, event(runId, "run_finish", { runDir }));
  return manifest;
}

async function runAgent(input: {
  agent: string;
  config: RepoBenchConfig;
  runId: string;
  runDir: string;
  eventsPath: string;
  root: string;
  baseSha: string;
  prompt: string;
  checks: Record<string, string | undefined>;
}): Promise<void> {
  const agentConfig = input.config.agents[input.agent];
  const agentDir = path.join(input.runDir, "agents", input.agent);
  const worktreeDir = path.join(input.runDir, "worktrees", input.agent);
  const verifierDir = path.join(input.runDir, "verifiers", input.agent);
  const patchPath = path.join(agentDir, "patch.diff");
  const stdoutPath = path.join(agentDir, "stdout.log");
  const stderrPath = path.join(agentDir, "stderr.log");
  const timeoutMs = input.config.limits.timeoutMinutes * 60_000;

  await fs.mkdir(agentDir, { recursive: true });
  await appendEvent(input.eventsPath, event(input.runId, "agent_start", { worktreeDir }, input.agent));

  let score: AgentScore | undefined;
  try {
    await addWorktree(input.root, worktreeDir, input.baseSha);
    const command = buildAgentCommand(agentConfig, input.prompt);
    const result = await runCommand({
      command,
      cwd: worktreeDir,
      env: {
        ...agentConfig.env,
        REPOBENCH: "1",
        REPOBENCH_RUN_ID: input.runId,
        REPOBENCH_AGENT: input.agent
      },
      timeoutMs,
      sandbox: input.config.sandbox,
      docker: input.config.docker,
      dockerImage: agentConfig.dockerImage
    });

    await fs.writeFile(stdoutPath, result.stdout, "utf8");
    await fs.writeFile(stderrPath, result.stderr, "utf8");
    await appendEvent(input.eventsPath, event(input.runId, "agent_finish", {
      exitCode: result.exitCode,
      timedOut: result.timedOut,
      durationMs: result.durationMs
    }, input.agent));

    if (await hasChanges(worktreeDir)) {
      await commitAll(worktreeDir, `RepoBench output for ${input.agent}`);
    }

    const patch = await diffFromBase(worktreeDir, input.baseSha);
    await fs.writeFile(patchPath, patch, "utf8");
    score = await verifyAgent({
      agent: input.agent,
      config: input.config,
      runId: input.runId,
      eventsPath: input.eventsPath,
      root: input.root,
      baseSha: input.baseSha,
      verifierDir,
      agentDir,
      patchPath,
      stdoutPath,
      stderrPath,
      agentResult: result,
      checks: input.checks
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    score = {
      agent: input.agent,
      score: 0,
      status: "failed",
      patchApplied: false,
      agentExitCode: null,
      timedOut: false,
      durationMs: 0,
      checks: [],
      diff: { filesChanged: 0, insertions: 0, deletions: 0, files: [] },
      patchPath,
      stdoutPath,
      stderrPath,
      error: message
    };
    await appendEvent(input.eventsPath, event(input.runId, "agent_error", { error: message }, input.agent));
  }

  await writeJson(path.join(agentDir, "score.json"), score);
}

async function verifyAgent(input: {
  agent: string;
  config: RepoBenchConfig;
  runId: string;
  eventsPath: string;
  root: string;
  baseSha: string;
  verifierDir: string;
  agentDir: string;
  patchPath: string;
  stdoutPath: string;
  stderrPath: string;
  agentResult: { exitCode: number | null; durationMs: number; timedOut: boolean; stdout: string; stderr: string };
  checks: Record<string, string | undefined>;
}): Promise<AgentScore> {
  const timeoutMs = input.config.limits.timeoutMinutes * 60_000;
  await appendEvent(input.eventsPath, event(input.runId, "verify_start", { verifierDir: input.verifierDir }, input.agent));
  await addWorktree(input.root, input.verifierDir, input.baseSha);

  let patchApplied = true;
  const patchText = await fs.readFile(input.patchPath, "utf8");
  if (patchText.trim()) {
    try {
      await applyPatch(input.verifierDir, input.patchPath);
    } catch {
      patchApplied = false;
    }
  }

  const checks: CheckResult[] = [];
  if (patchApplied) {
    for (const [name, command] of orderedChecks(input.checks)) {
      if (!command) {
        continue;
      }
      await appendEvent(input.eventsPath, event(input.runId, "check_start", { name, command }, input.agent));
      const result = await runCommand({
        command,
        cwd: input.verifierDir,
        timeoutMs,
        sandbox: input.config.sandbox,
        docker: input.config.docker
      });
      const checkResult: CheckResult = {
        ...result,
        name,
        passed: result.exitCode === 0 && !result.timedOut
      };
      checks.push(checkResult);
      await fs.mkdir(path.join(input.agentDir, "checks"), { recursive: true });
      await fs.writeFile(path.join(input.agentDir, "checks", `${name}.stdout.log`), result.stdout, "utf8");
      await fs.writeFile(path.join(input.agentDir, "checks", `${name}.stderr.log`), result.stderr, "utf8");
      await appendEvent(input.eventsPath, event(input.runId, "check_finish", {
        name,
        passed: checkResult.passed,
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        durationMs: result.durationMs
      }, input.agent));
    }
  }

  const diff = patchApplied ? await diffStats(input.verifierDir, input.baseSha) : { filesChanged: 0, insertions: 0, deletions: 0, files: [] };
  const usage = extractUsage(input.agentResult.stdout, input.agentResult.stderr);
  const score = calculateScore({
    patchApplied,
    checks,
    agentExitCode: input.agentResult.exitCode,
    timedOut: input.agentResult.timedOut
  });
  const status = input.agentResult.timedOut
    ? "timeout"
    : !patchApplied
      ? "patch_failed"
      : checks.some(check => !check.passed)
        ? "failed"
        : "passed";

  await appendEvent(input.eventsPath, event(input.runId, "score", { score, status, diff }, input.agent));

  return {
    agent: input.agent,
    score,
    status,
    patchApplied,
    agentExitCode: input.agentResult.exitCode,
    timedOut: input.agentResult.timedOut,
    durationMs: input.agentResult.durationMs,
    checks,
    diff,
    patchPath: input.patchPath,
    stdoutPath: input.stdoutPath,
    stderrPath: input.stderrPath,
    ...usage
  };
}

function orderedChecks(checks: Record<string, string | undefined>): Array<[string, string | undefined]> {
  const known = checkOrder
    .filter(name => Object.prototype.hasOwnProperty.call(checks, name))
    .map(name => [name, checks[name]] as [string, string | undefined]);
  const extra = Object.entries(checks).filter(([name]) => !checkOrder.includes(name));
  return [...known, ...extra];
}

function calculateScore(input: {
  patchApplied: boolean;
  checks: CheckResult[];
  agentExitCode: number | null;
  timedOut: boolean;
}): number {
  if (!input.patchApplied) {
    return 0;
  }
  const agentPoints = input.agentExitCode === 0 && !input.timedOut ? 15 : 0;
  const checkPoints = input.checks.length
    ? (input.checks.filter(check => check.passed).length / input.checks.length) * 45
    : 30;
  return Math.round((40 + checkPoints + agentPoints) * 100) / 100;
}

function validateAgents(config: RepoBenchConfig, agents: string[]): void {
  if (!agents.length) {
    throw new Error("No agents selected. Add agents to .repobench.yml or pass --agents.");
  }
  for (const agent of agents) {
    if (!config.agents[agent]) {
      throw new Error(`Unknown agent "${agent}". Configured agents: ${Object.keys(config.agents).join(", ") || "(none)"}`);
    }
  }
}

function createRunId(taskId: string): string {
  const stamp = new Date().toISOString().replaceAll(/[-:.TZ]/g, "").slice(0, 14);
  const slug = taskId.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-").replaceAll(/(^-|-$)/g, "") || "task";
  return `${slug}-${stamp}`;
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function cleanupRun(repo: string, runDir: string): Promise<void> {
  for (const group of ["worktrees", "verifiers"]) {
    const dir = path.join(runDir, group);
    const entries = await fs.readdir(dir).catch(() => []);
    await Promise.all(entries.map(entry => removeWorktree(repo, path.join(dir, entry))));
  }
  await fs.rm(runDir, { recursive: true, force: true });
}
