export type SandboxMode = "local" | "docker";

export type CheckName = "install" | "lint" | "test" | "build" | "playwright" | string;

export type CheckCommands = Record<CheckName, string | undefined>;

export interface DockerConfig {
  image?: string;
  network?: "bridge" | "none";
  cpus?: number | string;
  memory?: string;
}

export interface AgentConfig {
  command: string;
  env?: Record<string, string>;
  dockerImage?: string;
}

export interface RepoBenchConfig {
  version: 1;
  repo: string;
  base: string;
  runsDir: string;
  sandbox: SandboxMode;
  docker?: DockerConfig;
  agents: Record<string, AgentConfig>;
  checks: CheckCommands;
  limits: {
    timeoutMinutes: number;
    maxBudgetUsd?: number;
  };
}

export interface RepoBenchTask {
  id: string;
  title: string;
  prompt: string;
  base?: string;
  checks?: CheckCommands;
}

export interface LoadedConfig {
  config: RepoBenchConfig;
  configPath: string;
  configDir: string;
}

export interface LoadedTask {
  task: RepoBenchTask;
  taskPath: string;
}

export interface CommandResult {
  command: string;
  cwd: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
}

export interface CheckResult extends CommandResult {
  name: string;
  passed: boolean;
}

export interface DiffStats {
  filesChanged: number;
  insertions: number;
  deletions: number;
  files: string[];
}

export interface AgentScore {
  agent: string;
  score: number;
  status: "passed" | "failed" | "timeout" | "patch_failed";
  patchApplied: boolean;
  agentExitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  checks: CheckResult[];
  diff: DiffStats;
  patchPath: string;
  stdoutPath: string;
  stderrPath: string;
  costUsd?: number;
  inputTokens?: number;
  outputTokens?: number;
  error?: string;
}

export interface RunManifest {
  runId: string;
  runDir: string;
  task: {
    id: string;
    title: string;
    path: string;
  };
  repoRoot: string;
  baseRef: string;
  baseSha: string;
  agents: string[];
  sandbox: SandboxMode;
  startedAt: string;
  finishedAt?: string;
}

export interface RepoBenchEvent {
  time: string;
  type: string;
  runId: string;
  agent?: string;
  data?: Record<string, unknown>;
}
