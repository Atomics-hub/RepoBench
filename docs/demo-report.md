# RepoBench Report: Fix the sample failing test

- Run: `sample-bugfix-20260430052342`
- Task: `sample-bugfix`
- Base: `HEAD` (`03ad63a6d7ab`)
- Sandbox: `local`

| Rank | Agent | Score | Status | Checks | Duration | Files | + | - | Patch |
| ---: | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |
1 | mock-pass | 100 | passed | 1/1 | 290ms | 1 | 1 | 1 | patch.diff
2 | mock-noop | 55 | failed | 0/1 | 287ms | 0 | 0 | 0 | patch.diff
3 | mock-fail | 40 | failed | 0/1 | 292ms | 1 | 1 | 1 | patch.diff

Scores are deterministic: patch application, command exit codes, check pass rate, and runtime metadata. No LLM judge is used by default.
