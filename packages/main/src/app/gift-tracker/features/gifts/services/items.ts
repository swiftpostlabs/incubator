import { VariantSchema, createIdeaDraft } from '../types.ts';
import type { GiftData, Idea, Item, Theme, Variant } from '../types.ts';
import { createId, withChosenVariant } from '../utils/gifts.ts';
import { addTheme, isUntouched, themeKey } from './themes.ts';

/** A card an item is on, to say where it is used. */
export interface ItemUse {
  recipientId: string;
  name: string;
  year: number;
  ideaId: string;
  isSelected: boolean;
}

export interface PoolItem {
  item: Item;
  theme: Theme | undefined;
  uses: ItemUse[];
}

/**
 * Every gift in the pool, by title, with the cards it is on, latest year
 * first. Items merged into another are left out: their cards show the other.
 */
export const getPoolItems = (data: GiftData): PoolItem[] => {
  const themes = new Map(data.themes.map((theme) => [theme.id, theme]));
  const uses = new Map<string, ItemUse[]>();
  for (const { id, name, year, ideas } of data.recipients) {
    for (const idea of ideas) {
      const list = uses.get(idea.itemId) ?? [];
      list.push({
        recipientId: id,
        name,
        year,
        ideaId: idea.id,
        isSelected: idea.selected,
      });
      uses.set(idea.itemId, list);
    }
  }
  return data.items
    .filter(({ mergedInto }) => mergedInto === '')
    .map((item) => ({
      item,
      theme: themes.get(item.themeId),
      uses: (uses.get(item.id) ?? []).sort(
        (a, b) => b.year - a.year || a.name.localeCompare(b.name),
      ),
    }))
    .sort((a, b) => a.item.title.localeCompare(b.item.title));
};

/** Whether the words match an item's title, variants, notes or theme. */
export const matchesItem = ({ item, theme }: PoolItem, query: string) => {
  const words = themeKey(query).split(' ').filter(Boolean);
  if (words.length === 0) {
    return true;
  }
  const text = themeKey(
    [
      item.title,
      item.notes,
      theme?.name ?? '',
      ...item.variants.map(({ title }) => title),
    ].join(' '),
  );
  return words.every((word) => text.includes(word));
};

/** An option showing the item, at its usual prices. */
const optionFor = (item: Item, id: string, selected: boolean): Idea => {
  const draft = createIdeaDraft();
  return {
    ...draft,
    id,
    itemId: item.id,
    title: item.title,
    themeId: item.themeId,
    price: item.listPrice,
    category: item.category,
    isResearched: item.isResearched,
    links: item.links,
    notes: item.notes,
    deliveries: item.deliveries,
    variants: item.variants.map((variant) =>
      VariantSchema.parse({
        ...variant,
        price: variant.listPrice,
        qty: draft.qty,
        likelihood: draft.likelihood,
      }),
    ),
    selected,
  };
};

/**
 * Puts an item on cards, as a new option at its usual prices. A card that
 * has it already keeps the one it has: a card links an item once.
 */
export const linkItem = (
  data: GiftData,
  itemId: string,
  recipientIds: string[],
  makeId: () => string = createId,
): GiftData => {
  const item = data.items.find(({ id }) => id === itemId);
  if (!item) {
    return data;
  }
  return {
    ...data,
    recipients: data.recipients.map((recipient) =>
      (
        !recipientIds.includes(recipient.id) ||
        recipient.ideas.some((idea) => idea.itemId === itemId)
      ) ?
        recipient
      : {
          ...recipient,
          isArchived: false,
          ideas: [
            ...recipient.ideas,
            optionFor(item, makeId(), recipient.ideas.length === 0),
          ],
        },
    ),
  };
};

/**
 * A new option becomes a saved gift picked while naming it: in its place,
 * with its tick. When the card has that gift already, the new one goes.
 */
export const replaceWithItem = (
  data: GiftData,
  recipientId: string,
  ideaId: string,
  itemId: string,
): GiftData => {
  const item = data.items.find(({ id }) => id === itemId);
  if (!item) {
    return data;
  }
  return {
    ...data,
    recipients: data.recipients.map((recipient) => {
      if (recipient.id !== recipientId) {
        return recipient;
      }
      const isLinked = recipient.ideas.some(
        (idea) => idea.itemId === itemId && idea.id !== ideaId,
      );
      return {
        ...recipient,
        ideas: recipient.ideas.flatMap((idea) =>
          idea.id !== ideaId ? [idea]
          : isLinked ? []
          : [optionFor(item, idea.id, idea.selected)],
        ),
      };
    }),
  };
};

