# src/features - Agent Guide

Features that more than one subproject can use. It adds to `packages/main/AGENTS.md`; read that
first.

| Feature | What it gives a page |
| --- | --- |
| `persisted-state/` | State kept in `localStorage`, safe with static rendering and several tabs |
| `google-drive-sync/` | Keeps a page's data in step with the user's Google Drive; read its `README.md` |
| `file-transfer/` | Downloads JSON and CSV, reads a JSON file |
| `undo-toast/` | State for one timed message with an Undo action; the page renders it |
| `expense-tracker/` | The domain of the expense tracker page; has its own `AGENTS.md` |

Look here before writing storage, sync, download, or undo code in a subproject.

## What belongs here

- A capability that knows nothing about any subproject, even while only one page uses it. Test: can
  its names, types, and comments be read without knowing which page asked for it?
- Domain logic that several subprojects use, or that is big enough to stand on its own, as
  `expense-tracker/` is. Other domain logic stays in `src/app/<subproject>/features/`.

## Rules

- Never import from `src/app/` or from another feature. The page combines features.
- Take what differs per page as arguments: storage key, file name, `parse` function, callbacks.
- A capability returns state and actions, not styled UI or user-facing text. Pages differ in look, and their
  strings live with their own catalog section. A component shared by several pages goes in
  `src/components/`.
- Export the public API from `index.ts`. Pages import `@/features/<name>`, or a subpath for a part that
  it does not export.
- Treat stored or downloaded data as untrusted: validate it, and never overwrite what cannot be read.
- Put logic that does not need React in plain modules with a sibling `*.test.ts`.
