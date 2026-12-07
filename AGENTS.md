# Prefire - guidelines for Junie and other coding agents

Prefire is a VALORANT scouting tool for Cloud9's VALORANT and Game Changers coaching staff, built for the
Cloud9 x JetBrains "Sky's The Limit" 2026 hackathon (Category 1: Tactical Scouting, Utility Placement & Operator Profiler).
It turns GRID match data into map heat maps and plain-language findings with their sample sizes.

## Layout
- `pipeline/` Python 3.14, stdlib only. `extract.py` streams the GRID feeds and the ability supplement into
  `.cache/` (git-ignored). `aggregate.py` writes aggregate JSON to `web/public/data/` (`meta.json`, `teams/<id>.json`).
- `web/` Vite + React 19 + TypeScript (strict). Pure logic lives in `web/src/lib/` with Vitest tests next to it
  (`*.test.ts`). UI components live in `web/src/ui/`.
- `docs/DATA.md` describes every table in the aggregate JSON. Read it before touching `web/src/lib/`.

## Rules
- Never commit GRID data or anything holding per-event or per-round records (`*.zst`, `*.jsonl`, `.cache/`,
  copies of `meta/`). Only aggregate counts go in `web/public/data/`.
- Keep `web/src/lib/` free of React and DOM imports so it stays unit-testable with small synthetic fixtures.
- No `any`. Prefer small pure functions with explicit types.
- Run `npm test` and `npm run build` in `web/` before finishing a task.
- UI copy is English, short and coach-friendly. Never use em dashes in copy; use "-" or rewrite.
- Every statistic shown to a coach carries its sample size, for example "61 of 68 defense rounds".
