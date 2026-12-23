import type { GiftData, Item, Recipient, StoredGiftData } from '../types.ts';
import { isSameName, mapAssignees, withChosenVariant } from '../utils/gifts.ts';
import { getSourceId } from './groups.ts';
import { emptyStoredData, resolveGiftData, storeGiftData } from './pool.ts';

interface Copies<TData> {
  /** What both devices last agreed on, or null. */
  base: TData | null;
  local: TData;
  remote: TData;
}

/** Cards of the same people, grouped differently on each side. */
type Regrouped = Record<string, { cards: Recipient[] }>;

interface Entry {
  id: string;
}

/**
 * Ids are random, also those of the links and variants inside an entry, and
 * of the item an option shows.
 */
const withoutId = (entry: Entry): string =>
  JSON.stringify(entry, (key, value: unknown) =>
    key === 'id' || key === 'itemId' ? undefined : value,
  );

const getNew = <TEntry extends Entry>(
  entries: TEntry[],
  ...known: Entry[][]
): TEntry[] => {
  const ids = new Set(known.flat().map(({ id }) => id));
  return entries.filter(({ id }) => !ids.has(id));
};

/** Replaces an entry added here with an identical one added in Drive. */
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
    return index < 0 ? entry : unmatched.splice(index, 1)[0];
  });
};

const findSameName = (names: string[], name: string): string =>
  names.find((other) => isSameName(name, other)) ?? name;

/** The people on a card and its year, however the names are written. */
export const getPeopleKey = ({
  year,
  members,
}: Pick<Recipient, 'year' | 'members'>): string =>
  JSON.stringify([
    year,
    ...members.map((name) => name.trim().toLowerCase()).sort(),
  ]);

/** The local card under the id and the spelling of its match in Drive. */
const adoptCard = (local: Recipient, remote: Recipient): Recipient => ({
  ...local,
  id: remote.id,
  name: isSameName(local.name, remote.name) ? remote.name : local.name,
  members: remote.members,
  ideas: local.ideas.map((idea) =>
    mapAssignees(
      idea,
      (assignees) =>
        assignees?.map((name) => findSameName(remote.members, name)) ?? null,
    ),
  ),
});

/**
 * Ids are random, so what both devices added separately would appear twice. Cards
 * match by year and people; ideas and received gifts when they are identical.
 * Names keep Drive's spelling.
 */
const align = ({ base, local, remote }: Copies<GiftData>) => {
  const before: GiftData = base ?? resolveGiftData(emptyStoredData());

  const unmatched = getNew(
    remote.recipients,
    before.recipients,
    local.recipients,
  );
  const addedHere = new Set(
    getNew(local.recipients, before.recipients, remote.recipients),
  );
  const matchedCards: Recipient[] = [];
  const cards = local.recipients.map((card) => {
    const index =
      addedHere.has(card) ?
        unmatched.findIndex(
          (other) => getPeopleKey(other) === getPeopleKey(card),
        )
      : -1;
    if (index < 0) {
      return card;
    }
    const [match] = unmatched.splice(index, 1);
    matchedCards.push(match);
    return adoptCard(card, match);
  });

  const remoteCards = new Map(remote.recipients.map((card) => [card.id, card]));
  const localCards = new Map(cards.map((card) => [card.id, card]));
  const oldIdeas = before.recipients.flatMap(({ ideas }) => ideas);
  const baseCards = [
    ...before.recipients,
    // As if both had started from the same blank card.
    ...matchedCards.map((card) => ({
      ...card,
      name: '',
      ideas: [],
      isArchived: false,
      targetBudget: 0,
    })),
  ].map((card) => {
    const onBoth = (id: string) =>
      [localCards, remoteCards].every((side) =>
        side.get(card.id)?.ideas.some((idea) => idea.id === id),
      );
    // Both moved these here from other cards, by the same grouping.
    const moved = getNew(oldIdeas, card.ideas).filter(({ id }) => onBoth(id));
    return { ...card, ideas: [...card.ideas, ...moved] };
  });

  const respellNew = (name: string) =>
    before.household.includes(name) ?
      name
    : findSameName(remote.household, name);
  return {
    base: {
      ...before,
      recipients: baseCards,
    },
    local: {
      ...local,
      recipients: cards.map((card) => {
        const match = remoteCards.get(card.id);
        const known = baseCards.find(({ id }) => id === card.id);
        return match === undefined ? card : (
            {
              ...card,
              ideas: matchIdentical(
                known?.ideas ?? [],
                card.ideas,
                match.ideas,
              ),
            }
          );
      }),
      household: local.household.map(respellNew),
      received: matchIdentical(
        before.received,
        local.received.map((gift) => ({
          ...gift,
          receivers: gift.receivers.map(respellNew),
        })),
        remote.received,
      ),
    },
    remote,
  };
};

