import { z } from 'zod';
import { categoryKeys, rejectionReasonKeys } from './constants.ts';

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
  /** Markdown. */
  notes: looseText,
});

export const IdeaSchema = z.object({
  id: z.string(),
  title: z.string(),
  ...sharedFields,
  links: z.array(LinkSchema).catch([]),
  /** Markdown. */
  notes: looseText,
  variants: z.array(VariantSchema).catch([]),
  /** The id of the chosen variant, or ''. Its shared fields are the idea's. */
  chosenVariant: looseText,
  selected: z.boolean().catch(false),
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
export const GIFT_SCHEMA_VERSION = 7;

export const GiftDataSchema = z.object({
  schemaVersion: z.literal(GIFT_SCHEMA_VERSION),
  recipients: z.array(RecipientSchema),
  /**
   * Per year, what the user added to or took from the estimate of the cards'
   * budgets (see `getYearBudget`). A year without one uses the estimate.
   */
  budgetOffsets: z.record(z.string(), looseNumber(0)),
  manualYears: z.array(z.number().int()),
  /** "Us": the people who can receive gifts. */
  household: z.array(z.string()),
  received: z.array(ReceivedGiftSchema),
});

export type Idea = z.infer<typeof IdeaSchema>;
export type IdeaLink = z.infer<typeof LinkSchema>;
export type Variant = z.infer<typeof VariantSchema>;
export type Recipient = z.infer<typeof RecipientSchema>;
export type ReceivedGift = z.infer<typeof ReceivedGiftSchema>;
/** A received gift as entered in the form; its date may decide the year. */
export type ReceivedGiftDraft = Omit<ReceivedGift, 'id' | 'year'>;
export type GiftData = z.infer<typeof GiftDataSchema>;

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
