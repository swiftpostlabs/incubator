# packages/main - Agent Guide

The Next.js app that is the deployed site: a static export (`output: 'export'`) with a base path
and `next-intl` strings. It adds to the root `AGENTS.md`; read that first.

Read before editing here: `ref-sp-dev-main-package` (what belongs in this package),
`ref-sp-js-next-x` (static-export routing, base paths, i18n), `ref-sp-js-styling` and
`ref-sp-js-elysium` (UI), and `ref-sp-dev-code-conventions` (components and hooks).

## Subprojects

Each experiment is a route folder under `src/app/<subproject>/`, listed on the home page via
`HomeLinksList.tsx`. Open the guide of the folder you are editing:

| Area | Read |
| --- | --- |
| Shared features | `src/features/AGENTS.md` |
| Analytics tools (it lists its own features) | `src/app/analytics-tools/AGENTS.md` |
| Economic bubble analysis | `src/app/economic-bubble-analysis/AGENTS.md` |
| Expense tracker | `src/app/expense-tracker/AGENTS.md`, `src/features/expense-tracker/AGENTS.md` |
| Gift tracker | `src/app/gift-tracker/AGENTS.md`, `src/app/gift-tracker/features/gifts/AGENTS.md` |
| Meeting scheduler | `src/app/meeting-scheduler/AGENTS.md` |
| Bringing in an app from elsewhere | `tool-sp-adopt-web-project` |

Removing a subproject means deleting its route folder, its entry in the home list, its strings, and
its row above — plus its domain folder in `src/features/` and that folder's row in the guide there, if
it has one. Then search the docs and skills for its name: some use it as an example. So:

- Keep a subproject's own code under its own folder (`components/`, `features/`, `types/`).
- Put a capability that knows nothing about the subproject (storage, sync, downloads, undo) in
  `src/features/`, even when one page uses it. Promote domain logic and components only when a second
  subproject needs them.
- Never import across subprojects. If two need the same thing, promote it first.
- Add new user-facing strings to **every** catalog in `src/i18n/translations/`.
- Before adding an action, search the strings and menus of the subproject for one that means the same.
  Replace or rename it in the same change: two alike send people to the wrong one.
- Logic that has no React or Next dependency and could serve more than one subproject belongs in
  its own package (as `@swiftpost/genetic-solver` does), not here.
- In a new subproject, give each view its own route, with the shared state in a layout.
- A new page that saves user data offers Google Drive as the main way to load and save, and saves by
  itself while connected. Local backup and restore are secondary options. The README of
  `src/features/google-drive-sync/` says how to present it. The expense tracker keeps its data in
  the browser only.
- Each subproject, and each feature in it, has an `AGENTS.md` with the rules that the code does not
  show. Update it in the same change as the rule, and add its row above.

See `ref-sp-dev-site-architecture` for placement rules and `ref-sp-dev-main-package` for the
add/remove checklist.

## Commands

- `yarn dev` / `yarn build` from the root run this package.
- `yarn workspace @swiftpost/main lint`, `... typecheck`, and `... test` check it alone. Tests are
  `src/**/*.test.ts`, run by Node directly, so tested modules import each other with `.ts`.
