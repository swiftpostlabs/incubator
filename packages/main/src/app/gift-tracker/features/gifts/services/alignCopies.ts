import { DEFAULT_YEAR_BUDGET } from '../constants.ts';
import type { GiftData, Recipient } from '../types.ts';
import { isSameName } from '../utils/gifts.ts';

interface Copies {
  /** What both devices last agreed on, or null. */
  base: GiftData | null;
  local: GiftData;
  remote: GiftData;
}

interface Entry {
  id: string;
}

const withoutId = (entry: Entry): string =>
  JSON.stringify({ ...entry, id: '' });

const getNew = <TEntry extends Entry>(
  entries: TEntry[],
  ...known: Entry[][]
): TEntry[] => {
  const ids = new Set(known.flat().map(({ id }) => id));
  return entries.filter(({ id }) => !ids.has(id));
};

/** Gives an entry added here the id of an identical one added in Drive. */
const matchIdentical = <TEntry extends Entry>(
  base: TEntry[],
  local: TEntry[],
  remote: TEntry[],
): TEntry[] => {
  const unmatched = getNew(remote, base, local);
  const added = new Set(getNew(local, base, remote));
  return local.map((entry) => {
    const index =
      added.has(entry) ?
        unmatched.findIndex((other) => withoutId(other) === withoutId(entry))
      : -1;
    return index < 0 ? entry : (
        { ...entry, id: unmatched.splice(index, 1)[0].id }
      );
  });
};

const hasSameMembers = (a: Recipient, b: Recipient): boolean =>
  a.members.length === b.members.length &&
  a.members.every((name) => b.members.some((other) => isSameName(name, other)));

/** The local card under the id and the spelling of its match in Drive. */
const adoptCard = (local: Recipient, remote: Recipient): Recipient => {
  const respell = (name: string) =>
    remote.members.find((other) => isSameName(name, other)) ?? name;
  return {
    ...local,
    id: remote.id,
    name: isSameName(local.name, remote.name) ? remote.name : local.name,
    members: remote.members,
    ideas: local.ideas.map((idea) => ({
      ...idea,
      assignees: idea.assignees?.map(respell) ?? null,
    })),
  };
};

/**
 * Prepares two copies for merging. Ids are random, so a person or gift added on
 * both devices would otherwise appear twice: cards match by year and people, and
 * ideas and received gifts when they are identical. Names keep Drive's spelling.
 */
export const alignCopies = ({ base, local, remote }: Copies): Copies => {
  const before: GiftData = base ?? {
    recipients: [],
    budgets: {},
    manualYears: [],
    household: [],
    received: [],
  };

  const unmatched = getNew(
    remote.recipients,
    before.recipients,
    local.recipients,
  );
  const addedHere = new Set(
    getNew(local.recipients, before.recipients, remote.recipients),
  );
  const matchedCards: Recipient[] = [];
  const recipients = local.recipients.map((card) => {
    const index =
      addedHere.has(card) ?
        unmatched.findIndex(
          (other) => other.year === card.year && hasSameMembers(other, card),
        )
      : -1;
    if (index < 0) {
      return card;
    }
    const [match] = unmatched.splice(index, 1);
    matchedCards.push(match);
    return adoptCard(card, match);
  });
  // As if both had started from the same blank card.
  const baseCards = [
    ...before.recipients,
    ...matchedCards.map((card) => ({
      ...card,
      name: '',
      ideas: [],
      isArchived: false,
      targetBudget: 0,
    })),
  ];

  // A fresh device starts with the default, which nobody chose.
  const defaultBudgets = Object.fromEntries(
    Object.keys(local.budgets)
      .filter(
        (year) =>
          !(year in before.budgets) &&
          [local.budgets[year], remote.budgets[year]].includes(
            DEFAULT_YEAR_BUDGET,
          ) &&
          year in remote.budgets,
      )
      .map((year) => [year, DEFAULT_YEAR_BUDGET]),
  );

  return {
    base: {
      ...before,
      recipients: baseCards,
      budgets: { ...before.budgets, ...defaultBudgets },
    },
    local: {
      ...local,
      recipients: recipients.map((card) => {
        const match = remote.recipients.find(({ id }) => id === card.id);
        const known = baseCards.find(({ id }) => id === card.id);
        return match ?
            {
              ...card,
              ideas: matchIdentical(
                known?.ideas ?? [],
                card.ideas,
                match.ideas,
              ),
            }
          : card;
      }),
      household: local.household.map(
        (name) =>
          (!before.household.includes(name) &&
            remote.household.find((other) => isSameName(name, other))) ||
          name,
      ),
      received: matchIdentical(
        before.received,
        local.received,
        remote.received,
      ),
    },
    remote,
  };
};
