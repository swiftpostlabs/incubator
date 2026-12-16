# app/economic-bubble-analysis - Agent Guide

A dashboard that scores companies for signs of a market bubble. It adds to
`packages/main/AGENTS.md`; read that first.

- All figures are constants in `ClientWrapper.tsx`, with no source and no live data. Do not present
  them as current or as advice, and do not add figures without a source.
- Nothing is saved: edits to hypotheses and scenarios are lost on reload.
- The rules are in `calculateFlags` (F1 to F6, on the latest quarters) and `getRiskLevel` (up to 1
  flag low, up to 3 medium, more high). `FLAG_DEFINITIONS` is what the user reads about the same
  rules; change both together.
- `quarters` is ordered oldest to newest, and the rules rely on it.
