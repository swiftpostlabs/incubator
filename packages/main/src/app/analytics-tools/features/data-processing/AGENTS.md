# data-processing - Agent Guide

Turns a CSV, Excel, or JSON file into a `ParsedDataset`. It adds to `app/analytics-tools/AGENTS.md`.

- Every analysis picks its columns by the type `detectColumnType` gives them, so a change there
  changes all results. Check each analysis after editing it.
- Excel reads the first sheet only. JSON must be an array of objects, or an object whose `data` is
  one; its columns come from the first row.
- `papaparse` and `xlsx` are loosely typed. Check their output with a type guard before using it.
- `progress` in `useDataUpload` is for show; it does not measure the work.
