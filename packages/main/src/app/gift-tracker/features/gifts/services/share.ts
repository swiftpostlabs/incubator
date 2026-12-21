import { z } from 'zod';
import { mergeData } from '../../../../../features/google-drive-sync/services/mergeData.ts';
import type {
  MergeAnswers,
  MergeConflict,
} from '../../../../../features/google-drive-sync/types.ts';
import { categoryKeys, labelKeys, rejectionReasonKeys } from '../constants.ts';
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
import { createId } from '../utils/gifts.ts';
import { giftMergeRules } from './mergeRules.ts';
import { resolveGiftData, storeGiftData } from './pool.ts';
import { addTheme } from './themes.ts';

/**
 * A card in a link, so it can be shared without sharing an account: short
 * keys, defaults left out, and ids shortened, then compressed into the part of
 * the address after `#`, which browsers never send to the site. The ids of the
 * card and its options stay, so a link that comes back merges into the same
 * card. Variants, links and deliveries are matched by name instead.
 */

/** The version in the address, `#c1=…`, so a later form can still read this one. */
export const SHARE_PREFIX = 'c1=';

const SharedVariantSchema = z.object({
  t: z.string(),
  $: z.number().optional(),
  c: z.enum(categoryKeys).optional(),
  m: z.string().optional(),
  l: z.array(z.string()).optional(),
});

const SharedOptionSchema = z.object({
  i: z.string(),
  t: z.string(),
  $: z.number().optional(),
  q: z.number().optional(),
  k: z.number().optional(),
  s: z.literal(1).optional(),
  c: z.enum(categoryKeys).optional(),
  r: z.literal(1).optional(),
  /** The theme's name: themes are matched by name on the other side. */
  h: z.string().optional(),
  b: z.array(z.enum(labelKeys)).optional(),
  m: z.string().optional(),
  l: z.array(z.string()).optional(),
  v: z.array(SharedVariantSchema).optional(),
  /** The chosen variant's place in `v`. */
  w: z.number().int().optional(),
  d: z.array(z.tuple([z.string(), z.number()])).optional(),
  /** The picked delivery's place in `d`. */
  e: z.number().int().optional(),
  /** What the picked delivery cost this card. */
  f: z.number().optional(),
  a: z.number().optional(),
  x: z.enum(rejectionReasonKeys).optional(),
  // Personal, only when the link includes it.
  pn: z.string().optional(),
  bd: z.string().optional(),
  gd: z.string().optional(),
  as: z.array(z.string()).optional(),
});

export const SharedCardSchema = z.object({
  i: z.string(),
  n: z.string(),
  y: z.number().int(),
  p: z.array(z.string()),
  r: z.literal(1).optional(),
  /** 1 when the link carries the personal details below and in each option. */
  x: z.literal(1).optional(),
  m: z.string().optional(),
  g: z.number().optional(),
  o: z.array(SharedOptionSchema),
});

