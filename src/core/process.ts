import { spawn } from "node:child_process";
import path from "node:path";
import type { CommandResult, DockerConfig, SandboxMode } from "../types.js";

export interface RunCommandOptions {
  command: string;
  cwd: string;
  env?: Record<string, string | undefined>;
  timeoutMs: number;
  sandbox: SandboxMode;
  docker?: DockerConfig;
  dockerImage?: string;
}

export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

export function commandWithPrompt(command: string, prompt: string): string {
  const quotedPrompt = shellQuote(prompt);
  return command.includes("{prompt}") ? command.replaceAll("{prompt}", quotedPrompt) : `${command} ${quotedPrompt}`;
}

export async function runCommand(options: RunCommandOptions): Promise<CommandResult> {
  const started = Date.now();
  const dockerImage = options.dockerImage ?? options.docker?.image;
  const child = options.sandbox === "docker" && dockerImage
    ? spawnDocker(options, dockerImage)
    : spawnShell(options.command, options.cwd, options.env);

  let stdout = "";
  let stderr = "";
  let timedOut = false;

  child.stdout?.on("data", chunk => {
    stdout += chunk.toString();
  });
  child.stderr?.on("data", chunk => {
    stderr += chunk.toString();
  });

  const timeout = setTimeout(() => {
    timedOut = true;
    if (child.pid) {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        child.kill("SIGTERM");
      }
    }
  }, options.timeoutMs);

  const exitCode = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", code => resolve(code));
  }).finally(() => clearTimeout(timeout));

  return {
    command: options.command,
    cwd: options.cwd,
    exitCode,
    stdout,
    stderr,
    durationMs: Date.now() - started,
    timedOut
  };
}

function spawnShell(command: string, cwd: string, env?: Record<string, string | undefined>) {
  return spawn("/bin/sh", ["-lc", command], {
    cwd,
    env: {
      ...process.env,
      ...definedEnv(env)
    },
    detached: true,
    stdio: ["ignore", "pipe", "pipe"]
  });
}

function spawnDocker(options: RunCommandOptions, image: string) {
  const docker = options.docker ?? {};
  const args = [
    "run",
    "--rm",
    "--init",
    "--cpus",
    String(docker.cpus ?? "2"),
    "--memory",
    docker.memory ?? "4g",
    "--pids-limit",
    "512",
    "--security-opt",
    "no-new-privileges",
    "--cap-drop",
    "ALL",
    "--network",
    docker.network ?? "bridge",
    "-v",
    `${path.resolve(options.cwd)}:/workspace`,
    "-w",
    "/workspace"
  ];

  for (const [key, value] of Object.entries(definedEnv(options.env))) {
    args.push("-e", `${key}=${value}`);
  }

  args.push(image, "sh", "-lc", options.command);

  return spawn("docker", args, {
    cwd: options.cwd,
    env: process.env,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"]
  });
}

function definedEnv(env?: Record<string, string | undefined>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(env ?? {})) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}
