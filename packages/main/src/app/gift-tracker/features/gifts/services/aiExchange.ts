import { z } from 'zod';
import {
  CURRENCY,
  categoryKeys,
  labelKeys,
  rejectionReasonKeys,
} from '../constants.ts';
import { createIdeaDraft } from '../types.ts';
import type {
  Idea,
  IdeaDraft,
  IdeaLink,
  Recipient,
  Theme,
  Variant,
} from '../types.ts';
import { guessCategory } from '../utils/category.ts';
import { createId, createVariant } from '../utils/gifts.ts';
import { findTheme } from './themes.ts';

const STATUS_VALUES = rejectionReasonKeys.map((key) => `"${key}"`).join(' | ');
const LABEL_VALUES = labelKeys.map((key) => `"${key}"`).join(' | ');

/**
 * The shape gift options take on their way to and from an AI chat. It never
 * holds the person's name, and their notes only when asked. Ids are there so
 * an answer can update the options it was given, since titles change; it
 * leaves out dates, which an AI has no use for.
 */
export const AI_FORMAT = `{
  "budget": number | null,    // target budget in ${CURRENCY}; null when not set
  "about": string,            // notes about the person, Markdown; may be absent
  "themes": [{                // headings that group options, such as "Books" or one gift's editions
    "id": string,
    "name": string
  }],
  "options": [{
    "id": string,             // keep it to update this option; leave it out for a new one.
                              // An update needs only the id and what changes, such as new variants.
    "title": string,          // the gift, in a few words
    "price": number | null,   // unit price in ${CURRENCY}; null when unknown
    "qty": number,            // how many; 1 when left out
    "likelihood": number,     // 1-10: how likely the person is to like it
    "category": ${categoryKeys.map((key) => `"${key}"`).join(' | ')},
    "status": ${STATUS_VALUES},
                              // "" when still open; otherwise why it is ruled out
    "theme": string,          // a theme's id, or a name for a new one; "" for none
    "labels": (${LABEL_VALUES})[],
                              // marks among the options, such as the one you recommend
    "notes": string,          // Markdown, about the gift itself: shared by everyone it is listed for
    "personNotes": string,    // Markdown, why it does or does not suit this person; may be absent
    "links": string[],        // web addresses, such as shops or reviews
    "variants": [{            // brands, models or shops of the same gift
      "id": string,           // keep it to update this variant; an update needs only the id and
                              // what changes. Without an id, the same title updates it too.
      "title": string,        // needed for a new variant
      "price": number | null,
      "qty": number,          // as for options; the option's when left out
      "likelihood": number,
      "category": string,
      "status": string,       // as for options
      "links": string[],
      "notes": string
    }],
    "chosen": boolean         // already picked as the gift; ignored in answers
  }]
}

How an answer is applied:
- An option or variant with an unknown id is added, and so is a variant without an id whose
  title is not on the option yet. Nothing is ever removed.
- A title sent in an update renames the option or variant.
- price: only a number above 0 changes it; null or 0 keeps the old price.
- notes and personNotes: replace the old ones, so send them whole, rewritten as they should now
  read. Leave them out to keep the old ones.
- theme: a name is matched to the themes there, whatever its case; an unknown one adds a theme.
  Leave it out to keep the option's theme.
- about: added after the notes about the person.
- status: set it to rule an option or variant out, or "" to open it again.
- labels: replace the option's labels, so send them whole; [] takes them all away. Leave them
  out to keep them.
- links: new addresses are added; none are removed.
- "budget" and "chosen" are read-only: answers do not change them.
- Do not pick the gift, in "chosen" or in notes: rank options and variants by likelihood, and
  mark the one you recommend with the "recommended" label.`;

/** No price is stored as 0, which in the exchange is null. */
const toPrice = (price: number) => (price > 0 ? price : null);

const toUrls = (links: { url: string }[]) =>
  links.map(({ url }) => url).filter((url) => url !== '');

export interface AiDataOptions {
  /** The person's notes can be personal, so they go only when asked, with
   * the notes on how each option suits them. */
  isAboutIncluded?: boolean;
  /** Every theme; only those of the options shared are sent. */
  themes?: Theme[];
  /** The options to share; all when left out. */
  ideaIds?: string[];
  /** The variants to share, of the options shared; all when left out. */
  variantIds?: string[];
}

