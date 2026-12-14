# packages/genetic-solver - Agent Guide

`@swiftpost/genetic-solver`: constraint solving in plain TypeScript, with a genetic search (`solve`)
and an exact bipartite matcher, plus meeting-scheduling scenarios built on them. It adds to the root
`AGENTS.md`; read that first.

Read `README.md` here before changing behavior: it says which solver fits which problem, and it is
the human-facing description of what the package can do. Keep it in agreement with the code in the
same commit.

## Rules

- No runtime dependencies and no framework imports (React, Next, MUI). It runs under plain Node,
  which executes the `.ts` sources directly.
- Prefer the exact solver when a problem has an exact algorithm; the genetic search is not exact,
  and a run without a feasible result means none was found, not that none exists.
- Every module has a sibling `*.test.ts`. Add or update the test with the change.
- The main app consumes this package through `src/index.ts`; anything it needs is exported there.

## Commands

- `yarn workspace @swiftpost/genetic-solver test` — run the tests (Node's built-in test runner).
- `yarn workspace @swiftpost/genetic-solver solve --help` — the CLI, documented in `README.md`.
- `yarn workspace @swiftpost/genetic-solver lint` and `... typecheck` — check this package alone.
