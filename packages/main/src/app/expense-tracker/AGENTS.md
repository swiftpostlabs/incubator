# app/expense-tracker - Agent Guide

The expense tracker's route: it picks the view and connects the hooks. It adds to
`packages/main/AGENTS.md`; read that first.

- The domain code is in `src/features/expense-tracker/`; read its `AGENTS.md` before changing data
  or views. Removing this subproject removes that folder too.
- Views switch in component state, so they have no address of their own.
- The language in this page's settings sets the language of the whole site
  (`useTranslationsConfig`).
- Data stays in this browser. For saving across devices, use `google-drive-sync` and follow its
  `README.md`.
