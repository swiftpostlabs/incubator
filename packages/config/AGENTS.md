# packages/config - Agent Guide

`@swiftpost/config`: the shared ESLint (`eslintBaseConfig.mjs`) and TypeScript (`tsconfigBase.json`)
baseline every package extends. It adds to the root `AGENTS.md`; read that first.

Read `ref-sp-dev-config-package` before editing here. It lists the lint rules this repo changes on
purpose relative to `swiftpost-site-template`, which must survive an upstream sync.

- A rule change here applies to every package: run the root `yarn lint:ci && yarn typecheck:ci`
  and report any new findings elsewhere instead of disabling the rule to hide them.
