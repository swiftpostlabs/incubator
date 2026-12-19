---
name: tool-sp-adopt-web-project
description: "Bring an external web app (a single HTML file, a prototype, or another repo) into the incubator as a subproject: inventory it, split shared features from app code, port it, and prove nothing was lost. Use when adding, importing, or porting an existing web project."
metadata:
  shareable-skills.owner-prefix: "sp"
  shareable-skills.owner: "swiftpostlabs/incubator"
  shareable-skills.domain: "dev"
  shareable-skills.visibility: "repo-local"
  shareable-skills.reason: "It depends on this repo's packages/main layout, shared features, and routing rules."
---

# Adopt a Web Project

How to turn an existing web app into a subproject of `packages/main` without losing behavior, data,
or look. For where files go in general, use `ref-sp-dev-site-architecture`; for static-export rules,
`ref-sp-js-next-x`.

The worked example is `packages/main/src/app/gift-tracker/`, ported from one HTML file.

## 1. Take inventory

Read the whole source before writing code, and list:

- every view, action, dialog, and keyboard shortcut,
- every place it stores or exports data, with the exact shape and any older shapes it still reads,
- every outside script, font, API, and key,
- its faults. Decide with the user whether to keep or fix each one; do not change behavior silently.

Keep the original, and any real data the user shares, under `.agents/local/`. Never commit them: the
repo is public. Take screenshots of every view at 390 and 1280 px with invented data, as the
reference for step 5.

Then agree with the user on the layout, what to keep, what to drop, and whether the look must match.

## 2. Sort the code

Ask these in order for each piece. Stop at the first yes.

| Question | Goes in |
| --- | --- |
| Does it already exist in `src/features/`, `src/components/`, or Elysium? | Use that |
| Is it pure logic with no React, useful outside this site? | A package under `packages/` |
| Is it a capability that knows nothing about this app (storage, sync, downloads, undo)? | `src/features/<name>/` |
| Is it a component that a second subproject uses now? | `src/components/`, or Elysium when it is a UI primitive |
| Anything else: the app's data, rules, statistics, views, look | `src/app/<subproject>/` |

- A capability can be shared from the first day, because nothing in it depends on the app. A domain
  rule or a component waits for a second user: shared early, it takes the shape of its only caller
  and makes the app harder to delete.
- When a piece mixes both, cut it. Saving gifts is app code; saving any JSON value under a key is a
  feature. What differs per app becomes an argument: key, file name, `parse` function, callback.
- A shared feature returns state and actions. The app draws them and owns the words.
- Read `packages/main/src/features/AGENTS.md` before adding a shared feature.

## 3. Lay out the subproject

```text
src/app/<subproject>/
├── AGENTS.md            rules the code does not show
├── layout.tsx           metadata, fonts, the shell
├── <Name>Shell.tsx      'use client'; state shared by the views
├── routes.ts            every view's path
├── page.tsx             the first view; thin
├── <view>/page.tsx      one folder per view; thin
├── components/          what the views draw
└── features/<domain>/   types, services, statistics, hooks, tests, AGENTS.md
```

- An app with one view needs only `page.tsx` and one client component.
- Tabs of the original become routes, so each view has an address and Back works. State that must
  survive moving between views goes in the shell, which the layout keeps mounted.
- Rebuild the look on a theme derived from Elysium's gamut theme (the app's own `theme.ts`, with
  CSS variables under the app's prefix), Elysium components, and `sx`.
- The original stylesheet may come along as a CSS module only as a bridge while views move: scope
  its resets and `body` rules to the shell's root element, point its variables at the theme's, and
  delete rules as components move. The port is finished when the module is gone.

## 4. Port it

Work in this order, with a commit per step that passes the checks:

1. Types and a `parse` function that accepts every shape the original could save. Test it with
   invented data in each shape.
2. Rules and statistics as pure functions, with tests. Compare their numbers with the original's.
3. Storage, through `persisted-state` (or Dexie for large or queried data).
4. Views, one at a time, with strings in every catalog.
5. Drive sync, when the app saves user data. Follow the `google-drive-sync` README: Drive first,
   saving by itself, local backup and restore in a sidebar.
6. The link in `HomeLinksList.tsx`, with its `home` string.
7. `AGENTS.md` for the subproject and each feature, with rows in `packages/main/AGENTS.md`.

Replace inline handlers, `innerHTML`, and script tags from a CDN. A new dependency needs the user's
approval. Links from user data may only be `http` or `https`.

## 5. Prove it

- Walk through the inventory from step 1 in a real browser; every item works or was dropped on
  purpose.
- Restore a backup made by the original, and compare the totals and counts.
- Compare screenshots with the reference at both widths. Nothing scrolls sideways at 390 px.
- Reload, use Back, and open each route directly.
- Run `yarn lint:ci && yarn typecheck:ci && yarn test:ci && yarn build`. The build catches faults
  that the dev server hides, such as using `window` while rendering.
- Scan the diff and the commit messages for real names, dates, and places.

Tell the user what differs from the original, and what was not tested.

## Gotchas

- A click can be lost when leaving a field changes the layout: the button moves before the mouse is
  released. Save pending text in the submit handler, not on blur.
- `localStorage` belongs to the whole site. Prefix keys with the subproject's name.
- Data in the original's `localStorage` does not move by itself, because the address differs. Its
  users need to export a backup there and restore it here.
- Each route is exported as `page/index.html` (`trailingSlash: true`).
