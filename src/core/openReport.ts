import { spawn } from "node:child_process";
import path from "node:path";

export async function openReport(runDir: string): Promise<void> {
  const reportPath = path.join(runDir, "report.html");
  const { command, args } = opener(reportPath);

  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: "ignore"
    });
    child.on("error", reject);
    child.on("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

function opener(filePath: string): { command: string; args: string[] } {
  if (process.platform === "darwin") {
    return { command: "open", args: [filePath] };
  }
  if (process.platform === "win32") {
    return { command: "cmd", args: ["/c", "start", "", filePath] };
  }
  return { command: "xdg-open", args: [filePath] };
}
