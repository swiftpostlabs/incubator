import { labelKeys } from '../constants.ts';
import { GIFT_SCHEMA_VERSION, personFieldKeys } from '../types.ts';
import type {
  CardLink,
  GiftData,
  Idea,
  Item,
  ItemVariant,
  Recipient,
  StoredGiftData,
  StoredRecipient,
  Variant,
} from '../types.ts';
import { withChosenVariant } from '../utils/gifts.ts';

/**
 * The pool keeps each gift once, as an item; a card links to the items it
 * considers. The app works on options as before (`resolveGiftData` builds
 * them) and every change goes back through `storeGiftData`, which sends each
 * field to its owner:
 *
 * - the item: title, theme, links, notes, variants' titles, links and notes, and the
 *   category and researched mark, which describe the gift;
 * - the link: the tick, the chosen variant, price, qty, scores, status, dates,
 *   assignees and the person's notes, for the option and each variant.
 *
 * Only the link's price counts, so editing an item never changes what was
 * spent on another card or in another year.
 */

/** Item fields an option shows as its own. */
const itemFieldKeys = [
  'title',
  'links',
  'notes',
  'themeId',
  'deliveries',
] as const;
/** Item fields a chosen variant replaces on the option. */
const describedFieldKeys = ['category', 'isResearched'] as const;
const variantFieldKeys = [
  'title',
  'links',
  'notes',
  'deliveries',
  'category',
  'isResearched',
] as const;

const isSame = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

const pick = <TValue extends object, TKey extends keyof TValue>(
  value: TValue,
  keys: readonly TKey[],
) =>
  Object.fromEntries(keys.map((key) => [key, value[key]])) as Pick<
    TValue,
    TKey
  >;

const toVariant = (variant: ItemVariant, link: CardLink): Variant => {
  const own = link.variantFields.find(({ id }) => id === variant.id);
  return {
    id: variant.id,
    title: variant.title,
    category: variant.category,
    isResearched: variant.isResearched,
    links: variant.links,
    notes: variant.notes,
    deliveries: variant.deliveries,
    ...(own ?
      pick(own, personFieldKeys)
    : {
        // A variant this card has not touched describes the gift like the
        // option does, at its usual price.
        price: variant.listPrice,
        qty: link.qty,
        appreciation: 0,
        likelihood: link.likelihood,
        rejectionReason: '',
        boughtDate: '',
        deliveryDate: '',
        assignees: link.assignees,
        deliveryId: '',
        deliveryCost: 0,
      }),
  };
};

const toIdea = (link: CardLink, item: Item): Idea =>
  withChosenVariant({
    id: link.id,
    itemId: item.id,
    title: item.title,
    ...pick(link, personFieldKeys),
    category: item.category,
    isResearched: item.isResearched,
    links: item.links,
    notes: item.notes,
    deliveries: item.deliveries,
    personNotes: link.notes,
    themeId: item.themeId,
    labels: labelKeys.filter((key) => link.labels.includes(key)),
    variants: item.variants.map((variant) => toVariant(variant, link)),
    chosenVariant: link.chosenVariant,
    selected: link.selected,
  });

/** Each card's options, built from its links and the items they point to. */
export const resolveGiftData = (stored: StoredGiftData): GiftData => {
  const items = new Map(stored.items.map((item) => [item.id, item]));
  return {
    ...stored,
    recipients: stored.recipients.map(({ links, ...card }) => ({
      ...card,
      ideas: links.flatMap((link) => {
        const item = items.get(link.itemId);
        // A link always has its item; data from elsewhere may not.
        return item ? [toIdea(link, item)] : [];
      }),
    })),
  };
};

const toItemVariant = (variant: Variant): ItemVariant => ({
  ...pick(variant, variantFieldKeys),
  id: variant.id,
  listPrice: variant.price,
});

const createItem = (id: string, idea: Idea): Item => ({
  id,
  title: idea.title,
  themeId: idea.themeId,
  listPrice: idea.chosenVariant === '' ? idea.price : 0,
  category: idea.category,
  isResearched: idea.isResearched,
  links: idea.links,
  notes: idea.notes,
  deliveries: idea.deliveries,
  variants: idea.variants.map(toItemVariant),
  mergedInto: '',
  distinctFrom: [],
});

