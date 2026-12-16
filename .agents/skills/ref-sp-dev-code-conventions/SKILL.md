---
name: ref-sp-dev-code-conventions
description: "Incubator TypeScript and React code quality standards. Use when: creating components, writing hooks, reviewing TypeScript code, or applying repo-specific coding patterns."
metadata:
  shareable-skills.owner-prefix: "sp"
  shareable-skills.owner: "swiftpostlab/incubator"
  shareable-skills.domain: "dev"
  shareable-skills.visibility: "repo-local"
  shareable-skills.reason: "This skill contains this repo's TypeScript and React conventions, including its deliberately relaxed lint posture."
---

# Incubator Code Conventions

## Purpose

Enforce consistent TypeScript and React patterns across the monorepo, keeping code simple, strict,
readable, and maintainable. Favor obvious code over clever code and prefer structures that stay easy
to change — in an incubator, easy to delete counts as easy to change.

## When to use this skill

- Creating or modifying React components or hooks.
- Writing TypeScript utility functions or types.
- Reviewing code for type safety and pattern compliance.

## Lint posture in this repo

This repo deliberately runs looser than `swiftpost-site-template`, because experiments should not be
blocked by ceremony:

| Setting | Template | Here |
|---------|----------|------|
| `typescript-eslint` preset | `strictTypeChecked` | `recommendedTypeChecked` |
| `@typescript-eslint/no-unused-vars` | `error` | `warn` |

This is an intentional decision (commit `56da8c9`), not drift. **`tsconfig` `"strict": true` still
applies and must not be weakened.** The relaxation is in the lint layer only. If a subproject
matures enough to warrant it, tighten it for that package rather than globally.

## TypeScript Rules

### Strict Typing

- **No `any`:** Use proper typing, generics, or `unknown` combined with type guards.
- **Strict mode:** The project uses `"strict": true` in `packages/config/tsconfigBase.json`. Never
  weaken it.
- **Erasable types:** Prefer erasable syntax. No `enum` (use `as const` objects or union types), no
  `namespace`, no parameter properties. Use `type` imports (`import type { ... }`) when importing
  types only.

### Type Inference

