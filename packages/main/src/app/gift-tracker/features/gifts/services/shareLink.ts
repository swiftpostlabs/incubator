import { z } from 'zod';
import { categoryKeys, labelKeys, rejectionReasonKeys } from '../constants.ts';
import type { Delivery, GiftData, Idea, IdeaLink, Variant } from '../types.ts';

/**
 * Cards in a link or a file, so they can be shared without sharing an account: one
 * option, a card, or a person's cards of every year. Short keys, defaults left
 * out, and ids shortened, then compressed into the part of the address after
 * `#`, which browsers never send to the site. The ids of cards and options
 * stay, so a link that comes back merges into the same cards
 * (`shareMerge.ts`). Variants, links and deliveries are matched by name.
 */

/** The version in the address, `#c2=…`: `c1` held a single card. */
const SHARE_PREFIX = 'c2=';
const SINGLE_CARD_PREFIX = 'c1=';

/** How many of the newest versions of a card a link always names. */
const NAMED_VERSIONS = 6;
/** How many versions a device keeps of each option, however it was sent. */
const KEPT_VERSIONS = 8;

const SharedDeliveriesSchema = z.array(z.tuple([z.string(), z.number()]));

const SharedVariantSchema = z.object({
  t: z.string(),
  $: z.number().optional(),
  c: z.enum(categoryKeys).optional(),
  m: z.string().optional(),
  l: z.array(z.string()).optional(),
  d: SharedDeliveriesSchema.optional(),
  /** Tells the variant apart when its name changes. */
  i: z.string().optional(),
  // What the card notes about it, as on an option, unless it is the chosen
  // one: that one has the option's.
  q: z.number().optional(),
  k: z.number().optional(),
  r: z.literal(1).optional(),
  a: z.number().optional(),
  x: z.enum(rejectionReasonKeys).optional(),
  e: z.number().int().optional(),
  f: z.number().optional(),
  bd: z.string().optional(),
  gd: z.string().optional(),
  as: z.array(z.string()).optional(),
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
  /** 1 when the variants tell what the card notes about each. */
  vf: z.literal(1).optional(),
  /** 1 when variants were left out, so a missing one was not deleted. */
  u: z.literal(1).optional(),
  /** The chosen variant's place in `v`. */
  w: z.number().int().optional(),
  d: SharedDeliveriesSchema.optional(),
  /** The picked delivery's place in `d`, then in the chosen variant's. */
  e: z.number().int().optional(),
  /** What the picked delivery cost this card. */
  f: z.number().optional(),
  a: z.number().optional(),
  x: z.enum(rejectionReasonKeys).optional(),
  /** The same on options of the link that show the same saved gift. */
  j: z.string().optional(),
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
  /** The release that made it; without it, `b` is not part of its stamp. */
  v: z.literal(2).optional(),
  /** 1 when options were left out, so a missing one was not deleted. */
  z: z.literal(1).optional(),
  /**
   * Stamps of the versions of this card the sender passed on or took in,
   * newest first. The first one the receiver knows too is the copy both
   * started from.
   */
  b: z.array(z.string()).optional(),
});

const SharedLinkSchema = z.object({ k: z.array(SharedCardSchema).min(1) });

export type SharedCard = z.infer<typeof SharedCardSchema>;
export type SharedOption = z.infer<typeof SharedOptionSchema>;

/** What goes into a link. */
export interface SharePick {
  cardIds: string[];
  ideaIds: string[];
  /** Every variant when left out. A chosen one always goes along. */
  variantIds?: string[];
  isPersonal: boolean;
}

/** The versions this device passed on or took in, newest first, by card id. */
export type KnownVersions = Record<string, SharedCard[] | undefined>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT_UUID = /^[A-Za-z0-9_-]{22}$/;
/** Marks an id kept as it is, so it is never read as a shortened one. */
const RAW = '!';

const toBase64Url = (bytes: Uint8Array) =>
  // Byte by byte: a long link has more than a call takes as arguments.
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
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

/** The card's id in a link. */
export const sharedCardId = (shared: SharedCard) => expandId(shared.i);

/** A short fingerprint of a text: tells versions and names apart, no secret. */
export const stampOf = (text: string) => {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ (b >>> 13);
  b = Math.imul(b ^ (b >>> 16), 3266489909) ^ (a >>> 13);
  return ((b >>> 0) * 2 ** 20 + (a >>> 12)).toString(36).slice(-8);
};

/**
 * Names a version by its content and the versions before it, in the schema's
 * key order, so both sides give a card the same stamp. With the ones before,
 * a card changed back to how it was is still a new version. Links made before
 * stamps worked so (without `v`) keep the stamp they were named by.
 */
