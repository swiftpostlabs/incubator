# data-quality - Agent Guide

Completeness, column profiles, outliers, and duplicate rows. It adds to
`app/analytics-tools/AGENTS.md`.

- Outliers are reported twice per number column, by IQR (1.5 times the range) and by z-score (above
  3). Fewer than 4 values gives no result for that column.
- Counts cover the whole file, while the listed examples are cut: 10 outliers per method, 100
  duplicate rows. Show the count, not the length of the list.
- The first of several equal rows is not counted as a duplicate.
- `memoryUsage` is the file size, not memory.