/** Saved gifts whose names match the words, for an option being named. */
export const suggestItems = (
  data: GiftData,
  recipientId: string,
  text: string,
  limit = 5,
): PoolItem[] => {
  if (themeKey(text).length < 2) {
    return [];
  }
  const onCard = new Set(
    data.recipients
      .find(({ id }) => id === recipientId)
      ?.ideas.map(({ itemId }) => itemId),
  );
  return getPoolItems(data)
    .filter(
      (pooled) =>
        !onCard.has(pooled.item.id) &&
        pooled.item.title.trim() !== '' &&
        matchesItem({ ...pooled, item: { ...pooled.item, notes: '' } }, text),
    )
    .slice(0, limit);
};

/** Two items that may be the same gift. */
export interface DuplicatePair {
  a: PoolItem;
  b: PoolItem;
}

/**
 * Names alike enough to be the same gift: the same words, or every word of a
 * name of two words or more found in the other ("Wool scarf", "Grey wool
 * scarf").
 */
const isAlike = (a: string, b: string) => {
  const [wordsA, wordsB] = [a, b].map(
    (title) => new Set(themeKey(title).split(' ').filter(Boolean)),
  );
  if (wordsA.size === 0 || wordsB.size === 0) {
    return false;
  }
  const [fewer, more] =
    wordsA.size <= wordsB.size ? [wordsA, wordsB] : [wordsB, wordsA];
  const isContained = [...fewer].every((word) => more.has(word));
  return isContained && (fewer.size === more.size || fewer.size >= 2);
};

/** Pairs of items that may be the same gift, unless the user said they are not. */
export const findDuplicates = (data: GiftData): DuplicatePair[] => {
  const pooled = getPoolItems(data);
  const pairs: DuplicatePair[] = [];
  pooled.forEach((a, index) => {
    for (const b of pooled.slice(index + 1)) {
      if (
        !a.item.distinctFrom.includes(b.item.id) &&
        !b.item.distinctFrom.includes(a.item.id) &&
        isAlike(a.item.title, b.item.title)
      ) {
        pairs.push({ a, b });
      }
    }
  });
  return pairs;
};

/** Remembers that two items are not the same gift. */
export const markDistinct = (
  data: GiftData,
  aId: string,
  bId: string,
): GiftData => ({
  ...data,
  items: data.items.map((item) => {
    const other =
      item.id === aId ? bId
      : item.id === bId ? aId
      : null;
    return other === null || item.distinctFrom.includes(other) ?
        item
      : { ...item, distinctFrom: [...item.distinctFrom, other] };
  }),
});

const appendText = (current: string, added: string) =>
  added.trim() === '' || current.includes(added.trim()) ? current
  : current.trim() === '' ? added
  : `${current.trimEnd()}\n\n${added.trim()}`;

/**
 * One item made of two: the kept one, with what only the other had (links,
 * notes, variants by name, theme, price, category). Returns it with how the
 * other's variant ids map onto its own.
 */
const combineItems = (kept: Item, merged: Item, makeId: () => string) => {
  const variantIds = new Map<string, string>();
  const variants = [...kept.variants];
  for (const variant of merged.variants) {
    const same = variants.find(
      ({ title }) => themeKey(title) === themeKey(variant.title),
    );
    if (same) {
      variantIds.set(variant.id, same.id);
      continue;
    }
    const id =
      variants.some((other) => other.id === variant.id) ? makeId() : variant.id;
    variantIds.set(variant.id, id);
    variants.push({ ...variant, id });
  }
  const urls = new Set(kept.links.map(({ url }) => url.trim()));
  const item: Item = {
    ...kept,
    themeId: kept.themeId || merged.themeId,
    listPrice: kept.listPrice || merged.listPrice,
    category: kept.category === 'NONE' ? merged.category : kept.category,
    isResearched: kept.isResearched || merged.isResearched,
    links: [
      ...kept.links,
      ...merged.links.filter(({ url }) => !urls.has(url.trim())),
    ],
    notes: appendText(kept.notes, merged.notes),
    deliveries: [
      ...kept.deliveries,
      ...merged.deliveries.filter(
        ({ label }) =>
          !kept.deliveries.some(
            (other) => themeKey(other.label) === themeKey(label),
          ),
      ),
    ],
    variants,
    distinctFrom: [
      ...new Set([...kept.distinctFrom, ...merged.distinctFrom]),
    ].filter((id) => id !== kept.id && id !== merged.id),
  };
  return { item, variantIds };
};

