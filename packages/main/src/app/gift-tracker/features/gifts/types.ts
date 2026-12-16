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

export const IdeaSchema = z.object({
  id: z.string(),
  title: z.string(),
  /** Unit price. */
  price: looseNumber(0),
  qty: looseNumber(1),
  url: looseText,
  notes: looseText,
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
});

export const GiftDataSchema = z.object({
  recipients: z.array(RecipientSchema),
  budgets: z.record(z.string(), looseNumber(0)),
  manualYears: z.array(z.number().int()),
});

export type Idea = z.infer<typeof IdeaSchema>;
export type Recipient = z.infer<typeof RecipientSchema>;
export type GiftData = z.infer<typeof GiftDataSchema>;

/** An idea as entered in the form, before it has an id. */
export type IdeaDraft = Omit<Idea, 'id' | 'selected'>;
