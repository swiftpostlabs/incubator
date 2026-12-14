# packages/elysium - Agent Guide

`@swiftpost/elysium`: the UI library over MUI that the main app builds on (`core`, `ui`, `layouts`,
`themes`, `colors`, `utils`). It adds to the root `AGENTS.md`;
read that first.

Read `ref-sp-js-elysium` (components, import paths, wrappers, theming) and `ref-sp-js-styling`
(slots, `sx`, responsive layout) before editing here.

- Keep it app-agnostic: nothing here imports from `packages/main` or knows about a subproject.
- A change to a theme or a shared component's types affects every subproject; run the root
  `yarn typecheck:ci`, not only this package's.