/** The item with what this option changed in it since `before`. */
const patchItem = (item: Item, idea: Idea, before: Idea): Item => {
  const changed = (key: keyof Idea) => !isSame(idea[key], before[key]);
  const next: Item = { ...item };
  for (const key of itemFieldKeys) {
    if (changed(key)) {
      Object.assign(next, { [key]: idea[key] });
    }
  }
  // With a variant chosen, the option shows that variant's description.
  if (idea.chosenVariant === '') {
    for (const key of describedFieldKeys) {
      if (changed(key)) {
        Object.assign(next, { [key]: idea[key] });
      }
    }
  }
  if (!isSame(idea.variants, before.variants)) {
    const wasShown = new Map(before.variants.map((v) => [v.id, v]));
    const current = new Map(item.variants.map((v) => [v.id, v]));
    next.variants = idea.variants.map((variant) => {
      const stored = current.get(variant.id);
      const shown = wasShown.get(variant.id);
      if (!stored || !shown) {
        return toItemVariant(variant);
      }
      const updated = { ...stored };
      for (const key of variantFieldKeys) {
        if (!isSame(variant[key], shown[key])) {
          Object.assign(updated, { [key]: variant[key] });
        }
      }
      return updated;
    });
  }
  return next;
};

const toLink = (idea: Idea, itemId: string): CardLink => ({
  id: idea.id,
  itemId,
  selected: idea.selected,
  chosenVariant: idea.chosenVariant,
  ...pick(idea, personFieldKeys),
  notes: idea.personNotes,
  labels: idea.labels,
  variantFields: idea.variants.map((variant) => ({
    id: variant.id,
    ...pick(variant, personFieldKeys),
  })),
});

/** An id named after the card and option, so two devices agree on it. */
export const newItemId = (
  items: Map<string, Item>,
  cardId: string,
  ideaId: string,
) => {
  const base = `it~${cardId}~${ideaId}`;
  let id = base;
  for (let count = 2; items.has(id); count++) {
    id = `${base}~${count}`;
  }
  return id;
};

/**
 * Saved data with the changes of `next`, the options as the app changed them,
 * compared with how `before` showed them. An option whose `itemId` names an
 * item links to it; one without, or a second link to the same item on one
 * card, gets a new item. An item nothing links to stays in the pool, unless it
 * has no name.
 */
export const storeGiftData = (
  before: StoredGiftData,
  next: GiftData,
): StoredGiftData => {
  const shown = new Map(
    resolveGiftData(before).recipients.map((card) => [
      card.id,
      new Map(card.ideas.map((idea) => [idea.id, idea])),
    ]),
  );
  const items = new Map(next.items.map((item) => [item.id, item]));

  const storeCard = ({ ideas, ...card }: Recipient): StoredRecipient => {
    const used = new Set<string>();
    const links = ideas.map((idea) => {
      const wasShown = shown.get(card.id)?.get(idea.id);
      const item = items.get(idea.itemId);
      let itemId = idea.itemId;
      if (!item || used.has(itemId)) {
        itemId = newItemId(items, card.id, idea.id);
        items.set(itemId, createItem(itemId, idea));
      } else if (wasShown?.itemId === itemId) {
        items.set(itemId, patchItem(item, idea, wasShown));
      }
      used.add(itemId);
      return toLink(idea, itemId);
    });
    return { ...card, links };
  };

  const recipients = next.recipients.map(storeCard);
  const linked = new Set(
    recipients.flatMap(({ links }) => links.map(({ itemId }) => itemId)),
  );
  return {
    ...next,
    schemaVersion: GIFT_SCHEMA_VERSION,
    items: [...items.values()].filter(
      (item) => linked.has(item.id) || item.title.trim() !== '',
    ),
    recipients,
  };
};

export const emptyStoredData = (): StoredGiftData => ({
  schemaVersion: GIFT_SCHEMA_VERSION,
  items: [],
  themes: [],
  recipients: [],
  budgetOffsets: {},
  manualYears: [],
  household: [],
  received: [],
});

/** How many cards link to each item. */
export const countLinks = (data: GiftData): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const { ideas } of data.recipients) {
    for (const { itemId } of ideas) {
      counts.set(itemId, (counts.get(itemId) ?? 0) + 1);
    }
  }
  return counts;
};
