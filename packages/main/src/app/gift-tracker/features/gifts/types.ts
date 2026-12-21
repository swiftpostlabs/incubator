import { z } from 'zod';
import { categoryKeys, labelKeys, rejectionReasonKeys } from './constants.ts';

/** v43 stored form values as typed, so a number may arrive as '', '12.5' or 12.5. */
const looseNumber = (fallback: number) =>
  z.preprocess((value) => {
    const parsed = typeof value === 'string' ? parseFloat(value) : value;
    return typeof parsed === 'number' && Number.isFinite(parsed) ?
        parsed
      : fallback;
  }, z.number());

const looseText = z.preprocess(
  (value) => (typeof value === 'string' ? value : ''),
  z.string(),
);

/** A web address, with an optional name such as "Shop" or "Review". */
export const LinkSchema = z.object({
  id: z.string(),
  label: looseText,
  url: looseText,
});

/**
 * A way to get the gift and what it costs, such as standard or express
 * shipping, or picking it up. A list of these describes the gift; the one a
 * card picks is copied to it (`deliveryId`, `deliveryCost`), so changing the
 * list never changes what another card spent.
 */
export const DeliverySchema = z.object({
  id: z.string(),
  label: looseText,
  amount: looseNumber(0),
});

/**
 * The fields an idea and each of its variants both have. The chosen variant's
 * values are the idea's; see `applyIdeaChanges`.
 */
const sharedFields = {
  /** Unit price. */
  price: looseNumber(0),
  qty: looseNumber(1),
  /** How much they liked it, 1-10; 0 means not rated. */
  appreciation: looseNumber(0),
  /** How likely they are to like it, 1-10. */
  likelihood: looseNumber(5),
  category: z.enum(categoryKeys).catch('NONE'),
  rejectionReason: z.enum(rejectionReasonKeys).catch(''),
  /** ISO dates (YYYY-MM-DD), or ''. */
  boughtDate: looseText,
  deliveryDate: looseText,
  /** Members this idea is for; null means everyone on the card. */
  assignees: z.array(z.string()).nullable().catch(null),
  /** The delivery picked from the list, or ''. */
  deliveryId: looseText,
  /** What the delivery costs, once per option; counted with the price. */
  deliveryCost: looseNumber(0),
  /** Information collected, not just an idea jotted down. */
  isResearched: z.boolean().catch(false),
};

/** Fields an idea and its variants share, in a fixed order. */
export const sharedFieldKeys = Object.keys(sharedFields) as Array<
  keyof typeof sharedFields
>;

/**
 * Shared fields that describe the item, so a new variant starts with the
 * idea's. The others record what happened to it, which belongs to one
 * variant only.
 */
export const describingFieldKeys = [
  'qty',
  'likelihood',
  'category',
  'assignees',
  'isResearched',
] as const satisfies ReadonlyArray<keyof typeof sharedFields>;

/** One of the similar items an idea stands for, such as a brand or a model. */
export const VariantSchema = z.object({
  id: z.string(),
  title: looseText,
  ...sharedFields,
  links: z.array(LinkSchema).catch([]),
  /** Ways to get this variant; the item's. */
  deliveries: z.array(DeliverySchema).catch([]),
  /** Markdown. */
  notes: looseText,
});

export const IdeaSchema = z.object({
  id: z.string(),
  title: z.string(),
  ...sharedFields,
  links: z.array(LinkSchema).catch([]),
  /** Ways to get the gift; the item's. A variant may have its own. */
  deliveries: z.array(DeliverySchema).catch([]),
  /** Markdown. */
  notes: looseText,
  variants: z.array(VariantSchema).catch([]),
  /** The id of the chosen variant, or ''. Its shared fields are the idea's. */
  chosenVariant: looseText,
  selected: z.boolean().catch(false),
  /**
   * The pool item this option shows, or '' for one not saved yet. Options on
   * several cards can show the same item: its title, links, notes and variants
   * are shared, the rest is this card's (see `services/pool.ts`).
   */
  itemId: looseText,
  /** Markdown, about this item for this person only. `notes` are the item's. */
  personNotes: looseText,
  /** The item's theme, or ''. Options of one theme show under one heading. */
  themeId: looseText,
  /** Marks among this card's options, such as "best value"; the link's. */
  labels: z
    .array(z.unknown())
    .catch([])
    .transform((list) => labelKeys.filter((key) => list.includes(key))),
});

export const RecipientSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** One name for a person, several for a group. */
  members: z.array(z.string()).min(1),
  year: z.number().int(),
  ideas: z.array(IdeaSchema),
  isArchived: z.boolean().catch(false),
  /** 0 means no limit. */
  targetBudget: looseNumber(0),
  /** The options for this person have been looked into. */
  isResearched: z.boolean().catch(false),
  /** Markdown, about the person: sizes, likes, what they already have. */
  notes: looseText,
});

/** A gift someone gave us. It has no price: it is never spending. */
export const ReceivedGiftSchema = z.object({
  id: z.string(),
  title: z.string(),
  year: z.number().int(),
  /** ISO date (YYYY-MM-DD), or ''. */
  date: looseText,
  /** Who of us got it. */
  receivers: z.array(z.string()).min(1),
  givers: z.array(z.string()).min(1),
  category: z.enum(categoryKeys).catch('NONE'),
  /** How much we liked it, 1-10; 0 means not rated. */
  appreciation: looseNumber(0),
  url: looseText,
  notes: looseText,
});

