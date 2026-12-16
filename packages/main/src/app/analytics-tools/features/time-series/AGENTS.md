# time-series - Agent Guide

Trend, moving average, seasonality, and a forecast of one value over time. It adds to
`app/analytics-tools/AGENTS.md`.

- It uses the first date column and the first number column whose name contains neither "id" nor
  "count".
- Steps are counted in rows, not days. Periods (7, 30, 365) and forecast dates are only right for
  data with one row per day, so do not label them otherwise.
- Seasonality needs at least 24 rows and a correlation above 0.3.
- The forecast is a straight line, for at most 30 steps or a fifth of the data. Its bounds do not
  widen with distance.
