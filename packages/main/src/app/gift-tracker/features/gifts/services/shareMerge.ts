import { mergeData } from '../../../../../features/google-drive-sync/services/mergeData.ts';
import type {
  MergeAnswers,
  MergeConflict,
} from '../../../../../features/google-drive-sync/types.ts';
import {
  IdeaSchema,
  VariantSchema,
  describingFieldKeys,
  sharedFieldKeys,
} from '../types.ts';
import type {
  Delivery,
  GiftData,
  Idea,
  IdeaLink,
  Recipient,
  StoredGiftData,
  Variant,
} from '../types.ts';
import { getPeopleKey, giftMergeRules } from './mergeRules.ts';
import { newItemId, resolveGiftData, storeGiftData } from './pool.ts';
import {
  expandId,
  getPickable,
  sharedCardId,
  stampOf,
  versionOf,
} from './shareLink.ts';
import type { KnownVersions, SharedCard, SharedOption } from './shareLink.ts';
import { addTheme, themeKey } from './themes.ts';

/**
 * Finds the entry of a name on this side, each at most once, or else gives an
 * id that follows from the name. Every reading of a link then agrees on it: a
 * random one would make the same variant look new each time, and bring back
 * one deleted here.
 */
const matchByName = <TEntry extends { id: string }>(
  known: TEntry[],
  getName: (entry: TEntry) => string,
  seed: string,
) => {
  const left = [...known];
  const seen: string[] = [];
  return (name: string): { id: string; entry?: TEntry } => {
    const index = left.findIndex((entry) => getName(entry) === name);
    if (index >= 0) {
      const [entry] = left.splice(index, 1);
      return { id: entry.id, entry };
    }
    seen.push(name);
    const count = seen.filter((other) => other === name).length;
    return { id: `s~${stampOf(JSON.stringify([seed, name, count]))}` };
  };
};

const toLinks = (
  shared: string[] | undefined,
  known: IdeaLink[],
  seed: string,
) => {
  const match = matchByName(known, ({ url }) => url, `${seed}|link`);
  return (shared ?? []).map((url): IdeaLink => {
    const { id, entry } = match(url);
    return { id, label: entry?.label ?? '', url };
  });
};

const toDeliveries = (
  shared: [string, number][] | undefined,
  known: Delivery[],
  seed: string,
) => {
  const match = matchByName(known, ({ label }) => label, `${seed}|delivery`);
  return (shared ?? []).map(
    ([label, amount]): Delivery => ({ id: match(label).id, label, amount }),
  );
};

const pickKeys = (idea: Idea, keys: readonly (keyof Idea)[]) =>
  Object.fromEntries(keys.map((key) => [key, idea[key]]));

/** Where an option's names are looked up on this side. */
interface Names {
  /** The option itself, when its card is here with it. */
  before: Idea | undefined;
  /** An option of the link showing the same item, with the item's ids. */
  sameItem: Idea | undefined;
  itemId: string;
  seed: string;
}

/**
 * Variants by name, keeping this side's ids and per-card fields; a new one
 * starts like the option, as on a card.
 */
const toVariants = (option: SharedOption, idea: Idea, names: Names) => {
  const known = names.before ?? names.sameItem;
  const match = matchByName(
    known?.variants ?? [],
    ({ title }) => title,
    `${names.seed}|variant`,
  );
  return (option.v ?? []).map((variant): Variant => {
    const { id, entry } = match(variant.t);
    return VariantSchema.parse({
      ...pickKeys(idea, describingFieldKeys),
      // What another card noted about its variant is not this card's.
      ...(names.before && entry),
      id,
      title: variant.t,
      price: variant.$ ?? 0,
      category: variant.c ?? 'NONE',
      notes: variant.m ?? '',
      links: toLinks(variant.l, entry?.links ?? [], id),
      deliveries: toDeliveries(variant.d, entry?.deliveries ?? [], id),
    });
  });
};

/** Finds the item and the names each option of a link goes by here. */
const getNaming = (data: GiftData, cards: SharedCard[]) => {
  const options = cards.flatMap((shared) => {
    const cardId = sharedCardId(shared);
    const known = data.recipients.find(({ id }) => id === cardId);
    return shared.o.map((option) => {
      const id = expandId(option.i);
      return {
        id,
        cardId,
        group: option.j,
        before: known?.ideas.find((idea) => idea.id === id),
      };
    });
  });
  const items = new Map(data.items.map((item) => [item.id, item]));
  return (ideaId: string): Names => {
    const own = options.find(({ id }) => id === ideaId);
    const group = options.filter(
      ({ id, group: name }) =>
        id === ideaId || (name !== undefined && name === own?.group),
    );
    const sameItem = group.find(({ before }) => before)?.before;
    const [first] = group;
    return {
      before: own?.before,
      sameItem,
      itemId:
        own?.before?.itemId ??
        sameItem?.itemId ??
        // The id saving gives the first of them, so the others join it.
        (group.length > 1 ? newItemId(items, first.cardId, first.id) : ''),
      seed: group.map(({ id }) => id).sort()[0] ?? ideaId,
    };
  };
};