/**
 * The version of the saved data's shape. `parseGiftData` migrates older data
 * step by step; raise this with each new step.
 */
export const GIFT_SCHEMA_VERSION = 10;

const sharedDataFields = {
  /**
   * Per year, what the user added to or took from the estimate of the cards'
   * budgets (see `getYearBudget`). A year without one uses the estimate.
   */
  budgetOffsets: z.record(z.string(), looseNumber(0)),
  manualYears: z.array(z.number().int()),
  /** "Us": the people who can receive gifts. */
  household: z.array(z.string()),
  received: z.array(ReceivedGiftSchema),
};

/** Saved data of version 7, when each card held its options whole. */
export const GiftDataV7Schema = z.object({
  schemaVersion: z.literal(7),
  recipients: z.array(RecipientSchema),
  ...sharedDataFields,
});

/** An edition, size or shop of a pool item: what is the same for everyone. */
export const ItemVariantSchema = z.object({
  id: z.string(),
  title: looseText,
  /** The usual price: a default for a card's own price, never counted. */
  listPrice: looseNumber(0),
  category: z.enum(categoryKeys).catch('NONE'),
  isResearched: z.boolean().catch(false),
  links: z.array(LinkSchema).catch([]),
  notes: looseText,
  deliveries: z.array(DeliverySchema).catch([]),
});

/** A gift in the pool. It is never deleted: cards link to it. */
export const ItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  themeId: looseText,
  listPrice: looseNumber(0),
  category: z.enum(categoryKeys).catch('NONE'),
  isResearched: z.boolean().catch(false),
  links: z.array(LinkSchema).catch([]),
  /** Markdown, about the item: reviews, specs, where to buy. */
  notes: looseText,
  deliveries: z.array(DeliverySchema).catch([]),
  variants: z.array(ItemVariantSchema).catch([]),
  /** The item this one was merged into, or ''. */
  mergedInto: looseText,
  /** Items the user said are not the same gift, however alike their names. */
  distinctFrom: z.array(z.string()).catch([]),
});

export const ThemeSchema = z.object({
  id: z.string(),
  name: z.string(),
  notes: looseText,
  links: z.array(LinkSchema).catch([]),
});

/** What happened to one variant for this card's people. */
const personFields = {
  /** What it costs for this card; the one price totals count. */
  price: looseNumber(0),
  qty: looseNumber(1),
  appreciation: looseNumber(0),
  likelihood: looseNumber(5),
  rejectionReason: z.enum(rejectionReasonKeys).catch(''),
  boughtDate: looseText,
  deliveryDate: looseText,
  assignees: z.array(z.string()).nullable().catch(null),
  deliveryId: looseText,
  deliveryCost: looseNumber(0),
};

export const personFieldKeys = Object.keys(personFields) as Array<
  keyof typeof personFields
>;

export const VariantPersonSchema = z.object({
  /** The variant's id. */
  id: z.string(),
  ...personFields,
});

/** A pool item on a card: what is about it for this card's people. */
export const CardLinkSchema = z.object({
  /** The option's id, kept from before the pool. */
  id: z.string(),
  itemId: z.string(),
  selected: z.boolean().catch(false),
  chosenVariant: looseText,
  ...personFields,
  /** Markdown, about this item for this person. */
  notes: looseText,
  labels: z.array(z.string()).catch([]),
  variantFields: z.array(VariantPersonSchema).catch([]),
});

export const StoredRecipientSchema = RecipientSchema.omit({
  ideas: true,
}).extend({ links: z.array(CardLinkSchema) });

/** The saved shape: a pool of items, and cards that link to them. */
export const StoredGiftDataSchema = z.object({
  schemaVersion: z.literal(GIFT_SCHEMA_VERSION),
  items: z.array(ItemSchema),
  themes: z.array(ThemeSchema).catch([]),
  recipients: z.array(StoredRecipientSchema),
  ...sharedDataFields,
});

export type Idea = z.infer<typeof IdeaSchema>;
export type IdeaLink = z.infer<typeof LinkSchema>;
export type Delivery = z.infer<typeof DeliverySchema>;
export type Variant = z.infer<typeof VariantSchema>;
export type Recipient = z.infer<typeof RecipientSchema>;
export type ReceivedGift = z.infer<typeof ReceivedGiftSchema>;
/** A received gift as entered in the form; its date may decide the year. */
export type ReceivedGiftDraft = Omit<ReceivedGift, 'id' | 'year'>;
export type Item = z.infer<typeof ItemSchema>;
export type ItemVariant = z.infer<typeof ItemVariantSchema>;
export type Theme = z.infer<typeof ThemeSchema>;
export type CardLink = z.infer<typeof CardLinkSchema>;
export type StoredRecipient = z.infer<typeof StoredRecipientSchema>;
export type StoredGiftData = z.infer<typeof StoredGiftDataSchema>;
/**
 * The data as the app reads it: each card's options built from its links and
 * the items they point to (`resolveGiftData`). Changes go back through
 * `storeGiftData`.
 */
export type GiftData = Omit<StoredGiftData, 'recipients'> & {
  recipients: Recipient[];
};

/** An idea as entered in the form, before it has an id. */
export type IdeaDraft = Omit<Idea, 'id' | 'selected'>;

/** A gift option with nothing filled in yet: every field at its default. */
export const createIdeaDraft = (): IdeaDraft => {
  const {
    id: _id,
    selected: _selected,
    ...draft
  } = IdeaSchema.parse({
    id: '',
    title: '',
  });
  return draft;
};
