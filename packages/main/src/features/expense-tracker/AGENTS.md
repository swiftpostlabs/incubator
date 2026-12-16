# features/expense-tracker - Agent Guide

The data, hooks, and views of the expense tracker. Its route is `src/app/expense-tracker/`. It adds
to `src/features/AGENTS.md`; read that first.

- Storage is IndexedDB through Dexie (`db/database.ts`, database `ExpenseTrackerDB`), not
  `localStorage`, so `persisted-state` does not fit. Changing a table or index needs a new
  `this.version(n)` next to the existing ones; editing a released version breaks existing users.
- The database exists only in the browser. Call `getDb()` inside effects, queries, and handlers,
  never while a module loads.
- Read through `useLiveQuery`, so views follow every write. Write through `services/` or the hooks.
- `amount` is positive for income and negative for an expense. A transaction with `track: false` is
  left out of the statistics.
- Dates are `YYYY-MM-DD` strings and are compared as strings.
- `types.ts` is the source of the types (zod schemas). `ExpenseDataSchema` describes all the data as
  one object, the shape a backup or a Drive file needs.