/** A card's data in the exchange shape: never the person's name. */
export const toAiData = (
  recipient: Recipient,
  {
    isAboutIncluded = false,
    themes = [],
    ideaIds,
    variantIds,
  }: AiDataOptions = {},
) => {
  const ideas = recipient.ideas.filter(
    (idea) => ideaIds?.includes(idea.id) ?? true,
  );
  const used = new Set(ideas.map(({ themeId }) => themeId));
  return {
    budget: toPrice(recipient.targetBudget),
    ...(isAboutIncluded && recipient.notes !== '' ?
      { about: recipient.notes }
    : {}),
    themes: themes
      .filter(({ id }) => used.has(id))
      .map(({ id, name }) => ({ id, name })),
    options: ideas.map((idea) => ({
      id: idea.id,
      title: idea.title,
      price: toPrice(idea.price),
      qty: idea.qty,
      likelihood: idea.likelihood,
      category: idea.category,
      status: idea.rejectionReason,
      theme: themes.some(({ id }) => id === idea.themeId) ? idea.themeId : '',
      labels: idea.labels,
      notes: idea.notes,
      ...(isAboutIncluded && idea.personNotes !== '' ?
        { personNotes: idea.personNotes }
      : {}),
      links: toUrls(idea.links),
      variants: idea.variants
        .filter((variant) => variantIds?.includes(variant.id) ?? true)
        .map((variant) => ({
          id: variant.id,
          title: variant.title,
          price: toPrice(variant.price),
          qty: variant.qty,
          likelihood: variant.likelihood,
          category: variant.category,
          status: variant.rejectionReason,
          links: toUrls(variant.links),
          notes: variant.notes,
        })),
      chosen: idea.selected,
    })),
  };
};

/**
 * A prompt: the words that say what to do, then the format and, when a card
 * is given, its data. The words come translated from the caller.
 */
