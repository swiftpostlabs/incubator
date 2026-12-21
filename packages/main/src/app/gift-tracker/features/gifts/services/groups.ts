import type { GiftData, Idea, Recipient } from '../types.ts';
import {
  applyIdeaChanges,
  getAssignees,
  getCost,
  isSameName,
  mapAssignees,
  roundCents,
} from '../utils/gifts.ts';
import { createRecipient } from './recipients.ts';

/** Parts of a shared idea are named after it, so any copy can be traced back. */
const PART_SEPARATOR = '~';
export const getSourceId = (ideaId: string): string =>
  ideaId.split(PART_SEPARATOR)[0];

const firstFilled = (texts: string[]): string =>
  texts.find((text) => text !== '') ?? '';

/** Copies of one idea share links and variants; each is kept once. */
const unionById = <TEntry extends { id: string }>(
  entries: TEntry[],
): TEntry[] =>
  entries.filter(
    ({ id }, index) => entries.findIndex((other) => other.id === id) === index,
  );

/**
 * The same idea on several cards: quantities add up, unit prices average out.
 * Their `selected` and `rejectionReason` must match, or the total spent changes.
 */
const mergeSameIdea = (ideas: Idea[]): Idea => {
  const [first] = ideas;
  if (ideas.length === 1) {
    return first;
  }
  const qty = ideas.reduce((sum, idea) => sum + idea.qty, 0);
  // Through applyIdeaChanges, so a chosen variant gets the sums too.
  return applyIdeaChanges(first, {
    qty,
    price:
      qty > 0 ?
        roundCents(
          ideas.reduce((sum, idea) => sum + idea.price * idea.qty, 0) / qty,
        )
      : 0,
    // Each copy's delivery was paid once; together they cost the sum.
    deliveryCost: roundCents(
      ideas.reduce((sum, idea) => sum + idea.deliveryCost, 0),
    ),
    deliveryId: firstFilled(ideas.map((idea) => idea.deliveryId)),
    assignees: [...new Set(ideas.flatMap((idea) => idea.assignees ?? []))],
    appreciation: Math.max(...ideas.map((idea) => idea.appreciation)),
    links: unionById(ideas.flatMap((idea) => idea.links)),
    variants: unionById(ideas.flatMap((idea) => idea.variants)),
    chosenVariant: firstFilled(ideas.map((idea) => idea.chosenVariant)),
    boughtDate: firstFilled(ideas.map((idea) => idea.boughtDate)),
    deliveryDate: firstFilled(ideas.map((idea) => idea.deliveryDate)),
    notes: [...new Set(ideas.map((idea) => idea.notes).filter(Boolean))].join(
      '; ',
    ),
  });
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
  const sameIdeas = new Map<string, Idea[]>();
  for (const recipient of participants) {
    for (const idea of recipient.ideas) {
      const key = JSON.stringify([
        idea.title.trim().toLowerCase(),
        idea.selected,
        idea.rejectionReason,
      ]);
      const owned = mapAssignees(idea, (assignees) =>
        getAssignees({ assignees }, recipient.members),
      );
      sameIdeas.set(key, [...(sameIdeas.get(key) ?? []), owned]);
    }
  }
  const limits = participants.map((recipient) => recipient.targetBudget);
  const group: Recipient = createRecipient(
    name.trim() || participants.map((recipient) => recipient.name).join(' & '),
    participants[0].year,
    {
      members: [
        ...new Set(participants.flatMap((recipient) => recipient.members)),
      ],
      // Ideas keep their ids, so that a merge recognises them on another device.
      ideas: [...sameIdeas.values()].map(mergeSameIdea),
      // Someone without a limit leaves the group without one.
      targetBudget:
        limits.includes(0) ? 0 : limits.reduce((sum, limit) => sum + limit, 0),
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
      returned.get(member)?.push(
        applyIdeaChanges(
          mapAssignees(idea, () => null),
          {
            ...(assignees.length > 1 && {
              id: `${idea.id}${PART_SEPARATOR}${member}`,
              qty: 1,
              // Each share holds its part of the delivery too.
              price: shares[index],
              deliveryCost: 0,
              deliveryId: '',
            }),
          },
        ),
      );
    });
  }

  const remaining = data.recipients.filter(
    (recipient) => recipient.id !== groupId,
  );
  // One card each, so a person with two does not get the ideas twice.
  const findOwnCard = (member: string) =>
    remaining.find(
      ({ year, members }) =>
        year === group.year &&
        members.length === 1 &&
        isSameName(members[0], member),
    );

  return {
    ...data,
    recipients: [
      ...remaining.map((recipient) => {
        const member = group.members.find(
          (name) => findOwnCard(name) === recipient,
        );
        return member === undefined ? recipient : (
            {
              ...recipient,
              ideas: [...recipient.ideas, ...(returned.get(member) ?? [])],
            }
          );
      }),
      ...group.members
        .filter((member) => findOwnCard(member) === undefined)
        .map((member) =>
          createRecipient(member, group.year, {
            members: [member],
            ideas: returned.get(member) ?? [],
          }),
        ),
    ],
  };
};
