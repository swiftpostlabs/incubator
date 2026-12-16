import type { RejectedReasonKey } from '../constants.ts';
import type { GiftData } from '../types.ts';
import { getAssignees, sumCost } from '../utils/gifts.ts';

/** Rows for a spreadsheet, header first. Column names match v43. */
export const getCsvRows = (
  data: GiftData,
  getReasonLabel: (reason: RejectedReasonKey) => string,
): (string | number)[][] => [
  [
    'Year',
    'Recipient',
    'Selected Gifts',
    'Total Price',
    'Status',
    'Rejection',
    'Group?',
    'Assignees',
  ],
  ...[...data.recipients]
    .sort((a, b) => b.year - a.year || a.name.localeCompare(b.name))
    .map(({ year, name, members, ideas }) => {
      const selected = ideas.filter((idea) => idea.selected);
      return [
        year,
        name,
        selected.map(({ title, qty }) => `${title} (x${qty})`).join(' + ') ||
          'None',
        sumCost(selected),
        selected.length > 0 ? 'Selected' : 'Pending',
        selected
          .flatMap(({ rejectionReason }) =>
            rejectionReason === '' ? [] : [getReasonLabel(rejectionReason)],
          )
          .join(', '),
        members.length > 1 ? 'Yes' : 'No',
        [
          ...new Set(selected.flatMap((idea) => getAssignees(idea, members))),
        ].join(', '),
      ];
    }),
];