/** Cards that share a person or a gift, directly or through other cards. */
const getClusters = (cards: Recipient[]): Set<Recipient>[] => {
  const clusters: { links: Set<string>; cards: Set<Recipient> }[] = [];
  for (const card of cards) {
    const links = new Set([
      ...card.members.map((name) =>
        JSON.stringify([card.year, name.trim().toLowerCase()]),
      ),
      ...card.ideas.map(({ id }) => getSourceId(id)),
    ]);
    const cluster = { links, cards: new Set([card]) };
    for (const other of [...clusters]) {
      if ([...links].some((link) => other.links.has(link))) {
        clusters.splice(clusters.indexOf(other), 1);
        cluster.links = new Set([...cluster.links, ...other.links]);
        cluster.cards = new Set([...other.cards, ...cluster.cards]);
      }
    }
    clusters.push(cluster);
  }
  return clusters.map((cluster) => cluster.cards);
};

/** True when a person or a gift sits on a different card on each side. */
const isRegrouped = (here: Recipient[], there: Recipient[]): boolean => {
  const [keysHere, keysThere] = [here, there].map(
    (cards) => new Set(cards.map(getPeopleKey)),
  );
  return here.some((card) =>
    there.some((other) => {
      const [key, otherKey] = [card, other].map(getPeopleKey);
      // Split and grouped again, the same people get a new card.
      if (card.id === other.id && key === otherKey) {
        return false;
      }
      const sharesPeople =
        !keysThere.has(key) &&
        !keysHere.has(otherKey) &&
        card.year === other.year &&
        card.members.some((name) =>
          other.members.some((member) => isSameName(name, member)),
        );
      const sources = new Set(card.ideas.map(({ id }) => getSourceId(id)));
      return (
        sharesPeople ||
        other.ideas.some(({ id }) => sources.has(getSourceId(id)))
      );
    }),
  );
};

/**
 * Forming or dismissing a group moves gifts between cards. Merged card by card
 * with other changes to the same people, gifts would count twice, so such cards
 * are set apart and kept from one side only.
 */
const separateRegrouped = ({
  base,
  local,
  remote,
}: Record<'base' | 'local' | 'remote', GiftData>) => {
  const sides = [base, local, remote];
  const apart = new Set<Recipient>();
  const regrouped: Regrouped[] = [{}, {}, {}];
  for (const cluster of getClusters(
    sides.flatMap(({ recipients }) => recipients),
  )) {
    const [before, here, there] = sides.map(({ recipients }) =>
      recipients
        .filter((card) => cluster.has(card))
        .sort((a, b) => a.id.localeCompare(b.id)),
    );
    const haveBothChanged = [here, there].every(
      (cards) => JSON.stringify(cards) !== JSON.stringify(before),
    );
    if (haveBothChanged && isRegrouped(here, there)) {
      const key = [...cluster].map(getPeopleKey).sort()[0];
      [before, here, there].forEach((cards, index) => {
        regrouped[index][key] = { cards };
        cards.forEach((card) => apart.add(card));
      });
    }
  }
  const [newBase, newLocal, newRemote] = sides.map((data, index) => ({
    ...data,
    recipients: data.recipients.filter((card) => !apart.has(card)),
    regrouped: regrouped[index],
  }));
  return { base: newBase, local: newLocal, remote: newRemote };
};

