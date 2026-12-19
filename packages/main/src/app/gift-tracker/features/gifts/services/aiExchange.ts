import { z } from 'zod';
import { CURRENCY, categoryKeys } from '../constants.ts';
import { createIdeaDraft } from '../types.ts';
import type { IdeaDraft, Recipient } from '../types.ts';
import { guessCategory } from '../utils/category.ts';
import { createId } from '../utils/gifts.ts';

/**
 * The shape gift options take on their way to and from an AI chat. It leaves
 * out ids and dates: an AI has no use for them and would only invent them.
 */
export const AI_FORMAT = `{
  "person": string,           // who the gifts are for
  "budget": number | null,    // target budget in ${CURRENCY}; null when not set
  "about": string,            // notes about the person, Markdown
  "options": [{
    "title": string,          // the gift, in a few words
    "price": number | null,   // unit price in ${CURRENCY}; null when unknown
    "qty": number,            // how many; 1 when left out
    "likelihood": number,     // 1-10: how likely the person is to like it
    "category": ${categoryKeys.map((key) => `"${key}"`).join(' | ')},
    "notes": string,          // Markdown
    "links": string[],        // web addresses, such as shops or reviews
    "variants": [{            // brands, models or shops of the same gift
      "title": string,
      "price": number | null,
      "links": string[],
      "notes": string
    }],
    "chosen": boolean         // already picked as the gift; ignored when added
  }]
}`;

/** No price is stored as 0, which in the exchange is null. */
const toPrice = (price: number) => (price > 0 ? price : null);

const toUrls = (links: { url: string }[]) =>
  links.map(({ url }) => url).filter((url) => url !== '');

/** A card's data in the exchange shape. */
export const toAiData = (recipient: Recipient) => ({
  person: recipient.name,
  budget: toPrice(recipient.targetBudget),
  about: recipient.notes,
  options: recipient.ideas.map((idea) => ({
    title: idea.title,
    price: toPrice(idea.price),
    qty: idea.qty,
    likelihood: idea.likelihood,
    category: idea.category,
    notes: idea.notes,
    links: toUrls(idea.links),
    variants: idea.variants.map((variant) => ({
      title: variant.title,
      price: toPrice(variant.price),
      links: toUrls(variant.links),
      notes: variant.notes,
    })),
    chosen: idea.selected,
  })),
});

/**
 * A prompt: the words that say what to do, then the format and, when a card
 * is given, its data. The words come translated from the caller.
 */
export const buildAiPrompt = (
  intro: string,
  labels: { format: string; data: string },
  recipient?: Recipient,
): string => {
  const parts = [intro, `${labels.format}\n${AI_FORMAT}`];
  if (recipient !== undefined) {
    parts.push(
      `${labels.data}\n${JSON.stringify(toAiData(recipient), null, 2)}`,
    );
  }
  return parts.join('\n\n');
};

// Anything an AI gets wrong in a detail falls back; only a title is a must.
const text = z.string().catch('');
const price = z.number().nonnegative().nullable().catch(null);
const urls = z
  .array(z.unknown())
  .catch([])
  .transform((list) =>
    list.filter(
      (url): url is string => typeof url === 'string' && url.trim() !== '',
    ),
  );

const AiOptionSchema = z.object({
  title: z.string().trim().min(1),
  price: price.optional(),
  qty: z.number().int().min(1).catch(1).optional(),
  likelihood: z.number().catch(5).optional(),
  category: z.enum(categoryKeys).optional().catch(undefined),
  notes: text.optional(),
  links: urls.optional(),
  variants: z
    .array(z.unknown())
    .catch([])
    .optional()
    .transform((list) =>
      (list ?? []).flatMap((entry) => {
        const parsed = z
          .object({
            title: z.string().trim().min(1),
            price: price.optional(),
            links: urls.optional(),
            notes: text.optional(),
          })
          .safeParse(entry);
        return parsed.success ? [parsed.data] : [];
      }),
    ),
});

const toLinks = (list: string[] = []) =>
  list.map((url) => ({ id: createId(), label: '', url: url.trim() }));

/** The JSON in an answer: in a code block, or the outermost brackets. */
const findJson = (answer: string): unknown => {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(answer);
  const candidates = [fenced?.[1] ?? '', answer];
  for (const candidate of candidates) {
    const start = candidate.search(/[[{]/);
    if (start === -1) {
      continue;
    }
    const end = Math.max(
      candidate.lastIndexOf('}'),
      candidate.lastIndexOf(']'),
    );
    try {
      return JSON.parse(candidate.slice(start, end + 1));
    } catch {
      // Not JSON there; try the next place.
    }
  }
  return null;
};

/**
 * The gift options in an AI's answer, ready to add to a card. It takes the
 * whole exchange object, a list of options, or a single option, and skips
 * any option without a title. Nothing usable gives an empty list.
 */
export const parseAiOptions = (answer: string): IdeaDraft[] => {
  const json = findJson(answer);
  const list =
    Array.isArray(json) ? json
    : typeof json === 'object' && json !== null && 'options' in json ?
      json.options
    : [json];
  if (!Array.isArray(list)) {
    return [];
  }
  return list.flatMap((entry) => {
    const parsed = AiOptionSchema.safeParse(entry);
    if (!parsed.success) {
      return [];
    }
    const option = parsed.data;
    const likelihood = Math.min(
      10,
      Math.max(1, Math.round(option.likelihood ?? 5)),
    );
    return [
      {
        ...createIdeaDraft(),
        title: option.title,
        price: option.price ?? 0,
        qty: option.qty ?? 1,
        likelihood,
        category: option.category ?? guessCategory(option.title),
        notes: option.notes ?? '',
        links: toLinks(option.links),
        variants: option.variants.map((variant) => ({
          id: createId(),
          title: variant.title,
          price: variant.price ?? 0,
          links: toLinks(variant.links),
          notes: variant.notes ?? '',
        })),
      },
    ];
  });
};
