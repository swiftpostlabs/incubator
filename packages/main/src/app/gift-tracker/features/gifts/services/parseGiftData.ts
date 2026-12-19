import { GiftDataSchema } from '../types.ts';
import type { GiftData } from '../types.ts';
import { getBudgetEstimate } from '../utils/budget.ts';
import {
  getAssignees,
  membersFromName,
  withChosenPrice,
} from '../utils/gifts.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * v43 marked owned gifts with `hasIt` and single assignees with `assignee`. Ideas
 * had one `url` before they had a list of links.
 */
const upgradeIdea = (idea: unknown): unknown => {
  if (!isRecord(idea)) {
    return idea;
  }
  const { hasIt, assignee, url, ...rest } = idea;
  const hasUrl = typeof url === 'string' && url.trim() !== '';
  return {
    ...rest,
    links:
      rest.links ??
      // Named after the idea, so two devices upgrading it agree on the id.
      (hasUrl ? [{ id: `${String(rest.id)}-link`, label: '', url }] : []),
    rejectionReason: rest.rejectionReason || (hasIt === true ? 'hasIt' : ''),
    assignees:
      Array.isArray(rest.assignees) ? rest.assignees
      : typeof assignee === 'string' && assignee !== 'all' ? [assignee]
      : null,
  };
};

const upgradeRecipient = (recipient: unknown): unknown => {
  if (!isRecord(recipient)) {
    return recipient;
  }
  return {
    ...recipient,
    members:
      recipient.members ??
      (typeof recipient.name === 'string' ?
        membersFromName(recipient.name)
      : undefined),
    ideas:
      Array.isArray(recipient.ideas) ?
        recipient.ideas.map(upgradeIdea)
      : (recipient.ideas ?? []),
  };
};

/**
 * Data saved before format 4 kept each year's limit itself. It becomes the
 * difference from the cards' estimate, so the limit shown stays the same.
 */
const offsetsFromLimits = (
  limits: unknown,
  recipients: GiftData['recipients'],
): GiftData['budgetOffsets'] => {
  if (!isRecord(limits)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(limits).flatMap(([year, limit]) => {
      const amount = Number(limit);
      if (!Number.isFinite(amount)) {
        return [];
      }
      const offset = amount - getBudgetEstimate(recipients, Number(year));
      return offset === 0 ? [] : [[year, offset]];
    }),
  );
};

/**
 * Reads current data or a GiftTracker v43 backup. Returns null when a list, name,
 * or id is missing or damaged, so callers never replace good data with it. Details
 * such as a price or a category fall back to a default.
 */
export const parseGiftData = (value: unknown): GiftData | null => {
  if (!isRecord(value) || !Array.isArray(value.recipients)) {
    return null;
  }
  const result = GiftDataSchema.safeParse({
    recipients: value.recipients.map(upgradeRecipient),
    budgetOffsets: value.budgetOffsets ?? {},
    manualYears: value.manualYears ?? [],
    // Data saved before received gifts existed has neither.
    household: value.household ?? [],
    received: value.received ?? [],
  });
  if (!result.success) {
    return null;
  }
  const budgetOffsets =
    'budgetOffsets' in value ?
      result.data.budgetOffsets
    : offsetsFromLimits(value.budgets, result.data.recipients);
  return {
    ...result.data,
    budgetOffsets,
    recipients: result.data.recipients.map((recipient) => ({
      ...recipient,
      ideas: recipient.ideas.map((idea) =>
        // A chosen variant sets the price; data from elsewhere may not agree,
        // and every total reads the option's own price.
        withChosenPrice({
          ...idea,
          assignees: idea.assignees && getAssignees(idea, recipient.members),
        }),
      ),
    })),
  };
};
