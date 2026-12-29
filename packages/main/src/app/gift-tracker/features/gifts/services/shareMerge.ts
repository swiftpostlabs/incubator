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
  nameOfId,
  sharedCardId,
  stampOf,
  toLinkedId,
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
    return { id: toLinkedId(stampOf(JSON.stringify([seed, name, count]))) };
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

/** Whether personal details are the link's, this side's, or blank. */
type Personal = 'link' | 'mine' | 'blank';

/** An option's or a variant's personal fields, from where they are taken. */
const getPersonal = (
  shared: Pick<SharedOption, 'bd' | 'gd' | 'as'>,
  own: Variant | undefined,
  personal: Personal,
) =>
  personal === 'link' ?
    {
      boughtDate: shared.bd ?? '',
      deliveryDate: shared.gd ?? '',
      assignees: shared.as ?? null,
    }
  : personal === 'mine' && own ?
    {
      boughtDate: own.boughtDate,
      deliveryDate: own.deliveryDate,
      assignees: own.assignees,
    }
  : { boughtDate: '', deliveryDate: '', assignees: null };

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
 * Variants by the name of their id, or by title in a link that lacks it,
 * keeping this side's ids. What the link does not say about a variant is
 * this side's; a new one then starts like the option, as on a card.
 */
const toVariants = (
  option: SharedOption,
  idea: Idea,
  names: Names,
  personal: Personal,
) => {
  const known = (names.before ?? names.sameItem)?.variants ?? [];
  const shared = option.v ?? [];
  const byId = shared.map(({ i }) =>
    known.find(({ id }) => i !== undefined && nameOfId(id) === i),
  );
  const matchTitle = matchByName(
    known.filter((entry) => !byId.includes(entry)),
    ({ title }) => title,
    `${names.seed}|variant`,
  );
  return shared.map((variant, index): Variant => {
    const matched = byId[index];
    const { id, entry } =
      matched ? { id: matched.id, entry: matched } : matchTitle(variant.t);
    // What another card noted about its variant is not this card's.
    const own = names.before && entry;
    const deliveries = toDeliveries(variant.d, entry?.deliveries ?? [], id);
    const parsed = VariantSchema.parse({
      ...pickKeys(idea, describingFieldKeys),
      ...own,
      id: entry || variant.i === undefined ? id : toLinkedId(variant.i),
      title: variant.t,
      price: variant.$ ?? 0,
      category: variant.c ?? 'NONE',
      notes: variant.m ?? '',
      links: toLinks(variant.l, entry?.links ?? [], id),
      deliveries,
    });
    if (option.vf !== 1) {
      return parsed;
    }
    const pickable = getPickable(idea.deliveries, parsed);
    return {
      ...parsed,
      qty: variant.q ?? 1,
      likelihood: variant.k ?? 5,
      isResearched: variant.r === 1,
      appreciation: variant.a ?? 0,
      rejectionReason: variant.x ?? '',
      deliveryId: pickable[variant.e ?? -1]?.id ?? '',
      deliveryCost: variant.f ?? 0,
      ...getPersonal(variant, own, personal),
    };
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
 * what the link left out as personal stays as it is here. `getSource` can
 * say otherwise, for an option, or for the card when it gets none.
 */
export const fromSharedCards = (
  data: GiftData,
  cards: SharedCard[],
  getSource: (shared: SharedCard, optionId?: string) => Personal = ({ x }) =>
    x === 1 ? 'link' : 'mine',
): { data: GiftData; cards: Recipient[] } => {
  let next = data;
  const themeIdOf = (name: string | undefined) => {
    if (name === undefined) {
      return '';
    }
    const added = addTheme(next, name, toLinkedId(stampOf(themeKey(name))));
    next = added.data;
    return added.themeId;
  };
  const getNames = getNaming(data, cards);

  const toIdea = (option: SharedOption, personal: Personal): Idea => {
    const id = expandId(option.i);
    const names = getNames(id);
    const { before, sameItem, seed } = names;
    const known = before ?? sameItem;
    const own = personal === 'mine' ? before : undefined;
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
      personNotes:
        personal === 'link' ? (option.pn ?? '') : (own?.personNotes ?? ''),
      ...getPersonal(option, own, personal),
    });
    const variants = toVariants(option, idea, names, personal);
    const chosen = option.w === undefined ? undefined : variants[option.w];
    const delivery =
      option.e === undefined ?
        undefined
      : getPickable(idea.deliveries, chosen)[option.e];
    const shown: Idea = {
      ...idea,
      deliveryId: delivery?.id ?? '',
      chosenVariant: chosen?.id ?? '',
      // Another variant chosen there: the dates here of the one before are
      // not its own.
      ...(personal === 'mine' &&
        chosen &&
        getPersonal(
          option,
          before?.variants.find(({ id: known }) => known === chosen.id),
          personal,
        )),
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
    const personal = getSource(shared);
    const own = personal === 'mine' ? known : undefined;
    return {
      id,
      name: shared.n,
      members: shared.p.length > 0 ? shared.p : [shared.n],
      year: shared.y,
      ideas: shared.o.map((option) =>
        toIdea(option, getSource(shared, option.i)),
      ),
      isArchived: known?.isArchived ?? false,
      isResearched: shared.r === 1,
      notes: personal === 'link' ? (shared.m ?? '') : (own?.notes ?? ''),
      targetBudget:
        personal === 'link' ? (shared.g ?? 0) : (own?.targetBudget ?? 0),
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

/** Entries in this side's order, then the new ones. */
const inOrder = <TEntry extends { id: string }>(
  entries: TEntry[],
  known: TEntry[],
) => [
  ...known.flatMap(({ id }) => entries.find((entry) => entry.id === id) ?? []),
  ...entries.filter(({ id }) => !known.some((entry) => entry.id === id)),
];

/** The entries, where what a partial link left out is this side's. */
const withLeftOut = <TEntry extends { id: string }>(
  entries: TEntry[],
  known: TEntry[],
  sent: { id: string }[],
  isPartial: boolean,
) => {
  const isSent = ({ id }: TEntry) => sent.some((entry) => entry.id === id);
  return inOrder(
    isPartial ?
      [...entries.filter(isSent), ...known.filter((entry) => !isSent(entry))]
    : entries,
    known,
  );
};

interface Agreed {
  card: SharedCard;
  /** Options whose version held the personal details. */
  personal: Set<string>;
}

/** An option without the variants another copy of it left out. */
const limitVariants = (option: SharedOption, to: SharedOption) => {
  if (to.u !== 1 || option.v === undefined) {
    return option;
  }
  const chosen = option.v[option.w ?? -1];
  const variants = option.v.filter(({ i }) =>
    to.v?.some((variant) => variant.i === i),
  );
  const index = variants.indexOf(chosen);
  return { ...option, v: variants, w: index < 0 ? undefined : index };
};

/**
 * The copy both sides started from: of each option, the newest version both
 * know that holds it. Gifts may have been sent one by one, so no single
 * version need hold them all. A whole card ends the search: an option it
 * lacks was gone by then.
 *
 * A link opened again, or after a newer one, is itself a copy this side
 * started from. It then changes nothing: what differs was changed since.
 */
const findAgreed = (shared: SharedCard, known: SharedCard[]): Agreed | null => {
  const stamp = versionOf(shared);
  const later = known.filter(
    (version) =>
      versionOf(version) === stamp || (version.b ?? []).includes(stamp),
  );
  const versions = (shared.b ?? []).flatMap(
    (name) => known.find((version) => versionOf(version) === name) ?? [],
  );
  const newest = later.length > 0 ? shared : versions[0];
  if (newest === undefined) {
    return null;
  }
  const options = new Map<string, SharedOption>();
  const personal = new Set<string>();
  const add = (option: SharedOption, { x }: SharedCard) => {
    if (!options.has(option.i)) {
      options.set(option.i, option);
      if (x === 1) {
        personal.add(option.i);
      }
    }
  };
  for (const option of shared.o) {
    const taken = later.flatMap(
      ({ o }) => o.find(({ i }) => i === option.i) ?? [],
    );
    const whole = taken.find(({ u }) => u !== 1) ?? taken[0];
    if (whole) {
      add(limitVariants(option, whole), shared);
    } else if (later.some(({ z }) => z !== 1)) {
      // Gone from a later whole card: this link does not bring it back.
      add(option, shared);
    }
  }
  const isInLink = ({ i }: SharedOption) => shared.o.some((o) => o.i === i);
  const isLater = ({ i }: SharedOption) =>
    later.some(({ o, z }) => z !== 1 || o.some((option) => option.i === i));
  const end = versions.findIndex(({ z }) => z !== 1);
  for (const version of end < 0 ? versions : versions.slice(0, end + 1)) {
    for (const option of version.o) {
      // Back after this link was made, so the link does not delete it.
      if (isInLink(option) || !isLater(option)) {
        add(option, version);
      }
    }
  }
  return { card: { ...newest, o: [...options.values()] }, personal };
};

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

  const incoming = fromSharedCards(view, cards);
  /** Fills in what the link left out, on its copy and on the agreed one. */
  const complete = (card: Recipient): Recipient => {
    const known = others.find(({ id }) => id === card.id)?.ideas ?? [];
    const sent = incoming.cards.find(({ id }) => id === card.id)?.ideas ?? [];
    const shared = linked.get(card.id);
    const ideas = card.ideas.map(
      (idea): Idea => ({
        ...idea,
        variants: withLeftOut(
          idea.variants,
          known.find(({ id }) => id === idea.id)?.variants ?? [],
          sent.find(({ id }) => id === idea.id)?.variants ?? [],
          shared?.o.find(({ i }) => expandId(i) === idea.id)?.u === 1,
        ),
      }),
    );
    return { ...card, ideas: withLeftOut(ideas, known, sent, shared?.z === 1) };
  };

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

  const agreed = new Map(
    cards.flatMap((shared) => {
      const known = versions[sharedCardId(shared)] ?? [];
      const found = findAgreed(shared, known);
      return found ? [[shared.i, found] as const] : [];
    }),
  );
  const before = fromSharedCards(
    view,
    [...agreed.values()].map(({ card }) => card),
    ({ i, x }, optionId) => {
      const wasSent =
        optionId === undefined ?
          x === 1
        : agreed.get(i)?.personal.has(optionId);
      if (wasSent) {
        return 'link';
      }
      // Left out then and sent now: the other side wrote it over nothing.
      return linked.get(expandId(i))?.x === 1 ? 'blank' : 'mine';
    },
  );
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
