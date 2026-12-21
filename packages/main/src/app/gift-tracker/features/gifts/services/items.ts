import { VariantSchema, createIdeaDraft } from '../types.ts';
import type { GiftData, Item, Theme } from '../types.ts';
import { createId } from '../utils/gifts.ts';
import { themeKey } from './themes.ts';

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
    recipients: data.recipients.map((recipient) => {
      if (
        !recipientIds.includes(recipient.id) ||
        recipient.ideas.some((idea) => idea.itemId === itemId)
      ) {
        return recipient;
      }
      const draft = createIdeaDraft();
      return {
        ...recipient,
        isArchived: false,
        ideas: [
          ...recipient.ideas,
          {
            ...draft,
            id: makeId(),
            itemId,
            title: item.title,
            themeId: item.themeId,
            price: item.listPrice,
            category: item.category,
            isResearched: item.isResearched,
            links: item.links,
            notes: item.notes,
            variants: item.variants.map((variant) =>
              VariantSchema.parse({
                ...variant,
                price: variant.listPrice,
                qty: draft.qty,
                likelihood: draft.likelihood,
              }),
            ),
            selected: recipient.ideas.length === 0,
          },
        ],
      };
    }),
  };
};
