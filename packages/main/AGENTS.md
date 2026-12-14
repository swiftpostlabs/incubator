# packages/main - Agent Guide

The Next.js app that is the deployed site: a static export (`output: 'export'`) with a base path
and `next-intl` strings. It adds to the root `AGENTS.md`; read that first.

Read before editing here: `ref-sp-dev-main-package` (what belongs in this package),
`ref-sp-js-next-x` (static-export routing, base paths, i18n), `ref-sp-js-styling` and
`ref-sp-js-elysium` (UI), and `ref-sp-dev-code-conventions` (components and hooks).

## Subprojects

Each experiment is a route folder under `src/app/<subproject>/`, listed on the home page via
`HomeLinksList.tsx`. Removing a subproject means deleting its route folder, its entry in the home
list, and its strings — nothing else. So:

- Co-locate a subproject's code under its own folder (`components/`, `features/`, `types/`).
  Promote to `src/features/` or `src/components/` only when something is genuinely shared.
- Never import across subprojects. If two need the same thing, promote it first.
- Add new user-facing strings to **every** catalog in `src/i18n/translations/`.
- Logic that has no React or Next dependency and could serve more than one subproject belongs in
  its own package (as `@swiftpost/genetic-solver` does), not here.

See `ref-sp-dev-site-architecture` for placement rules and `ref-sp-dev-main-package` for the
add/remove checklist.

## Commands

- `yarn dev` / `yarn build` from the root run this package.
- `yarn workspace @swiftpost/main lint` and `yarn workspace @swiftpost/main typecheck` check it
  alone.
