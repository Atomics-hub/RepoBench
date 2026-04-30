import fs from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import type { AgentConfig, CheckCommands, LoadedConfig, LoadedTask, RepoBenchConfig, RepoBenchTask } from "../types.js";

export const CONFIG_FILE = ".repobench.yml";

const defaultConfig: RepoBenchConfig = {
  version: 1,
  repo: ".",
  base: "HEAD",
  runsDir: ".repobench/runs",
  sandbox: "local",
  agents: {},
  checks: {},
  limits: {
    timeoutMinutes: 45
  }
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export async function findConfigPath(startDir: string): Promise<string | undefined> {
  let current = path.resolve(startDir);
  while (true) {
    const candidate = path.join(current, CONFIG_FILE);
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      const parent = path.dirname(current);
      if (parent === current) {
        return undefined;
      }
      current = parent;
    }
  }
}

export async function loadConfig(cwd: string, explicitPath?: string): Promise<LoadedConfig> {
  const configPath = explicitPath ? path.resolve(cwd, explicitPath) : await findConfigPath(cwd);
  if (!configPath) {
    throw new ConfigError(`Could not find ${CONFIG_FILE}. Run "repobench init" first.`);
  }

  const raw = YAML.parse(await fs.readFile(configPath, "utf8")) as Partial<RepoBenchConfig> | null;
  const config = normalizeConfig(raw ?? {});

  return {
    config,
    configPath,
    configDir: path.dirname(configPath)
  };
}

export async function loadTask(cwd: string, taskPath: string): Promise<LoadedTask> {
  const resolved = path.resolve(cwd, taskPath);
  const raw = YAML.parse(await fs.readFile(resolved, "utf8")) as Partial<RepoBenchTask> | null;
  const task = normalizeTask(raw ?? {}, resolved);
  return { task, taskPath: resolved };
}

export function mergeChecks(configChecks: CheckCommands, taskChecks?: CheckCommands): CheckCommands {
  return {
    ...configChecks,
    ...(taskChecks ?? {})
  };
}

function normalizeConfig(raw: Partial<RepoBenchConfig>): RepoBenchConfig {
  if (raw.version !== undefined && raw.version !== 1) {
    throw new ConfigError(`Unsupported config version "${String(raw.version)}". RepoBench currently supports version 1.`);
  }

  const agents = normalizeAgents(raw.agents ?? {});
  const sandbox = raw.sandbox ?? defaultConfig.sandbox;
  if (sandbox !== "local" && sandbox !== "docker") {
    throw new ConfigError(`Unsupported sandbox "${String(sandbox)}". Use "local" or "docker".`);
  }

  const timeoutMinutes = Number(raw.limits?.timeoutMinutes ?? defaultConfig.limits.timeoutMinutes);
  if (!Number.isFinite(timeoutMinutes) || timeoutMinutes <= 0) {
    throw new ConfigError("limits.timeoutMinutes must be a positive number.");
  }

  return {
    version: 1,
    repo: raw.repo ?? defaultConfig.repo,
    base: raw.base ?? defaultConfig.base,
    runsDir: raw.runsDir ?? defaultConfig.runsDir,
    sandbox,
    docker: raw.docker,
    agents,
    checks: raw.checks ?? {},
    limits: {
      timeoutMinutes,
      maxBudgetUsd: raw.limits?.maxBudgetUsd
    }
  };
}

function normalizeAgents(rawAgents: Record<string, AgentConfig> | undefined): Record<string, AgentConfig> {
  const agents: Record<string, AgentConfig> = {};
  for (const [name, agent] of Object.entries(rawAgents ?? {})) {
    if (!agent || typeof agent.command !== "string" || agent.command.trim() === "") {
      throw new ConfigError(`Agent "${name}" must define a non-empty command.`);
    }
    agents[name] = {
      ...agent,
      command: agent.command.trim()
    };
  }
  return agents;
}

function normalizeTask(raw: Partial<RepoBenchTask>, taskPath: string): RepoBenchTask {
  if (!raw.id || typeof raw.id !== "string") {
    throw new ConfigError(`Task ${taskPath} must define an id.`);
  }
  if (!raw.title || typeof raw.title !== "string") {
    throw new ConfigError(`Task ${taskPath} must define a title.`);
  }
  if (!raw.prompt || typeof raw.prompt !== "string") {
    throw new ConfigError(`Task ${taskPath} must define a prompt.`);
  }
  return {
    id: raw.id,
    title: raw.title,
    prompt: raw.prompt,
    base: raw.base,
    checks: raw.checks ?? {}
  };
}
