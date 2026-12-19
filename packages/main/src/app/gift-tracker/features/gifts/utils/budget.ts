import type { GiftData, Recipient } from '../types.ts';

/** The sum of the budgets set on that year's cards; a shared card counts once. */
export const getBudgetEstimate = (
  recipients: Pick<Recipient, 'year' | 'targetBudget'>[],
  year: number,
): number =>
  recipients
    .filter((recipient) => recipient.year === year)
    .reduce((sum, recipient) => sum + recipient.targetBudget, 0);

/**
 * A year's limit: the estimate from the cards plus the change the user made to
 * it. The change is kept apart, so the limit follows the cards' budgets, and
 * removing the change brings back the plain estimate.
 */
export const getYearBudget = (
  data: Pick<GiftData, 'recipients' | 'budgetOffsets'>,
  year: number,
) => {
  const estimate = getBudgetEstimate(data.recipients, year);
  const offset = data.budgetOffsets[year] ?? 0;
  return { estimate, offset, limit: Math.max(0, estimate + offset) };
};
