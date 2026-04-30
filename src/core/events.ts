import fs from "node:fs/promises";
import type { RepoBenchEvent } from "../types.js";

export async function appendEvent(eventsPath: string, event: RepoBenchEvent): Promise<void> {
  await fs.appendFile(eventsPath, `${JSON.stringify(event)}\n`, "utf8");
}

export function event(runId: string, type: string, data?: Record<string, unknown>, agent?: string): RepoBenchEvent {
  return {
    time: new Date().toISOString(),
    type,
    runId,
    agent,
    data
  };
}