export const versionOf = (shared: SharedCard) => {
  const card = SharedCardSchema.parse(shared);
  return stampOf(
    JSON.stringify(card.v === undefined ? { ...card, b: undefined } : card),
  );
};

const isSameContent = (a: SharedCard, b: SharedCard) =>
  versionOf({ ...a, b: undefined }) === versionOf({ ...b, b: undefined });

/** Names a variant in a link: the id read from one names the same again. */
const LINKED_ID = 's~';
export const toLinkedId = (name: string) => LINKED_ID + name;
export const nameOfId = (id: string) =>
  id.startsWith(LINKED_ID) ? id.slice(LINKED_ID.length) : stampOf(id);

/**
 * Puts a version first in a card's list, newest first. Older ones go once
 * enough newer ones hold every option they do: gifts sent one by one must not
 * push out the only version of another.
 */
export const addVersion = (known: SharedCard[], added: SharedCard) => {
  const stamp = versionOf(added);
  const counts = new Map<string, number>();
  return [added, ...known.filter((other) => versionOf(other) !== stamp)].filter(
    ({ o }, index) => {
      const isNeeded = o.some(({ i }) => (counts.get(i) ?? 0) < KEPT_VERSIONS);
      for (const { i } of o) {
        counts.set(i, (counts.get(i) ?? 0) + 1);
      }
      return isNeeded || index < KEPT_VERSIONS;
    },
  );
};

/** Leaves a value out when it is the default, so the link stays short. */
const unless = <TValue>(value: TValue, fallback: TValue) =>
  JSON.stringify(value) === JSON.stringify(fallback) ? undefined : value;

const urls = (links: IdeaLink[]) =>
  unless(
    links.map(({ url }) => url).filter((url) => url !== ''),
    [],
  );

const pairs = (deliveries: Delivery[]) =>
  unless(
    deliveries.map(({ label, amount }): [string, number] => [label, amount]),
    [],
  );

/** The deliveries an option can pick, in the order a link counts them. */
export const getPickable = (own: Delivery[], chosen: Variant | undefined) => [
  ...own,
  ...(chosen?.deliveries ?? []),
];

/** What a card notes about an option, or about one of its variants. */
const toNoted = (noted: Variant, pickable: Delivery[], isPersonal: boolean) => {
  const deliveryIndex = pickable.findIndex(({ id }) => id === noted.deliveryId);
  return {
    q: unless(noted.qty, 1),
    k: unless(noted.likelihood, 5),
    r: noted.isResearched ? (1 as const) : undefined,
    a: unless(noted.appreciation, 0),
    x: unless(noted.rejectionReason, ''),
    e: deliveryIndex < 0 ? undefined : deliveryIndex,
    f: unless(noted.deliveryCost, 0),
    ...(isPersonal && {
      bd: unless(noted.boughtDate, ''),
      gd: unless(noted.deliveryDate, ''),
      as: noted.assignees ?? undefined,
    }),
  };
};

const toSharedOption = (
  idea: Idea,
  data: GiftData,
  isPersonal: boolean,
  isRepeated: boolean,
  variantIds: string[] | undefined,
): SharedOption => {
  const variants = idea.variants.filter(
    ({ id }) => id === idea.chosenVariant || (variantIds?.includes(id) ?? true),
  );
  const chosenIndex = variants.findIndex(({ id }) => id === idea.chosenVariant);
  const deliveryIndex = getPickable(
    idea.deliveries,
    variants[chosenIndex],
  ).findIndex(({ id }) => id === idea.deliveryId);
  const theme = data.themes.find(({ id }) => id === idea.themeId);
  return {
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
      variants.map((variant, index) => ({
        i: nameOfId(variant.id),
        t: variant.title,
        $: unless(variant.price, 0),
        c: unless(variant.category, 'NONE'),
        m: unless(variant.notes, ''),
        l: urls(variant.links),
        d: pairs(variant.deliveries),
        ...(index !== chosenIndex &&
          toNoted(variant, getPickable(idea.deliveries, variant), isPersonal)),
      })),
      [],
    ),
    vf: variants.length > 0 ? 1 : undefined,
    u: variants.length < idea.variants.length ? 1 : undefined,
    w: chosenIndex < 0 ? undefined : chosenIndex,
    d: pairs(idea.deliveries),
    e: deliveryIndex < 0 ? undefined : deliveryIndex,
    f: unless(idea.deliveryCost, 0),
    a: unless(idea.appreciation, 0),
    x: unless(idea.rejectionReason, ''),
    j: isRepeated ? stampOf(idea.itemId) : undefined,
    ...(isPersonal && {
      pn: unless(idea.personNotes, ''),
      bd: unless(idea.boughtDate, ''),
      gd: unless(idea.deliveryDate, ''),
      as: idea.assignees ?? undefined,
    }),
  };
};

