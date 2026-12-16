import type { RejectedReasonKey, RejectionReasonKey } from '../constants.ts';
import type { GiftData, Idea } from '../types.ts';
import { getAssignees, getCost, isBought } from '../utils/gifts.ts';
import type { GiftShare } from './yearly.ts';

export const historyModes = ['bought', 'ideas', 'rejected'] as const;
export type HistoryMode = (typeof historyModes)[number];

export interface HistoryFilter {
  mode: HistoryMode;
  /** Empty means everyone. */
  people: string[];
  reasons: RejectedReasonKey[];
}

export interface HistoryRow extends GiftShare {
  notes: string;
  rejectionReason: RejectionReasonKey;
}

const matches = (idea: Idea, { mode, reasons }: HistoryFilter): boolean => {
  if (mode === 'bought') {
    return isBought(idea);
  }
  if (mode === 'ideas') {
    return !idea.selected && idea.rejectionReason === '';
  }
  return idea.rejectionReason !== '' && reasons.includes(idea.rejectionReason);
};

export const getHistory = (
  data: GiftData,
  filter: HistoryFilter,
): HistoryRow[] =>
  data.recipients
    .flatMap((recipient) =>
      recipient.ideas
        .filter((idea) => matches(idea, filter))
        .flatMap((idea) => {
          const assignees = getAssignees(idea, recipient.members);
          return assignees
            .filter(
              (person) =>
                filter.people.length === 0 || filter.people.includes(person),
            )
            .map((person) => ({
              key: `${recipient.id}-${idea.id}-${person}`,
              year: recipient.year,
              person,
              title: idea.title,
              qty: idea.qty,
              price: getCost(idea) / assignees.length,
              score: idea.appreciation,
              isShared: assignees.length > 1,
              cardName: recipient.name,
              notes: idea.notes,
              rejectionReason: idea.rejectionReason,
            }));
        }),
    )
    .sort((a, b) => b.year - a.year || a.person.localeCompare(b.person));

export const getPeople = (data: GiftData): string[] =>
  [...new Set(data.recipients.flatMap((recipient) => recipient.members))].sort(
    (a, b) => a.localeCompare(b),
  );
