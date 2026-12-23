import {
  describingFieldKeys,
  sharedFieldKeys,
  VariantSchema,
} from '../types.ts';
import type { GiftData, Idea, Recipient, Variant } from '../types.ts';

/** Splits "Ada & Bruno", "Ada, Bruno", "Ada and Bruno" or "Ada e Bruno". */
export const splitNames = (name: string): string[] =>
  name
    .split(/[,;&+]|\s+(?:and|e)\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);

export const isSameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** Trims names and drops blanks and repeats. */
export const cleanNames = (names: string[]): string[] =>
  names
    .map((name) => name.trim())
    .filter(
      (name, index, all) =>
        name !== '' &&
        all.findIndex((other) => isSameName(other, name)) === index,
    );

/** Members of a newly typed name; always at least one. */
export const membersFromName = (name: string): string[] => {
  const members = cleanNames(splitNames(name));
  return members.length > 0 ? members : [name.trim()];
};

/** Lowercase and without accents, so "Jose" finds "José". */
const foldText = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** True when the card's name or one of its people contains the query. */
export const matchesSearch = (recipient: Recipient, query: string): boolean => {
  const folded = foldText(query);
  return [recipient.name, ...recipient.members].some((name) =>
    foldText(name).includes(folded),
  );
};

export const isGroup = (recipient: Recipient): boolean =>
  recipient.members.length > 1;

/** Who an idea is for, ignoring names that are no longer on the card. */
export const getAssignees = (
  idea: Pick<Idea, 'assignees'>,
  members: string[],
): string[] => {
  const known = (idea.assignees ?? []).filter((name) => members.includes(name));
  return known.length > 0 ? known : members;
};

export const isBought = (idea: Idea): boolean =>
  idea.selected && idea.rejectionReason === '';

/** What an option costs: its units, and its delivery once. */
export const getCost = (
  idea: Pick<Idea, 'price' | 'qty'> & Partial<Pick<Idea, 'deliveryCost'>>,
): number => idea.price * idea.qty + (idea.deliveryCost ?? 0);

export const sumCost = (ideas: Idea[]): number =>
  ideas.reduce((sum, idea) => sum + getCost(idea), 0);

export const getBoughtIdeas = (recipient: Recipient): Idea[] =>
  recipient.ideas.filter(isBought);

export const roundCents = (amount: number): number =>
  Math.round(amount * 100) / 100;

export const createId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ?
    crypto.randomUUID()
  : Math.random().toString(36).slice(2);

/** Only http(s) links are safe to open; a pasted "shop.com/x" gets https. */
export const toSafeUrl = (url: string): string | null => {
  const trimmed = url.trim();
  if (trimmed === '') {
    return null;
  }
  const candidate =
    /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
};

const pickFields = <TKey extends keyof Idea>(
  source: Partial<Idea>,
  keys: readonly TKey[],
): Partial<Pick<Idea, TKey>> =>
  Object.fromEntries(
    keys.filter((key) => key in source).map((key) => [key, source[key]]),
  ) as Partial<Pick<Idea, TKey>>;

/**
 * The idea with its chosen variant's shared fields (price, likelihood, dates…),
 * or with no choice if that variant is gone. Every total and statistic reads
 * the idea alone.
 */
export const withChosenVariant = (idea: Idea): Idea => {
  if (idea.chosenVariant === '') {
    return idea;
  }
  const chosen = idea.variants.find(({ id }) => id === idea.chosenVariant);
  return chosen === undefined ?
      { ...idea, chosenVariant: '' }
    : { ...idea, ...pickFields(chosen, sharedFieldKeys) };
};

/**
 * Applies changes to an idea and keeps its chosen variant in step: a shared
 * field changed on the idea is written to that variant too, and the variant's
 * values then become the idea's. Choosing a variant, or editing the chosen
 * one, so sets the idea's fields.
 */
export const applyIdeaChanges = (idea: Idea, changes: Partial<Idea>): Idea => {
  const next = { ...idea, ...changes };
  const shared = pickFields(changes, sharedFieldKeys);
  if (next.chosenVariant === '' || Object.keys(shared).length === 0) {
    return withChosenVariant(next);
  }
  return withChosenVariant({
    ...next,
    variants: next.variants.map((variant) =>
      variant.id === next.chosenVariant ? { ...variant, ...shared } : variant,
    ),
  });
};

/**
 * The idea with every assignee list changed, its variants' too: who it is for
 * changes when people move between cards, whichever variant is chosen.
 */
export const mapAssignees = (
  idea: Idea,
  change: (assignees: string[] | null) => string[] | null,
): Idea => ({
  ...idea,
  assignees: change(idea.assignees),
  variants: idea.variants.map((variant) => ({
    ...variant,
    assignees: change(variant.assignees),
  })),
});

/**
 * Variants as shown: most likely to please first, so the list reads as a
 * ranking. Ties keep the order they were added in; the data keeps it too.
 */
export const byLikelihood = (variants: Variant[]): Variant[] =>
  [...variants].sort((a, b) => b.likelihood - a.likelihood);

/** A new variant of an idea, starting with the fields that describe the item. */
export const createVariant = (
  idea: Partial<Idea>,
  fields: Partial<Variant> = {},
): Variant =>
  VariantSchema.parse({
    ...pickFields(idea, describingFieldKeys),
    id: createId(),
    title: '',
    ...fields,
  });

/** The address to open for an idea: its chosen variant's first safe link, else its own. */
export const getMainLink = (idea: Idea): string | null => {
  const chosen = idea.variants.find(({ id }) => id === idea.chosenVariant);
  return (
    [...(chosen?.links ?? []), ...idea.links]
      .map((link) => toSafeUrl(link.url))
      .find((url) => url !== null) ?? null
  );
};

/**
 * The fields a form changed. Saving only these keeps what another tab or device
 * changed in the others while the form was open.
 */
export const getChanges = <TValue extends object>(
  before: TValue,
  after: TValue,
): Partial<TValue> =>
  Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(before[key as keyof TValue]),
    ),
  ) as Partial<TValue>;

/**
 * The lowest and highest price among the variants that have one; null when
 * none does. Shown for a gift without a price of its own.
 */
export const getVariantPriceRange = (
  idea: Idea,
): { min: number; max: number } | null => {
  const prices = idea.variants
    .map(({ price }) => price)
    .filter((price) => price > 0);
  if (prices.length === 0) {
    return null;
  }
  return { min: Math.min(...prices), max: Math.max(...prices) };
};

/** A person's cards of every year, latest first; for a group, the group's. */
export const getPersonCards = (
  { recipients }: Pick<GiftData, 'recipients'>,
  person: Recipient,
): Recipient[] => {
  const toKey = ({ members }: Recipient) =>
    JSON.stringify(members.map((name) => name.trim().toLowerCase()).sort());
  return recipients
    .filter((card) => toKey(card) === toKey(person))
    .sort((a, b) => b.year - a.year);
};