/** An option added on one device reopens a card marked as done on the other. */
const reopenCard = (
  card: Recipient,
  { base, local, remote }: Record<'base' | 'local' | 'remote', GiftData>,
): Recipient => {
  const [before, here, there] = [base, local, remote].map(({ recipients }) =>
    recipients.find(({ id }) => id === card.id),
  );
  if (!card.isArchived || before?.isArchived || !here || !there) {
    return card;
  }
  const open = here.isArchived ? there : here;
  return (
      !open.isArchived && getNew(open.ideas, before?.ideas ?? []).length > 0
    ) ?
      { ...card, isArchived: false }
    : card;
};

/** How the changes of two devices are merged; see the README of google-drive-sync. */
export const giftMergeRules = {
  linked: [
    // Picked on one device and rejected on the other is one decision, not two.
    ['selected', 'rejectionReason'],
    // The year follows from the date.
    ['date', 'year'],
    // The cost is the picked delivery's.
    ['deliveryId', 'deliveryCost'],
  ],
  // Each is one choice: two different answers must not add up to a third.
  whole: ['members', 'assignees', 'receivers', 'givers', 'cards', 'labels'],
  // The copies are merged as the app shows them, option by option, so a
  // conflict names an option's field; the result is saved back into items
  // and links.
  prepare: (copies: Copies<StoredGiftData>) => {
    const resolved = {
      base: copies.base && resolveGiftData(copies.base),
      local: resolveGiftData(copies.local),
      remote: resolveGiftData(copies.remote),
    };
    const aligned = align(resolved);
    const { base, local, remote } = separateRegrouped(aligned);
    // Items reach the merge through the options that show them.
    const withoutItems = ({ items: _items, ...data }: GiftData) => data;
    return {
      base: withoutItems(base),
      local: withoutItems(local),
      remote: withoutItems(remote),
      finish: (merged: unknown): StoredGiftData => {
        // Merging keeps the shape that went in.
        const { regrouped, ...data } = merged as Omit<GiftData, 'items'> & {
          regrouped: Regrouped;
        };
        const view: GiftData = {
          ...data,
          items: mergeItems(copies),
          recipients: [
            ...data.recipients.map((card) => {
              const reopened = reopenCard(card, aligned);
              // The chosen variant and its price may come from different devices.
              return {
                ...reopened,
                ideas: reopened.ideas.map(withChosenVariant),
              };
            }),
            ...Object.values(regrouped).flatMap(({ cards }) => cards),
          ],
        };
        return dropUnsharedOrphans(storeGiftData(copies.local, view), copies);
      },
    };
  },
};

const isSameValue = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Every item either side has, each field from the side that changed it, so a
 * merge or an edit made on the items page on one device reaches the other.
 * When both changed a field, this device's stays; changes that came through
 * an option are merged with the options and follow in `finish`. "Not the same
 * gift" marks only ever add up.
 */
const mergeItems = ({ base, local, remote }: Copies<StoredGiftData>) => {
  const baseItems = new Map((base?.items ?? []).map((item) => [item.id, item]));
  const remoteItems = new Map(remote.items.map((item) => [item.id, item]));
  const merged = local.items.map((item): Item => {
    const there = remoteItems.get(item.id);
    if (!there) {
      return item;
    }
    const before = baseItems.get(item.id);
    const next: Item = { ...item };
    if (before) {
      for (const key of Object.keys(item) as (keyof Item)[]) {
        if (isSameValue(item[key], before[key])) {
          Object.assign(next, { [key]: there[key] });
        }
      }
    }
    next.distinctFrom = [
      ...new Set([...item.distinctFrom, ...there.distinctFrom]),
    ];
    return next;
  });
  const known = new Set(local.items.map(({ id }) => id));
  return [...merged, ...remote.items.filter(({ id }) => !known.has(id))];
};

/**
 * An item only this device added, that no card links any more, was replaced by
 * the same option added in Drive: it never reached the pool both share.
 */
const dropUnsharedOrphans = (
  data: StoredGiftData,
  { base, remote }: Copies<StoredGiftData>,
): StoredGiftData => {
  const shared = new Set(
    [...(base?.items ?? []), ...remote.items].map(({ id }) => id),
  );
  const linked = new Set(
    data.recipients.flatMap(({ links }) => links.map(({ itemId }) => itemId)),
  );
  return {
    ...data,
    items: data.items.filter(({ id }) => linked.has(id) || shared.has(id)),
  };
};
