# app/analytics-tools - Agent Guide

Upload a data file, choose analyses, see charts. It adds to `packages/main/AGENTS.md`; read that
first.

| Feature | Read |
| --- | --- |
| Reading files and detecting column types | `features/data-processing/AGENTS.md` |
| Descriptive statistics, correlation, normality | `features/statistical-analysis/AGENTS.md` |
| Missing values, outliers, duplicates | `features/data-quality/AGENTS.md` |
| Sales, customer segments, cohorts | `features/business-analytics/AGENTS.md` |
| Trend, seasonality, forecast | `features/time-series/AGENTS.md` |

- Files are read in the browser and never sent or stored. Keep it that way.
- Each analysis is one plain function from a `ParsedDataset` to its part of `AnalysisResult`, both in
  `types/analytics.ts`. It throws an `Error` whose message the user sees when the data does not fit.
- The analyses run on the main thread, and one failing does not stop the others.
- A new analysis needs: a feature folder, its type in `types/analytics.ts`, a case in `page.tsx`, an
  entry in `AnalysisSelector.tsx`, and a chart component.
- Analyses do not import each other. They share only `types/`.
- `sample-data/sales-data.csv` is invented data for trying the page by hand.