/** The option shown for another item, its variants renamed to match. */
const repoint = (
  idea: Idea,
  item: Item,
  variantIds: Map<string, string>,
): Idea => {
  const variants: Variant[] = idea.variants.map((variant) => ({
    ...variant,
    id: variantIds.get(variant.id) ?? variant.id,
  }));
  return withChosenVariant({
    ...idea,
    itemId: item.id,
    variants: variants.filter(
      // Two variants that became one keep the first's person fields.
      (variant, index) =>
        variants.findIndex(({ id }) => id === variant.id) === index,
    ),
    chosenVariant: variantIds.get(idea.chosenVariant) ?? idea.chosenVariant,
  });
};

/**
 * Merges one item into another: the other stays in the pool, marked as
 * merged, and cards that had it show the kept one. A card that had both keeps
 * one option: the ticked one, else one something happened to, else the kept
 * item's, with both people's notes.
 */
export const mergeItem = (
  data: GiftData,
  mergedId: string,
  keptId: string,
  makeId: () => string = createId,
): GiftData => {
  const kept = data.items.find(({ id }) => id === keptId);
  const merged = data.items.find(({ id }) => id === mergedId);
  if (!kept || !merged || keptId === mergedId) {
    return data;
  }
  const { item, variantIds } = combineItems(kept, merged, makeId);
  return {
    ...data,
    items: data.items.map((other) =>
      other.id === keptId ? item
      : other.id === mergedId ? { ...other, mergedInto: keptId }
      : other,
    ),
    recipients: data.recipients.map((recipient) => {
      const from = recipient.ideas.find(({ itemId }) => itemId === mergedId);
      if (!from) {
        return recipient;
      }
      const moved = repoint(from, item, variantIds);
      const into = recipient.ideas.find(({ itemId }) => itemId === keptId);
      if (!into) {
        return {
          ...recipient,
          ideas: recipient.ideas.map((idea) =>
            idea.id === from.id ? moved : idea,
          ),
        };
      }
      const isMovedKept =
        (from.selected && !into.selected) ||
        (!into.selected && isUntouched(into) && !isUntouched(from));
      const [keep, drop] = isMovedKept ? [moved, into] : [into, moved];
      const result = {
        ...keep,
        personNotes: appendText(keep.personNotes, drop.personNotes),
      };
      return {
        ...recipient,
        ideas: recipient.ideas.flatMap((idea) =>
          idea.id === drop.id ? []
          : idea.id === keep.id ? [result]
          : [idea],
        ),
      };
    }),
  };
};

/**
 * Changes a saved gift itself: every card that has it shows the change,
 * while what each card noted or picked stays its own.
 */
export const updateItem = (
  data: GiftData,
  itemId: string,
  changes: Partial<Omit<Item, 'id'>>,
): GiftData => {
  const next = {
    ...data,
    items: data.items.map((item) =>
      item.id === itemId ? { ...item, ...changes } : item,
    ),
  };
  const { variants } = changes;
  if (!variants) {
    return next;
  }
  // A card that chose a variant now gone keeps what it shows, with none
  // chosen; only its pick changes, so nothing is written back to the item.
  const kept = new Set(variants.map(({ id }) => id));
  return {
    ...next,
    recipients: next.recipients.map((recipient) => ({
      ...recipient,
      ideas: recipient.ideas.map((idea) =>
        idea.itemId !== itemId ?
          idea
        : {
            ...idea,
            variants: idea.variants.filter(({ id }) => kept.has(id)),
            chosenVariant:
              kept.has(idea.chosenVariant) ? idea.chosenVariant : '',
          },
      ),
    })),
  };
};

/** Puts a saved gift under the theme of this name, made if new; '' takes it out. */
export const setItemTheme = (
  data: GiftData,
  itemId: string,
  name: string,
): GiftData => {
  if (name.trim() === '') {
    return updateItem(data, itemId, { themeId: '' });
  }
  const added = addTheme(data, name);
  return updateItem(added.data, itemId, { themeId: added.themeId });
};
