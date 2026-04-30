import type { AgentConfig } from "../types.js";
import { commandWithPrompt } from "../core/process.js";

export function buildAgentCommand(agent: AgentConfig, prompt: string): string {
  return commandWithPrompt(agent.command, prompt);
}

export function buildAgentPrompt(input: {
  taskId: string;
  title: string;
  prompt: string;
  checks: Record<string, string | undefined>;
}): string {
  const checkList = Object.entries(input.checks)
    .filter(([, command]) => Boolean(command))
    .map(([name, command]) => `- ${name}: ${command}`)
    .join("\n");

  return [
    `RepoBench task: ${input.taskId}`,
    `Title: ${input.title}`,
    "",
    input.prompt.trim(),
    "",
    "RepoBench instructions:",
    "- Make the smallest correct change you can.",
    "- Do not change public APIs unless the task explicitly asks for it.",
    "- Do not commit changes; RepoBench will collect the final diff.",
    checkList ? `- Verification commands RepoBench will run:\n${checkList}` : "- RepoBench did not define verification commands for this task."
  ].join("\n");
}

export function extractUsage(stdout: string, stderr: string): {
  costUsd?: number;
  inputTokens?: number;
  outputTokens?: number;
} {
  const text = `${stdout}\n${stderr}`;
  const cost = text.match(/cost(?:Usd|_usd| usd)?["':=\s]+(\d+(?:\.\d+)?)/i)?.[1];
  const input = text.match(/(?:inputTokens|input_tokens|prompt_tokens)["':=\s]+(\d+)/i)?.[1];
  const output = text.match(/(?:outputTokens|output_tokens|completion_tokens)["':=\s]+(\d+)/i)?.[1];
  return {
    costUsd: cost ? Number(cost) : undefined,
    inputTokens: input ? Number(input) : undefined,
    outputTokens: output ? Number(output) : undefined
  };
}
