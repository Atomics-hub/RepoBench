# RepoBench Launch Copy

## One-Liner

RepoBench is SWE-bench for your own repo: compare Codex, Claude Code, Cursor, Copilot, and custom agents on the same task, locally, with CI-grade reports.

## Hacker News / Show HN

Title:

```text
Show HN: RepoBench – benchmark coding agents on your own repo
```

Body:

```text
I built RepoBench, a local-first CLI for comparing AI coding agents on your own repository.

Public leaderboards are useful, but they do not tell you whether Codex, Claude Code, Cursor, Copilot, or an internal agent can safely fix your code, pass your tests, and stay inside your review budget.

RepoBench gives each agent the same task, same base commit, same verification commands, and a clean scorecard:

  npx repobench init
  npx repobench run --task .repobench/tasks/sample.yml --agents codex,claude --open-report

It runs agents in isolated git worktrees, exports patches, applies them to clean verifier worktrees, runs deterministic checks, and emits Markdown/HTML/JSON reports. No LLM judge is used by default.

I dogfooded it on RepoBench itself by seeding a small regression and letting Claude Code and Codex compete to fix it. Both passed; RepoBench ranked them by deterministic score and duration.

GitHub: https://github.com/Atomics-hub/RepoBench
npm: https://www.npmjs.com/package/repobench
```

## X / Twitter

```text
I built RepoBench: SWE-bench for your own repo.

Compare Codex, Claude Code, Cursor, Copilot, and custom agents on the same task, locally:

npx repobench init
npx repobench run --task .repobench/tasks/sample.yml --agents codex,claude --open-report

Same repo. Same tests. Real scorecard.

https://github.com/Atomics-hub/RepoBench
```

## Reddit

```text
I built a local-first CLI for benchmarking coding agents on your own repository.

The idea is simple: public benchmarks are useful, but they do not answer “which agent should I trust in my repo?”

RepoBench runs each agent in an isolated git worktree, exports its patch, applies the patch to a clean verifier worktree, runs your checks, and generates a Markdown/HTML/JSON report.

It supports command-style adapters for Codex, Claude Code, Cursor, Copilot, and custom agents. No SaaS and no LLM judge by default.

GitHub: https://github.com/Atomics-hub/RepoBench
npm: https://www.npmjs.com/package/repobench
```

