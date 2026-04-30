import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const demoSource = path.join(root, "examples", "toy-repo");
const demoRepo = await fs.mkdtemp(path.join(os.tmpdir(), "repobench-demo-"));
const docsDir = path.join(root, "docs");

await fs.cp(demoSource, demoRepo, { recursive: true });
await exec("git", ["init"], demoRepo);
await exec("git", ["add", "-A"], demoRepo);
await exec("git", ["-c", "user.name=RepoBench Demo", "-c", "user.email=demo@example.invalid", "commit", "-m", "seed failing toy repo"], demoRepo);
await exec("node", [path.join(root, "dist", "cli.js"), "init"], demoRepo);

await fs.writeFile(path.join(demoRepo, ".repobench.yml"), `version: 1
repo: .
base: HEAD
runsDir: .repobench/runs
sandbox: local

agents:
  mock-pass:
    command: node ${path.join(root, "tests", "fixtures", "mock-agents", "pass.mjs")}
  mock-noop:
    command: node ${path.join(root, "tests", "fixtures", "mock-agents", "noop.mjs")}
  mock-fail:
    command: node ${path.join(root, "tests", "fixtures", "mock-agents", "fail.mjs")}

checks:
  test: node test.mjs

limits:
  timeoutMinutes: 1
`);

const { stdout } = await exec("node", [
  path.join(root, "dist", "cli.js"),
  "run",
  "--task",
  ".repobench/tasks/sample.yml",
  "--agents",
  "mock-pass,mock-noop,mock-fail"
], demoRepo);

const runId = stdout.match(/RepoBench run complete: (.+)/)?.[1]?.trim();
if (!runId) {
  throw new Error(`Could not find run id in output:\n${stdout}`);
}

const runDir = path.join(demoRepo, ".repobench", "runs", runId);
await fs.mkdir(docsDir, { recursive: true });
await fs.copyFile(path.join(runDir, "report.md"), path.join(docsDir, "demo-report.md"));
await fs.copyFile(path.join(runDir, "report.html"), path.join(docsDir, "demo-report.html"));

console.log(`Demo report generated from ${runId}`);
console.log(`- ${path.join(docsDir, "demo-report.md")}`);
console.log(`- ${path.join(docsDir, "demo-report.html")}`);

async function exec(command, args, cwd) {
  return execFileAsync(command, args, { cwd, maxBuffer: 16 * 1024 * 1024 });
}