/** The versions that say something about what a card carries. */
const getRelevant = (shared: SharedCard, versions: SharedCard[]) =>
  versions.filter(
    ({ o }) =>
      // A whole card also says which options are gone.
      shared.z !== 1 || o.some(({ i }) => shared.o.some((own) => own.i === i)),
  );

/** The newest versions, and the newest that holds each option. */
const nameVersions = (versions: SharedCard[]) => {
  const covered = new Set<string>();
  return versions
    .filter(({ o }, index) => {
      const isFirst = o.some(({ i }) => !covered.has(i));
      o.forEach(({ i }) => covered.add(i));
      return isFirst || index < NAMED_VERSIONS;
    })
    .map(versionOf);
};

/**
 * The picked cards as a link carries them. Without `isPersonal`, what is noted
 * about the people is left out: the cards' and options' notes for them, the
 * budget, dates and who an option is for.
 */
export const toSharedCards = (
  data: GiftData,
  { cardIds, ideaIds, variantIds, isPersonal }: SharePick,
  versions: KnownVersions = {},
): SharedCard[] => {
  const cards = data.recipients
    .filter(({ id }) => cardIds.includes(id))
    .map((card) => ({
      card,
      picked: card.ideas.filter(({ id }) => ideaIds.includes(id)),
    }));
  const itemIds = cards.flatMap(({ picked }) =>
    picked.map(({ itemId }) => itemId),
  );
  return cards.map(({ card, picked }) => {
    const shared: SharedCard = {
      v: 2,
      i: shortenId(card.id),
      n: card.name,
      y: card.year,
      p: card.members,
      r: card.isResearched ? 1 : undefined,
      x: isPersonal ? 1 : undefined,
      m: isPersonal ? unless(card.notes, '') : undefined,
      g: isPersonal ? unless(card.targetBudget, 0) : undefined,
      o: picked.map((idea) =>
        toSharedOption(
          idea,
          data,
          isPersonal,
          idea.itemId !== '' &&
            itemIds.filter((id) => id === idea.itemId).length > 1,
          variantIds,
        ),
      ),
      z: picked.length < card.ideas.length ? 1 : undefined,
    };
    const known = getRelevant(shared, versions[card.id] ?? []);
    const [latest] = known;
    // The same again is the same version, not one after it.
    if (latest && isSameContent(latest, shared)) {
      return latest;
    }
    const named: SharedCard = {
      ...shared,
      b: unless(nameVersions(known), []),
    };
    // Drops the undefined ones, as the link does.
    return JSON.parse(JSON.stringify(named)) as SharedCard;
  });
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

/** The cards compressed into address-safe text, after the version prefix. */
export const encodeSharedCards = async (cards: SharedCard[]) =>
  SHARE_PREFIX +
  toBase64Url(
    await pipeText(
      new TextEncoder().encode(JSON.stringify({ k: cards })),
      new CompressionStream('deflate-raw'),
    ),
  );

/** What a shared file says it is, so it is not mistaken for a backup. */
const FILE_FORMAT = 'gift-tracker-share';

/** The cards as a file holds them: the link's content, without its limits. */
export const toSharedFile = (cards: SharedCard[]) => ({
  format: FILE_FORMAT,
  version: 2,
  k: cards,
});

/** The cards in a shared file, or null when it is another kind of file. */
export const parseSharedFile = (value: unknown): SharedCard[] | null => {
  const parsed = SharedLinkSchema.extend({
    format: z.literal(FILE_FORMAT),
    version: z.literal(2),
  }).safeParse(value);
  return parsed.success ? parsed.data.k : null;
};

/** The cards in an address's `#` part, or null when it holds none. */
export const decodeSharedCards = async (
  hash: string,
): Promise<SharedCard[] | null> => {
  const text = hash.replace(/^#/, '');
  const prefix = [SHARE_PREFIX, SINGLE_CARD_PREFIX].find((start) =>
    text.startsWith(start),
  );
  if (prefix === undefined) {
    return null;
  }
  try {
    const json: unknown = JSON.parse(
      new TextDecoder().decode(
        await pipeText(
          fromBase64Url(text.slice(prefix.length)),
          new DecompressionStream('deflate-raw'),
        ),
      ),
    );
    const parsed = SharedLinkSchema.safeParse(
      prefix === SINGLE_CARD_PREFIX ? { k: [json] } : json,
    );
    return parsed.success ? parsed.data.k : null;
  } catch {
    return null;
  }
};