export const buildAiPrompt = (
  intro: string,
  labels: { format: string; data: string },
  recipient?: Recipient,
  options?: AiDataOptions,
): string => {
  const parts = [intro, `${labels.format}\n${AI_FORMAT}`];
  if (recipient !== undefined) {
    parts.push(
      `${labels.data}\n${JSON.stringify(toAiData(recipient, options), null, 2)}`,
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

const id = z.string().trim().min(1).optional().catch(undefined);

const describing = {
  qty: z.number().int().min(1).catch(1).optional(),
  likelihood: z.number().catch(5).optional(),
  category: z.enum(categoryKeys).optional().catch(undefined),
  status: z.enum(rejectionReasonKeys).optional().catch(undefined),
};

const AiVariantSchema = z.object({
  id,
  // Needed for a new variant; an update by id or title may leave it out.
  title: z.string().trim().min(1).optional().catch(undefined),
  price: price.optional(),
  ...describing,
  links: urls.optional(),
  notes: text.optional(),
});

const AiOptionSchema = z.object({
  id,
  // Needed for a new option; an update by id may send only what changes.
  title: z.string().trim().min(1).optional().catch(undefined),
  price: price.optional(),
  ...describing,
  theme: z.string().optional().catch(undefined),
  labels: z
    .array(z.unknown())
    .optional()
    .catch(undefined)
    .transform((list) =>
      list === undefined ? undefined : (
        labelKeys.filter((key) => list.includes(key))
      ),
    ),
  notes: text.optional(),
  personNotes: text.optional(),
  links: urls.optional(),
  variants: z
    .array(z.unknown())
    .catch([])
    .optional()
    .transform((list) =>
      (list ?? []).flatMap((entry) => {
        const parsed = AiVariantSchema.safeParse(entry);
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

type AiOption = z.infer<typeof AiOptionSchema>;
type AiVariant = AiOption['variants'][number];

/** The options in an answer, as the AI gave them; fields it left out stay out. */
const readAiOptions = (json: unknown): AiOption[] => {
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
    return parsed.success ? [parsed.data] : [];
  });
};

const clampLikelihood = (likelihood: number) =>
  Math.min(10, Math.max(1, Math.round(likelihood)));

/** A new variant: what the AI left out comes from its option. */
const toVariant = (
  variant: AiVariant & { title: string },
  option: Partial<Idea>,
): Variant =>
  createVariant(option, {
    title: variant.title,
    price: variant.price ?? 0,
    ...(variant.qty !== undefined && { qty: variant.qty }),
    ...(variant.likelihood !== undefined && {
      likelihood: clampLikelihood(variant.likelihood),
    }),
    ...(variant.category !== undefined && { category: variant.category }),
    ...(variant.status !== undefined && { rejectionReason: variant.status }),
    links: toLinks(variant.links),
    notes: variant.notes ?? '',
  });

const toDraft = (
  option: AiOption,
  title: string,
  themeId: string | undefined,
): IdeaDraft => {
  const draft: IdeaDraft = {
    ...createIdeaDraft(),
    title,
    themeId: themeId ?? '',
    price: option.price ?? 0,
    qty: option.qty ?? 1,
    likelihood: clampLikelihood(option.likelihood ?? 5),
    category: option.category ?? guessCategory(title),
    rejectionReason: option.status ?? '',
    notes: option.notes ?? '',
    personNotes: option.personNotes ?? '',
    labels: option.labels ?? [],
    links: toLinks(option.links),
  };
  return {
    ...draft,
    variants: option.variants.flatMap(({ title, ...variant }) =>
      title === undefined ? [] : [toVariant({ ...variant, title }, draft)],
    ),
  };
};

/**
 * An answer's notes replace the old ones, so a stale verdict can be taken
 * back; the preview shows both before anything is applied. Empty notes keep
 * the old ones.
 */
const replaceNotes = (current: string, incoming: string | undefined) => {
  const next = incoming?.trim() ?? '';
  return next === '' || next === current.trim() ? current : next;
};

/** Text added to the notes, unless they hold it already. */
const appendNotes = (current: string, incoming: string | undefined) => {
  const next = incoming?.trim() ?? '';
  if (next === '' || current.includes(next)) {
    return current;
  }
  return current.trim() === '' ? next : `${current.trimEnd()}\n\n${next}`;
};

/** New addresses are added; the ones there stay. */
const mergeLinks = (current: IdeaLink[], incoming: string[] = []) => {
  const known = new Set(current.map(({ url }) => url.trim()));
  const added = incoming.filter((url) => !known.has(url.trim()));
  return added.length === 0 ? current : [...current, ...toLinks(added)];
};

/** A price only changes to a known one. */
const mergePrice = (current: number, incoming: number | null | undefined) =>
  incoming !== null && incoming !== undefined && incoming > 0 ?
    incoming
  : current;

const isSame = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

const sameTitle = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Variants are matched by id, or, when the id is missing or unknown, by the
 * same title: an AI that never saw the ids would otherwise add them again.
 * Each variant on the card is matched once at most.
 */
const mergeVariants = (idea: Idea, incoming: AiVariant[]) => {
  const current = idea.variants;
  let isChanged = false;
  const added: Variant[] = [];
  const merged = new Map<string, Variant>();
  const isFree = (variant: Variant) => !merged.has(variant.id);
  for (const variant of incoming) {
    const { title } = variant;
    const existing =
      current.find((other) => other.id === variant.id && isFree(other)) ??
      (title === undefined ? undefined : (
        current.find((other) => sameTitle(other.title, title) && isFree(other))
      ));
    if (existing === undefined) {
      // A new variant needs a name; without one there is nothing to add.
      if (title !== undefined) {
        added.push(toVariant({ ...variant, title }, idea));
        isChanged = true;
      }
      continue;
    }
    const next: Variant = {
      ...existing,
      title: title ?? existing.title,
      price: mergePrice(existing.price, variant.price),
      qty: variant.qty ?? existing.qty,
      likelihood:
        variant.likelihood === undefined ?
          existing.likelihood
        : clampLikelihood(variant.likelihood),
      category: variant.category ?? existing.category,
      rejectionReason: variant.status ?? existing.rejectionReason,
      notes: replaceNotes(existing.notes, variant.notes),
      links: mergeLinks(existing.links, variant.links),
    };
    isChanged ||= (Object.keys(next) as Array<keyof Variant>).some(
      (key) => next[key] !== existing[key],
    );
    merged.set(existing.id, next);
  }
  const variants = [
    ...current.map((variant) => merged.get(variant.id) ?? variant),
    ...added,
  ];
  return isChanged ? variants : current;
};

export const aiFields = [
  'title',
  'price',
  'qty',
  'likelihood',
  'category',
  'rejectionReason',
  'labels',
  'themeId',
  'notes',
  'personNotes',
  'links',
  'variants',
] as const;
export type AiField = (typeof aiFields)[number];

/** Fields of the gift itself: changing them changes every card it is on. */
export const sharedAiFields: readonly AiField[] = [
  'title',
  'category',
  'themeId',
  'notes',
  'links',
  'variants',
];

export interface AiUpdate {
  ideaId: string;
  /** The title before the update, to say which option it is. */
  title: string;
  changes: Partial<Idea>;
  fields: AiField[];
  /** Notes the update rewrites, the option's and its variants', to compare. */
  replacedNotes: ReplacedNotes[];
}

export interface ReplacedNotes {
  /** The option's or variant's title. */
  title: string;
  before: string;
  after: string;
  /** The notes on how the option suits the person, not the gift's own. */
  isPersonal?: boolean;
}

export interface AiPlan {
  /** Options found in the answer at all, changed or not. */
  foundCount: number;
  /** Themes the answer names that do not exist yet, to add first. */
  themes: Theme[];
  added: IdeaDraft[];
  updated: AiUpdate[];
  /** The person's notes with the answer's `about` added; null when unchanged. */
  about: string | null;
}

/**
 * The theme an answer names: by id, or by name, which matches however it is
 * written. An unknown name makes a theme, once per answer. Undefined keeps
 * the option's theme.
 */
const makeThemeResolver =
  (known: Theme[], created: Theme[], makeId: () => string) =>
  (value: string | undefined) => {
    const trimmed = value?.trim();
    if (trimmed === undefined || trimmed === '') {
      return trimmed;
    }
    const all = [...known, ...created];
    const found =
      all.find(({ id }) => id === trimmed) ?? findTheme(all, trimmed);
    if (found) {
      return found.id;
    }
    const theme: Theme = { id: makeId(), name: trimmed, notes: '', links: [] };
    created.push(theme);
    return theme.id;
  };

/** What an answer changes in one option, field by field. */
const planUpdate = (
  idea: Idea,
  option: AiOption,
  themeId: string | undefined,
): AiUpdate => {
  const next = {
    title: option.title ?? idea.title,
    price: mergePrice(idea.price, option.price),
    qty: option.qty ?? idea.qty,
    likelihood:
      option.likelihood === undefined ?
        idea.likelihood
      : clampLikelihood(option.likelihood),
    category: option.category ?? idea.category,
    rejectionReason: option.status ?? idea.rejectionReason,
    themeId: themeId ?? idea.themeId,
    // The same labels in another order are no change.
    labels:
      option.labels === undefined || isSame(option.labels, idea.labels) ?
        idea.labels
      : option.labels,
    notes: replaceNotes(idea.notes, option.notes),
    personNotes: replaceNotes(idea.personNotes, option.personNotes),
    links: mergeLinks(idea.links, option.links),
    variants: mergeVariants(idea, option.variants),
  };
  const fields = aiFields.filter((field) => next[field] !== idea[field]);
  const changes: Partial<Idea> = Object.fromEntries(
    fields.map((field) => [field, next[field]]),
  );
  // New notes on an empty field replace nothing, so they need no comparing.
  const replacedNotes: ReplacedNotes[] = [
    { title: idea.title, before: idea.notes, after: next.notes },
    {
      title: idea.title,
      before: idea.personNotes,
      after: next.personNotes,
      isPersonal: true,
    },
    ...idea.variants.flatMap((variant) => {
      const after = next.variants.find(({ id }) => id === variant.id)?.notes;
      return after === undefined ?
          []
        : [{ title: variant.title, before: variant.notes, after }];
    }),
  ].filter(({ before, after }) => before.trim() !== '' && before !== after);
  return { ideaId: idea.id, title: idea.title, changes, fields, replacedNotes };
};

/**
 * What an AI's answer would do to a card. An option with the id of one on
 * the card updates it; any other option is added. Nothing is removed, and
 * whether an option is chosen, researched or bought stays as it is. Its
 * `about` is added to the person's notes.
 */
export const planAiChanges = (
  recipient: Recipient,
  answer: string,
  themes: Theme[] = [],
  makeId: () => string = createId,
): AiPlan => {
  const json = findJson(answer);
  const options = readAiOptions(json);
  const answerAbout =
    typeof json === 'object' && json !== null && 'about' in json ?
      json.about
    : undefined;
  const nextAbout = appendNotes(
    recipient.notes,
    typeof answerAbout === 'string' ? answerAbout : undefined,
  );
  const about = nextAbout === recipient.notes ? null : nextAbout;
  const byId = new Map(recipient.ideas.map((idea) => [idea.id, idea]));
  const seen = new Set<string>();
  const newThemes: Theme[] = [];
  const resolveTheme = makeThemeResolver(themes, newThemes, makeId);
  const added: IdeaDraft[] = [];
  const updated: AiUpdate[] = [];
  let foundCount = 0;
  for (const option of options) {
    const idea = option.id === undefined ? undefined : byId.get(option.id);
    // An unknown id, or one already used in this answer, is a new option,
    // which needs a title.
    if (idea === undefined || seen.has(idea.id)) {
      if (option.title !== undefined) {
        added.push(toDraft(option, option.title, resolveTheme(option.theme)));
        foundCount += 1;
      }
      continue;
    }
    foundCount += 1;
    seen.add(idea.id);
    const update = planUpdate(idea, option, resolveTheme(option.theme));
    if (update.fields.length > 0) {
      updated.push(update);
    }
  }
  // Facts about the person count as found, even with no options.
  // A theme only an unchanged option named is not worth adding.
  const usedThemes = new Set([
    ...added.map(({ themeId }) => themeId),
    ...updated.map(({ changes }) => changes.themeId),
  ]);
  return {
    foundCount: foundCount + (about === null ? 0 : 1),
    themes: newThemes.filter(({ id }) => usedThemes.has(id)),
    added,
    updated,
    about,
  };
};
