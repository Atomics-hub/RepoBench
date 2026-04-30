# RepoBench Report: Fix RepoBench usage metadata parsing regression

- Run: `usage-regression-20260430144806`
- Task: `usage-regression`
- Base: `HEAD` (`066f3522c9af`)
- Sandbox: `local`

| Rank | Agent | Score | Status | Checks | Duration | Files | + | - | Patch |
| ---: | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |
1 | claude | 100 | passed | 2/2 | 47.4s | 1 | 1 | 1 | patch.diff
2 | codex | 100 | passed | 2/2 | 84.2s | 1 | 1 | 1 | patch.diff

Scores are deterministic: patch application, command exit codes, check pass rate, and runtime metadata. No LLM judge is used by default.
