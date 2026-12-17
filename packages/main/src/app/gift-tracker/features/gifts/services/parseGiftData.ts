import { GiftDataSchema } from '../types.ts';
import type { GiftData } from '../types.ts';
import { getAssignees, membersFromName } from '../utils/gifts.ts';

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
    budgets: value.budgets ?? {},
    manualYears: value.manualYears ?? [],
    // Data saved before received gifts existed has neither.
    household: value.household ?? [],
    received: value.received ?? [],
  });
  if (!result.success) {
    return null;
  }
  return {
    ...result.data,
    recipients: result.data.recipients.map((recipient) => ({
      ...recipient,
      ideas: recipient.ideas.map((idea) => ({
        ...idea,
        assignees: idea.assignees && getAssignees(idea, recipient.members),
      })),
    })),
  };
};
