# app/meeting-scheduler - Agent Guide

A page over `@swiftpost/genetic-solver`: the user edits a JSON request and sees the plan. It adds to
`packages/main/AGENTS.md`; read that first.

- The page calls `solveRequest` and shows the outcome; it holds no scheduling logic of its own.
  Rules, validation, and request fields belong in `packages/genetic-solver/`; read its `AGENTS.md`.
- Never word a failed search as proof. `certainty: 'not-found'` means the search gave up; only the
  exact solver can say that no plan exists.
- Show `InputError` and `RangeError` messages as they are; they tell the user what to correct. Let
  any other error surface.
- The examples are the page's documentation. Each shows something the others cannot; keep them
  solvable, and with invented people only. Real calendar data never goes here.
