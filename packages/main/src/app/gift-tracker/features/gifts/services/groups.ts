import type { GiftData, Idea, Recipient } from '../types.ts';
import {
  createId,
  getAssignees,
  getCost,
  roundCents,
  sumCost,
} from '../utils/gifts.ts';
import { createRecipient } from './recipients.ts';

/** Same title on several cards: quantities add up, unit prices average out. */
const mergeSameTitle = (ideas: Idea[]): Idea => {
  const [first] = ideas;
  if (ideas.length === 1) {
    return first;
  }
  const qty = ideas.reduce((sum, idea) => sum + idea.qty, 0);
  return {
    ...first,
    qty,
    price: qty > 0 ? roundCents(sumCost(ideas) / qty) : 0,
    assignees: [...new Set(ideas.flatMap((idea) => idea.assignees ?? []))],
    selected: ideas.some((idea) => idea.selected),
    rejectionReason:
      ideas.find((idea) => idea.rejectionReason !== '')?.rejectionReason ?? '',
    notes: [...new Set(ideas.map((idea) => idea.notes).filter(Boolean))].join(
      '; ',
    ),
  };
};

/** Replaces several cards with one group card. The name is only a label. */
export const createGroup = (
  data: GiftData,
  recipientIds: string[],
  name: string,
): GiftData => {
  const participants = data.recipients.filter((recipient) =>
    recipientIds.includes(recipient.id),
  );
  if (participants.length < 2) {
    return data;
  }
  const byTitle = new Map<string, Idea[]>();
  for (const recipient of participants) {
    for (const idea of recipient.ideas) {
      const key = idea.title.trim().toLowerCase();
      const owned = {
        ...idea,
        assignees: getAssignees(idea, recipient.members),
      };
      byTitle.set(key, [...(byTitle.get(key) ?? []), owned]);
    }
  }
  const group: Recipient = createRecipient(
    name.trim() || participants.map((recipient) => recipient.name).join(' & '),
    participants[0].year,
    {
      members: [
        ...new Set(participants.flatMap((recipient) => recipient.members)),
      ],
      ideas: [...byTitle.values()].map((ideas) => ({
        ...mergeSameTitle(ideas),
        id: createId(),
      })),
    },
  );
  return {
    ...data,
    recipients: [
      ...data.recipients.filter(
        (recipient) => !recipientIds.includes(recipient.id),
      ),
      group,
    ],
  };
};

/** Splits a cost into cents that add up to the original exactly. */
const splitCents = (amount: number, parts: number): number[] => {
  const cents = Math.round(amount * 100);
  const base = Math.floor(cents / parts);
  return Array.from(
    { length: parts },
    (_, index) => (base + (index < cents - base * parts ? 1 : 0)) / 100,
  );
};

/**
 * Gives each member their own card again. A shared idea goes to everyone it was
 * for, at their share of the cost, so the year's total does not change.
 */
export const dismissGroup = (data: GiftData, groupId: string): GiftData => {
  const group = data.recipients.find((recipient) => recipient.id === groupId);
  if (!group) {
    return data;
  }
  const returned = new Map<string, Idea[]>(
    group.members.map((member) => [member, []]),
  );
  for (const idea of group.ideas) {
    const assignees = getAssignees(idea, group.members);
    const shares = splitCents(getCost(idea), assignees.length);
    assignees.forEach((member, index) => {
      returned.get(member)?.push({
        ...idea,
        id: createId(),
        assignees: null,
        ...(assignees.length > 1 && { qty: 1, price: shares[index] }),
      });
    });
  }

  const remaining = data.recipients.filter(
    (recipient) => recipient.id !== groupId,
  );
  const isOwnCard = (recipient: Recipient, member: string) =>
    recipient.year === group.year &&
    recipient.members.length === 1 &&
    recipient.members[0] === member;

  return {
    ...data,
    recipients: [
      ...remaining.map((recipient) => {
        const member = group.members.find((name) => isOwnCard(recipient, name));
        return member === undefined ? recipient : (
            {
              ...recipient,
              ideas: [...recipient.ideas, ...(returned.get(member) ?? [])],
            }
          );
      }),
      ...group.members
        .filter((member) => !remaining.some((r) => isOwnCard(r, member)))
        .map((member) =>
          createRecipient(member, group.year, {
            members: [member],
            ideas: returned.get(member) ?? [],
          }),
        ),
    ],
  };
};
