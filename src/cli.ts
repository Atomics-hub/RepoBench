#!/usr/bin/env node
import { cleanCommand } from "./commands/clean.js";
import { initCommand } from "./commands/init.js";
import { reportCommand } from "./commands/report.js";
import { openReport } from "./core/openReport.js";
import { runBenchmark } from "./core/runner.js";

interface ParsedArgs {
  positional: string[];
  options: Record<string, string | boolean>;
}

async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  const parsed = parseArgs(rest);

  if (!command || command === "help" || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  if (command === "init") {
    const written = await initCommand(process.cwd(), { force: Boolean(parsed.options.force) });
    if (written.length) {
      console.log(`RepoBench initialized:\n${written.map(file => `  - ${file}`).join("\n")}`);
    } else {
      console.log("RepoBench is already initialized. Use --force to overwrite sample files.");
    }
    return;
  }

  if (command === "run") {
    const task = stringOption(parsed, "task");
    if (!task) {
      throw new Error("Missing --task <file>.");
    }
    const agents = stringOption(parsed, "agents")?.split(",").map(agent => agent.trim()).filter(Boolean);
    const manifest = await runBenchmark({
      cwd: process.cwd(),
      configPath: stringOption(parsed, "config"),
      taskPath: task,
      agents
    });
    console.log(`RepoBench run complete: ${manifest.runId}`);
    console.log(`Reports: ${manifest.runDir}`);
    if (parsed.options["open-report"]) {
      await openReport(manifest.runDir);
      console.log("Opened report.html");
    }
    return;
  }

  if (command === "report") {
    const runId = parsed.positional[0];
    if (!runId) {
      throw new Error("Missing run id or run directory.");
    }
    const runDir = await reportCommand(process.cwd(), runId, stringOption(parsed, "config"));
    console.log(`Reports generated in ${runDir}`);
    if (parsed.options.open) {
      await openReport(runDir);
      console.log("Opened report.html");
    }
    return;
  }

  if (command === "clean") {
    const removed = await cleanCommand(process.cwd(), {
      configPath: stringOption(parsed, "config"),
      runId: parsed.positional[0]
    });
    console.log(removed.length ? `Removed:\n${removed.map(file => `  - ${file}`).join("\n")}` : "No runs to remove.");
    return;
  }

  throw new Error(`Unknown command "${command}".`);
}

function parseArgs(args: string[]): ParsedArgs {
  const positional: string[] = [];
  const options: Record<string, string | boolean> = {};

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }

    const [key, inlineValue] = arg.slice(2).split("=", 2);
    if (inlineValue !== undefined) {
      options[key] = inlineValue;
      continue;
    }

    const next = args[index + 1];
    if (next && !next.startsWith("--")) {
      options[key] = next;
      index += 1;
    } else {
      options[key] = true;
    }
  }

  return { positional, options };
}

function stringOption(parsed: ParsedArgs, key: string): string | undefined {
  const value = parsed.options[key];
  return typeof value === "string" ? value : undefined;
}

function printHelp(): void {
  console.log(`RepoBench

Benchmark AI coding agents on your own repo. Locally. Reproducibly. In CI.

Usage:
  repobench init [--force]
  repobench run --task <file> [--agents codex,claude] [--config .repobench.yml] [--open-report]
  repobench report <run-id-or-path> [--config .repobench.yml] [--open]
  repobench clean [run-id] [--config .repobench.yml]
`);
}

main(process.argv.slice(2)).catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
