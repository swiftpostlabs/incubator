# business-analytics - Agent Guide

Daily sales, customer segments (RFM), and monthly cohorts. It adds to
`app/analytics-tools/AGENTS.md`.

- Columns are found by type and name: the first date column, a number column named like revenue,
  amount, price, or total, and a column named like customer, user, or client. Add a name in
  `detectBusinessColumns` and in the error message the user sees.
- Sales need a date and revenue; segments and cohorts also need a customer.
- Scores run from 1 to 4, and 4 is always best: most recent, most frequent, highest spending.
- Recency counts from today, so the same file gives other numbers on another day.
- Cohorts scan every row for each customer and month, which is slow on large files.