export type SharedCard = z.infer<typeof SharedCardSchema>;
export type SharedOption = z.infer<typeof SharedOptionSchema>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT_UUID = /^[A-Za-z0-9_-]{22}$/;
/** Marks an id kept as it is, so it is never read as a shortened one. */
const RAW = '!';

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const fromBase64Url = (text: string) => {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

/** A UUID's 16 bytes in 22 characters instead of 36; any other id as it is. */
export const shortenId = (id: string) => {
  if (!UUID.test(id)) {
    return RAW + id;
  }
  const hex = id.replace(/-/g, '');
  const bytes = Uint8Array.from({ length: 16 }, (_, index) =>
    parseInt(hex.slice(index * 2, index * 2 + 2), 16),
  );
  return toBase64Url(bytes);
};

export const expandId = (short: string) => {
  if (short.startsWith(RAW)) {
    return short.slice(RAW.length);
  }
  if (!SHORT_UUID.test(short)) {
    return short;
  }
  const hex = [...fromBase64Url(short)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
};

/** Leaves a value out when it is the default, so the link stays short. */
const unless = <TValue>(value: TValue, fallback: TValue) =>
  JSON.stringify(value) === JSON.stringify(fallback) ? undefined : value;

const urls = (links: IdeaLink[]) =>
  unless(
    links.map(({ url }) => url).filter((url) => url !== ''),
    [],
  );

const toSharedOption = (
  idea: Idea,
  data: GiftData,
  isPersonal: boolean,
): SharedOption => {
  const chosenIndex = idea.variants.findIndex(
    ({ id }) => id === idea.chosenVariant,
  );
  const deliveryIndex = idea.deliveries.findIndex(
    ({ id }) => id === idea.deliveryId,
  );
  const theme = data.themes.find(({ id }) => id === idea.themeId);
  const option: SharedOption = {
    i: shortenId(idea.id),
    t: idea.title,
    $: unless(idea.price, 0),
    q: unless(idea.qty, 1),
    k: unless(idea.likelihood, 5),
    s: idea.selected ? 1 : undefined,
    c: unless(idea.category, 'NONE'),
    r: idea.isResearched ? 1 : undefined,
    h: theme?.name,
    b: unless(idea.labels, []),
    m: unless(idea.notes, ''),
    l: urls(idea.links),
    v: unless(
      idea.variants.map((variant) => ({
        t: variant.title,
        $: unless(variant.price, 0),
        c: unless(variant.category, 'NONE'),
        m: unless(variant.notes, ''),
        l: urls(variant.links),
      })),
      [],
    ),
    w: chosenIndex < 0 ? undefined : chosenIndex,
    d: unless(
      idea.deliveries.map(
        ({ label, amount }) => [label, amount] as [string, number],
      ),
      [],
    ),
    e: deliveryIndex < 0 ? undefined : deliveryIndex,
    f: unless(idea.deliveryCost, 0),
    a: unless(idea.appreciation, 0),
    x: unless(idea.rejectionReason, ''),
  };
  if (isPersonal) {
    Object.assign(option, {
      pn: unless(idea.personNotes, ''),
      bd: unless(idea.boughtDate, ''),
      gd: unless(idea.deliveryDate, ''),
      as: idea.assignees ?? undefined,
    });
  }
  return JSON.parse(JSON.stringify(option)) as SharedOption;
};

/**
 * The card as a link carries it. Without `isPersonal`, what is noted about
 * the people is left out: the card's and each option's notes for them, the
 * budget, dates and who an option is for.
 */
export const toSharedCard = (
  data: GiftData,
  recipientId: string,
  isPersonal: boolean,
): SharedCard | null => {
  const card = data.recipients.find(({ id }) => id === recipientId);
  if (!card) {
    return null;
  }
  const shared: SharedCard = {
    i: shortenId(card.id),
    n: card.name,
    y: card.year,
    p: card.members,
    r: card.isResearched ? 1 : undefined,
    x: isPersonal ? 1 : undefined,
    m: isPersonal ? unless(card.notes, '') : undefined,
    g: isPersonal ? unless(card.targetBudget, 0) : undefined,
    o: card.ideas.map((idea) => toSharedOption(idea, data, isPersonal)),
  };
  return JSON.parse(JSON.stringify(shared)) as SharedCard;
};

const pipeText = async (
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
) =>
  new Uint8Array(
    await new Response(
      new Blob([bytes as BlobPart]).stream().pipeThrough(stream),
    ).arrayBuffer(),
  );

/** The card compressed into address-safe text, after the version prefix. */
export const encodeSharedCard = async (card: SharedCard) =>
  SHARE_PREFIX +
  toBase64Url(
    await pipeText(
      new TextEncoder().encode(JSON.stringify(card)),
      new CompressionStream('deflate-raw'),
    ),
  );

/** The card in an address's `#` part, or null when it is not one. */
export const decodeSharedCard = async (
  hash: string,
): Promise<SharedCard | null> => {
  const text = hash.replace(/^#/, '');
  if (!text.startsWith(SHARE_PREFIX)) {
    return null;
  }
  try {
    const json = new TextDecoder().decode(
      await pipeText(
        fromBase64Url(text.slice(SHARE_PREFIX.length)),
        new DecompressionStream('deflate-raw'),
      ),
    );
    const parsed = SharedCardSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

/** Links by address, keeping the ids of those this side has already. */
const toLinks = (shared: string[] | undefined, known: IdeaLink[]) =>
  (shared ?? []).map(
    (url): IdeaLink =>
      known.find((link) => link.url === url) ?? {
        id: createId(),
        label: '',
        url,
      },
  );

const toDeliveries = (
  shared: Array<[string, number]> | undefined,
  known: Delivery[],
) =>
  (shared ?? []).map(
    ([label, amount]): Delivery => ({
      id: known.find((delivery) => delivery.label === label)?.id ?? createId(),
      label,
      amount,
    }),
  );

const pickKeys = (idea: Idea, keys: readonly (keyof Idea)[]) =>
  Object.fromEntries(keys.map((key) => [key, idea[key]]));

/**
 * Variants by name, keeping this side's ids and per-card fields; a new one
 * starts like the option, as on a card.
 */
const toVariants = (
  option: SharedOption,
  known: Idea | undefined,
  idea: Idea,
) =>
  (option.v ?? []).map((variant): Variant => {
    const match = known?.variants.find(({ title }) => title === variant.t);
    return VariantSchema.parse({
      ...pickKeys(idea, describingFieldKeys),
      ...match,
      id: match?.id ?? createId(),
      title: variant.t,
      price: variant.$ ?? 0,
      category: variant.c ?? 'NONE',
      notes: variant.m ?? '',
      links: toLinks(variant.l, match?.links ?? []),
    });
  });

/**
 * The shared card as this side shows it, with the themes it names added.
 * `known` is this side's copy of the card, when it has one: its variants,
 * links and deliveries of the same names keep their ids, and what the link
 * left out as personal stays as it is here.
 */
export const fromSharedCard = (
  data: GiftData,
  shared: SharedCard,
): { data: GiftData; card: Recipient } => {
  const id = expandId(shared.i);
  const known = data.recipients.find((card) => card.id === id);
  let next = data;
  const themeIdOf = (name: string | undefined) => {
    if (name === undefined) {
      return '';
    }
    const added = addTheme(next, name);
    next = added.data;
    return added.themeId;
  };
  const isPersonal = shared.x === 1;
  const ideas = shared.o.map((option): Idea => {
    const ideaId = expandId(option.i);
    const before = known?.ideas.find((idea) => idea.id === ideaId);
    const deliveries = toDeliveries(option.d, before?.deliveries ?? []);
    const idea = IdeaSchema.parse({
      ...before,
      id: ideaId,
      itemId: before?.itemId ?? '',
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
      links: toLinks(option.l, before?.links ?? []),
      variants: [],
      chosenVariant: '',
      deliveries,
      deliveryId:
        option.e === undefined ? '' : (deliveries[option.e]?.id ?? ''),
      deliveryCost: option.f ?? 0,
      appreciation: option.a ?? 0,
      rejectionReason: option.x ?? '',
      ...(isPersonal ?
        {
          personNotes: option.pn ?? '',
          boughtDate: option.bd ?? '',
          deliveryDate: option.gd ?? '',
          assignees: option.as ?? null,
        }
      : {
          personNotes: before?.personNotes ?? '',
          boughtDate: before?.boughtDate ?? '',
          deliveryDate: before?.deliveryDate ?? '',
          assignees: before?.assignees ?? null,
        }),
    });
    // The option shows its chosen variant, so that variant takes the
    // option's values, as the card had them.
    const variants = toVariants(option, before, idea).map((variant, index) =>
      index === option.w ?
        { ...variant, ...pickKeys(idea, sharedFieldKeys) }
      : variant,
    );
    const chosen = option.w === undefined ? undefined : variants[option.w];
    return { ...idea, variants, chosenVariant: chosen?.id ?? '' };
  });
  const card: Recipient = {
    id,
    name: shared.n,
    members: shared.p.length > 0 ? shared.p : [shared.n],
    year: shared.y,
    ideas,
    isArchived: known?.isArchived ?? false,
    isResearched: shared.r === 1,
    notes: isPersonal ? (shared.m ?? '') : (known?.notes ?? ''),
    targetBudget: isPersonal ? (shared.g ?? 0) : (known?.targetBudget ?? 0),
  };
  return { data: next, card };
};

/** The card's id in a link. */
export const sharedCardId = (shared: SharedCard) => expandId(shared.i);

/** Adds a shared card this side does not have, with the same ids. */
export const addSharedCard = (data: GiftData, shared: SharedCard): GiftData => {
  if (data.recipients.some(({ id }) => id === sharedCardId(shared))) {
    return data;
  }
  const { data: next, card } = fromSharedCard(data, shared);
  return { ...next, recipients: [...next.recipients, card] };
};

const withCard = (stored: StoredGiftData, shared: SharedCard) => {
  const view = resolveGiftData(stored);
  const { data, card } = fromSharedCard(view, shared);
  return storeGiftData(stored, {
    ...data,
    recipients: data.recipients.map((other) =>
      other.id === card.id ? card : other,
    ),
  });
};

export type SharedMerge =
  | { kind: 'merged'; data: StoredGiftData }
  | { kind: 'conflict'; conflicts: MergeConflict[] };

/**
 * Merges a shared card into this side's copy of it, as Drive merges two
 * devices: what changed on one side only is taken, and what both changed
 * differently is a conflict for `answers`. `base` is the copy the two sides
 * last passed each other, when this device kept it; without one, every
 * difference is a conflict.
 */
export const mergeSharedCard = ({
  stored,
  shared,
  base,
  answers = {},
}: {
  stored: StoredGiftData;
  shared: SharedCard;
  base: SharedCard | null;
  answers?: MergeAnswers;
}): SharedMerge => {
  const copies = {
    base:
      base && sharedCardId(base) === sharedCardId(shared) ?
        withCard(stored, base)
      : null,
    local: stored,
    remote: withCard(stored, shared),
  };
  const prepared = giftMergeRules.prepare(copies);
  const { data, conflicts } = mergeData({
    ...prepared,
    linked: giftMergeRules.linked,
    whole: giftMergeRules.whole,
    answers,
  });
  return conflicts.length > 0 ?
      { kind: 'conflict', conflicts }
    : { kind: 'merged', data: prepared.finish(data) };
};
