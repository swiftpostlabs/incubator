# statistical-analysis - Agent Guide

Descriptive statistics, correlations, histograms, and a normality test for each number column. It
adds to `app/analytics-tools/AGENTS.md`.

- `kurtosis` is excess kurtosis: a normal distribution gives 0.
- Standard deviation and variance are those of the whole population (`simple-statistics` defaults),
  while the correlations use the sample form.
- The normality test is Jarque-Bera, an approximation that suits large samples.
- Empty and non-numeric cells are skipped. Two columns can only be compared row by row, so pair
  their values before dropping the gaps.