/**
 * The link's cards as this side shows them, with the themes they name added.
 * Where this side has the card, entries of the same names keep their ids, and
 * what the link left out as personal stays as it is here, or is blank on the
 * cards of `blankPersonal`.
 */
export const fromSharedCards = (
  data: GiftData,
  cards: SharedCard[],
  blankPersonal: ReadonlySet<string> = new Set(),
): { data: GiftData; cards: Recipient[] } => {
  let next = data;
  const themeIdOf = (name: string | undefined) => {
    if (name === undefined) {
      return '';
    }
    const added = addTheme(next, name, `s~${stampOf(themeKey(name))}`);
    next = added.data;
    return added.themeId;
  };
  const getNames = getNaming(data, cards);

  const toIdea = (
    option: SharedOption,
    isPersonal: boolean,
    isBlank: boolean,
  ): Idea => {
    const id = expandId(option.i);
    const names = getNames(id);
    const { before, sameItem, seed } = names;
    const known = before ?? sameItem;
    const own = isBlank ? undefined : before;
    const idea = IdeaSchema.parse({
      id,
      itemId: names.itemId,
      title: option.t,
      price: option.$ ?? 0,
      qty: option.q ?? 1,
      likelihood: option.k ?? 5,
      selected: option.s === 1,
      category: option.c ?? 'NONE',
      isResearched: option.r === 1,
      themeId: themeIdOf(option.h),
      labels: option.b ?? [],
      notes: option.m ?? '',
      links: toLinks(option.l, known?.links ?? [], seed),
      deliveries: toDeliveries(option.d, known?.deliveries ?? [], seed),
      deliveryCost: option.f ?? 0,
      appreciation: option.a ?? 0,
      rejectionReason: option.x ?? '',
      ...(isPersonal ?
        {
          personNotes: option.pn ?? '',
          boughtDate: option.bd ?? '',
          deliveryDate: option.gd ?? '',
          assignees: option.as ?? null,
        }
      : {
          personNotes: own?.personNotes ?? '',
          boughtDate: own?.boughtDate ?? '',
          deliveryDate: own?.deliveryDate ?? '',
          assignees: own?.assignees ?? null,
        }),
    });
    const variants = toVariants(option, idea, names);
    const chosen = option.w === undefined ? undefined : variants[option.w];
    const delivery =
      option.e === undefined ?
        undefined
      : getPickable(idea.deliveries, chosen)[option.e];
    const shown: Idea = {
      ...idea,
      deliveryId: delivery?.id ?? '',
      chosenVariant: chosen?.id ?? '',
    };
    return {
      ...shown,
      // The option shows its chosen variant, so that variant takes the
      // option's values, as the card had them.
      variants: variants.map((variant) =>
        variant === chosen ?
          { ...variant, ...pickKeys(shown, sharedFieldKeys) }
        : variant,
      ),
    };
  };

  const shown = cards.map((shared): Recipient => {
    const id = sharedCardId(shared);
    const known = data.recipients.find((card) => card.id === id);
    const isPersonal = shared.x === 1;
    const isBlank = blankPersonal.has(id);
    const own = isBlank ? undefined : known;
    return {
      id,
      name: shared.n,
      members: shared.p.length > 0 ? shared.p : [shared.n],
      year: shared.y,
      ideas: shared.o.map((option) => toIdea(option, isPersonal, isBlank)),
      isArchived: known?.isArchived ?? false,
      isResearched: shared.r === 1,
      notes: isPersonal ? (shared.m ?? '') : (own?.notes ?? ''),
      targetBudget: isPersonal ? (shared.g ?? 0) : (own?.targetBudget ?? 0),
    };
  });
  return { data: next, cards: shown };
};

/** This side's card for the same people and year, made apart from the link's. */
export const findTwin = (data: GiftData, shared: SharedCard) => {
  const id = sharedCardId(shared);
  if (data.recipients.some((card) => card.id === id)) {
    return undefined;
  }
  const key = getPeopleKey({ year: shared.y, members: shared.p });
  return data.recipients.find((card) => getPeopleKey(card) === key);
};

