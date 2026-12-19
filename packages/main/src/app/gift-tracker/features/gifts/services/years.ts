import type { GiftData } from '../types.ts';
import { createRecipient } from './recipients.ts';

/** Every year with data and the current one, oldest first like the tabs. */
export const getYears = (data: GiftData, currentYear: number): number[] =>
  [
    ...new Set([
      currentYear,
      ...data.manualYears,
      ...Object.keys(data.budgetOffsets).map(Number),
      ...data.recipients.map((recipient) => recipient.year),
      ...data.received.map((gift) => gift.year),
    ]),
  ].sort((a, b) => a - b);

const withoutYear = <T>(byYear: Record<string, T>, year: number) =>
  Object.fromEntries(
    Object.entries(byYear).filter(([key]) => key !== String(year)),
  );

export const addYear = (data: GiftData, year: number): GiftData => ({
  ...data,
  manualYears: [...new Set([...data.manualYears, year])],
});

export const removeYear = (data: GiftData, year: number): GiftData => ({
  ...data,
  received: data.received.filter((gift) => gift.year !== year),
  recipients: data.recipients.filter((recipient) => recipient.year !== year),
  budgetOffsets: withoutYear(data.budgetOffsets, year),
  manualYears: data.manualYears.filter((manualYear) => manualYear !== year),
});

/** Keeps the limit's difference from the estimate; 0 goes back to the estimate. */
export const setBudgetOffset = (
  data: GiftData,
  year: number,
  offset: number,
): GiftData => ({
  ...data,
  budgetOffsets:
    offset === 0 ?
      withoutYear(data.budgetOffsets, year)
    : { ...data.budgetOffsets, [year]: offset },
});

/** Copies the people of one year into another, without their ideas. */
export const importYear = (
  data: GiftData,
  from: number,
  to: number,
): { data: GiftData; count: number } => {
  const existing = new Set(
    data.recipients
      .filter((recipient) => recipient.year === to)
      .map((recipient) => recipient.name.toLowerCase()),
  );
  const imported = data.recipients
    .filter(
      (recipient) =>
        recipient.year === from && !existing.has(recipient.name.toLowerCase()),
    )
    .map((recipient) =>
      createRecipient(recipient.name, to, {
        members: recipient.members,
        // What is known about the person still holds; the plans start over.
        notes: recipient.notes,
      }),
    );
  return {
    data: { ...data, recipients: [...data.recipients, ...imported] },
    count: imported.length,
  };
};