- **Let return types be inferred** in most cases. TypeScript's inference is sound — trust it.
- **Explicitly annotate return types** only when defining an API contract (e.g., a service function,
  a hook's public return shape, or a shared utility that others depend on).
- **Always type function parameters.** Return types can be inferred; input types cannot.

### Type Declarations

- Use `type` over `interface` when the type is not extended. Prefer `type Props = { ... }` for
  component props that won't be inherited.
- Use `interface` when you need declaration merging or expect extension (e.g., slot prop interfaces).
- Keep types close to usage. Only move to a shared `types.ts` if genuinely reused across files.

## React Component Rules

### Structure

```tsx
import Box from '@swiftpost/elysium/ui/base/Box';
import Text from '@swiftpost/elysium/ui/base/Text';

interface Props {
  title: string;
  children: React.ReactNode;
}

const MyComponent: React.FC<Props> = ({ title, children }) => {
  return (
    <Box>
      <Text>{title}</Text>
      <Box>{children}</Box>
    </Box>
  );
};

export type MyComponentProps = Props;
export default MyComponent;
```

### Rules

- **Const functions:** Always use `const` arrow functions. No `function` declarations for components
  or utilities.
- **`React.FC<Props>`:** Always use this pattern for component definitions.
- **Props interface:** Always define `interface Props` (omit only if the component takes no props).
- **Export pattern:** Export `type {ComponentName}Props = Props` at the bottom. Default-export the
  component.
- **Early returns:** Prefer early returns to reduce nesting and keep conditional logic easy to follow.

```tsx
// Good — early return
const UserCard: React.FC<Props> = ({ user }) => {
  if (!user) {
    return null;
  }

  return <Text>{user.name}</Text>;
};

// Bad — nested conditional
const UserCard: React.FC<Props> = ({ user }) => {
  return <Box>{user ? <Text>{user.name}</Text> : null}</Box>;
};
```

## Custom Hook Rules

Hooks must be resilient, typed, and encapsulate their own side effects.

- **Return objects:** Return `{ value, setValue }` instead of tuples for extensibility and readability.
- **Error handling:** Silent failure via `try/catch` is required for browser APIs (e.g.,
  `sessionStorage`, `localStorage`, IndexedDB) to prevent hydration crashes.
- **Cleanup:** Always clean up side effects in `useEffect` returns (e.g., `removeEventListener`).
- **Const functions:** Hooks are also const arrow functions.

```tsx
import { useState, useCallback } from 'react';

export const useCustomFeature = <TValue,>(initialValue: TValue) => {
  const [value, setInternalValue] = useState<TValue>(initialValue);

  const setValue = useCallback((newValue: TValue) => {
    try {
      setInternalValue(newValue);
    } catch (error) {
      console.error('Feature execution failed:', error);
    }
  }, []);

  return { value, setValue };
};
```

## Test Ids

Browser tests and scripts find controls by `data-testid`, never by label or placeholder: those change
with the wording and the language. Asserting on text a user must read is fine.

- Ids are kebab-case and say what the control does: `person-add`, `settings-open`.
- Tell repeated controls apart with `data-name`, and expose a state a test waits for with
  `data-status`, instead of building either into the id.
- A control whose action changes gets the id of its current action.
- A component that picks its props must pass `data-testid` on. TypeScript does not report an unknown
  hyphenated attribute, so a dropped one shows only in the page. Elysium's `Link` passes it on.

## General Patterns

- **No unnecessary libraries.** Before proposing a new dependency, always ask the user and do a
  thorough check for alternatives. Write a few lines of TypeScript instead of pulling in a
  micro-library.
- **Use the libraries already here when a dependency is justified.** This repo already carries
  `@tanstack/react-query` (async state), `zod` (schema validation), `next-intl` (i18n), `dexie` +
  `dexie-react-hooks` (IndexedDB persistence), `recharts` (charts), `papaparse` (CSV), `xlsx`
  (spreadsheets), `simple-statistics` (stats), and `apisauce` (HTTP). Prefer native `Date` and
  `Intl.DateTimeFormat` for normal date work; use `date-fns` only when the problem genuinely needs
  more complex date math. Any other dependency still requires explicit user approval after checking
  for simpler alternatives.
- **Prefer modern APIs.** Use intention-revealing built-ins like `find`, `some`, `every`, `includes`,
  `Object.hasOwn`, and `at` when they express the behavior directly. Avoid older sentinel-style
  patterns like `indexOf(...) !== -1` or manual loops when a modern built-in is clearer.
- **Curly braces required.** All `if`/`else`/`for`/`while` blocks must use curly braces (enforced by
  ESLint `curly: ['error', 'all']`).
- **No useless renames.** Destructuring renames must add meaning (enforced by ESLint
  `no-useless-rename`).
- **Unused variables.** Prefix with `_` if intentionally unused (e.g., `_event`, `_index`). Note that
  this is a warning here, not an error — do not let warnings accumulate anyway.

## Standalone Scripts

Scripts in `scripts/` use `.mts` (TypeScript ES Modules) and run via Node's native type stripping
(`node --experimental-strip-types`). This requires **Node >= 22.6**.

### Rules

- All project TypeScript rules apply: no `any`, strict types, `const` arrow functions, `import type`
  for type-only imports.
- Use `interface` for local type definitions (not `type`) — keeps consistency with the rest of the
  codebase for structured shapes.
- Return type annotations are optional for internal helpers; explicit for exported/public API
  functions.
- Use the `node:` protocol for Node built-in imports (`import fs from 'node:fs'`).
- Do not use `/// <reference types="node" />` in script files. Standalone scripts live under
  `scripts/tsconfig.json`, which provides Node types via `compilerOptions.types`.

### Example

```ts
import type { PathLike } from 'node:fs';
import fs from 'node:fs';

interface Config {
  name: string;
  values?: string[];
}

const readConfig = <T>(filePath: PathLike, fallback: T): T => {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
};
```