/** Options in this side's order, then the new ones. */
const inOrder = (ideas: Idea[], known: Idea[]) => [
  ...known.flatMap(({ id }) => ideas.find((idea) => idea.id === id) ?? []),
  ...ideas.filter(({ id }) => !known.some((idea) => idea.id === id)),
];

/** The newest version of a link's card that both sides know. */
const findAgreed = (shared: SharedCard, known: SharedCard[]) =>
  (shared.b ?? [])
    .map((stamp) => known.find((version) => versionOf(version) === stamp))
    .find((version) => version !== undefined);

export type SharedMerge =
  | { kind: 'merged'; data: StoredGiftData }
  | { kind: 'conflict'; conflicts: MergeConflict[] };

interface MergeOptions {
  stored: StoredGiftData;
  cards: SharedCard[];
  versions?: KnownVersions;
  answers?: MergeAnswers;
}

/**
 * Merges a link's cards into this side's data, as Drive merges two devices:
 * what changed on one side only is taken, and what both changed differently is
 * a conflict for `answers`. Each card is compared with the newest version both
 * sides know. Without one, nothing counts as deleted and every difference is a
 * conflict. A card this side lacks is added, or joins the one it has for the
 * same people and year.
 */
export const mergeSharedCards = ({
  stored,
  cards,
  versions = {},
  answers = {},
}: MergeOptions): SharedMerge => {
  const view = resolveGiftData(stored);
  const linked = new Map(cards.map((shared) => [sharedCardId(shared), shared]));
  // Left out of both copies compared, a twin counts as added here, and the
  // merge rules join it to the link's card.
  const twins = new Set(cards.map((shared) => findTwin(view, shared)?.id));
  const others = view.recipients.filter(({ id }) => !twins.has(id));

  /** Options a partial link left out are the same on every side. */
  const complete = (card: Recipient): Recipient => {
    const known = others.find(({ id }) => id === card.id)?.ideas ?? [];
    const shared = linked.get(card.id);
    if (shared?.z !== 1) {
      return { ...card, ideas: inOrder(card.ideas, known) };
    }
    const sent = new Set(shared.o.map(({ i }) => expandId(i)));
    return {
      ...card,
      ideas: inOrder(
        [
          ...card.ideas.filter(({ id }) => sent.has(id)),
          ...known.filter(({ id }) => !sent.has(id)),
        ],
        known,
      ),
    };
  };

  const incoming = fromSharedCards(view, cards);
  const theirs = new Map(
    incoming.cards.map((card) => [card.id, complete(card)]),
  );
  const remote = storeGiftData(stored, {
    ...incoming.data,
    recipients: [
      ...others.map((card) => theirs.get(card.id) ?? card),
      ...[...theirs.values()].filter(
        ({ id }) => !others.some((card) => card.id === id),
      ),
    ],
  });

  const agreed = cards.flatMap((shared) => {
    const version = findAgreed(shared, versions[sharedCardId(shared)] ?? []);
    return version ? [version] : [];
  });
  // Left out then and sent now: the other side wrote it over nothing.
  const newlyPersonal = agreed
    .filter(({ x }) => x !== 1)
    .map(sharedCardId)
    .filter((id) => linked.get(id)?.x === 1);
  const before = fromSharedCards(view, agreed, new Set(newlyPersonal));
  const started = new Map(
    before.cards.map((card) => [card.id, complete(card)]),
  );
  const baseStored = storeGiftData(stored, {
    ...before.data,
    recipients: others.flatMap((card) =>
      linked.has(card.id) ? (started.get(card.id) ?? []) : [card],
    ),
  });
  // Items are compared field by field too. One whose option has no agreed
  // version must not look unchanged here, or the link's would win unasked.
  const agreedIdeas = new Set(
    [...started.values()].flatMap(({ ideas }) => ideas.map(({ id }) => id)),
  );
  const unknownItems = new Set(
    [...theirs.values()].flatMap(({ ideas }) =>
      ideas
        .filter(({ id }) => !agreedIdeas.has(id))
        .map(({ itemId }) => itemId),
    ),
  );
  const base = {
    ...baseStored,
    items: baseStored.items.filter(({ id }) => !unknownItems.has(id)),
  };

  const { finish, ...copies } = giftMergeRules.prepare({
    base,
    local: stored,
    remote,
  });
  const { data, conflicts } = mergeData({
    ...copies,
    linked: giftMergeRules.linked,
    whole: giftMergeRules.whole,
    answers,
  });
  return conflicts.length > 0 ?
      { kind: 'conflict', conflicts }
    : { kind: 'merged', data: finish(data) };
};
