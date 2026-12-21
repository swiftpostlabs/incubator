import { z } from 'zod';
import {
  describingFieldKeys,
  GIFT_SCHEMA_VERSION,
  GiftDataV7Schema,
  RecipientSchema,
  sharedFieldKeys,
  StoredGiftDataSchema,
} from '../types.ts';
import type { StoredGiftData } from '../types.ts';
import { getBudgetEstimate } from '../utils/budget.ts';
import {
  getAssignees,
  mapAssignees,
  membersFromName,
  withChosenVariant,
} from '../utils/gifts.ts';
import { emptyStoredData, storeGiftData } from './pool.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * v43 marked owned gifts with `hasIt` and single assignees with `assignee`. Ideas
 * had one `url` before they had a list of links.
 */
const upgradeIdea = (idea: unknown): unknown => {
  if (!isRecord(idea)) {
    return idea;
  }
  const { hasIt, assignee, url, ...rest } = idea;
  const hasUrl = typeof url === 'string' && url.trim() !== '';
  return {
    ...rest,
    links:
      rest.links ??
      // Named after the idea, so two devices upgrading it agree on the id.
      (hasUrl ? [{ id: `${String(rest.id)}-link`, label: '', url }] : []),
    rejectionReason: rest.rejectionReason || (hasIt === true ? 'hasIt' : ''),
    assignees:
      Array.isArray(rest.assignees) ? rest.assignees
      : typeof assignee === 'string' && assignee !== 'all' ? [assignee]
      : null,
  };
};

const upgradeRecipient = (recipient: unknown): unknown => {
  if (!isRecord(recipient)) {
    return recipient;
  }
  return {
    ...recipient,
    members:
      recipient.members ??
      (typeof recipient.name === 'string' ?
        membersFromName(recipient.name)
      : undefined),
    ideas:
      Array.isArray(recipient.ideas) ?
        recipient.ideas.map(upgradeIdea)
      : (recipient.ideas ?? []),
  };
};

/**
 * Data saved before format 4 kept each year's limit itself. It becomes the
 * difference from the cards' estimate, so the limit shown stays the same.
 */
const offsetsFromLimits = (
  limits: unknown,
  recipients: z.infer<typeof RecipientSchema>[],
): StoredGiftData['budgetOffsets'] => {
  if (!isRecord(limits)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(limits).flatMap(([year, limit]) => {
      const amount = Number(limit);
      if (!Number.isFinite(amount)) {
        return [];
      }
      const offset = amount - getBudgetEstimate(recipients, Number(year));
      return offset === 0 ? [] : [[year, offset]];
    }),
  );
};

/**
 * Data from before version 6 had no `schemaVersion`; what changed in versions
 * 1-6 (received gifts, links and variants, budgets as offsets, researched
 * marks, person notes) is recognised by its shape instead.
 */
const upgradeUnversioned = (data: Record<string, unknown>) => {
  const recipients =
    Array.isArray(data.recipients) ?
      data.recipients.map(upgradeRecipient)
    : data.recipients;
  const parsedRecipients = z.array(RecipientSchema).safeParse(recipients);
  return {
    ...data,
    recipients,
    budgetOffsets:
      data.budgetOffsets ??
      (parsedRecipients.success ?
        offsetsFromLimits(data.budgets, parsedRecipients.data)
      : {}),
    manualYears: data.manualYears ?? [],
    household: data.household ?? [],
    received: data.received ?? [],
  };
};

const mapIdeas = (
  data: Record<string, unknown>,
  change: (idea: Record<string, unknown>) => unknown,
) => ({
  ...data,
  recipients:
    Array.isArray(data.recipients) ?
      data.recipients.map((recipient: unknown) =>
        isRecord(recipient) && Array.isArray(recipient.ideas) ?
          {
            ...recipient,
            ideas: recipient.ideas.map((idea: unknown) =>
              isRecord(idea) ? change(idea) : idea,
            ),
          }
        : recipient,
      )
    : data.recipients,
});

/**
 * Version 7 gave variants the option's fields. Every variant takes those that
 * describe the item from its option; the chosen one also takes what happened
 * to it (bought, rejected, enjoyed), which the option held for it.
 */
const fillVariants = (data: Record<string, unknown>) =>
  mapIdeas(data, (idea) => {
    if (!Array.isArray(idea.variants)) {
      return idea;
    }
    const pick = (keys: readonly string[]) =>
      Object.fromEntries(
        keys.filter((key) => key in idea).map((key) => [key, idea[key]]),
      );
    const describing = pick(describingFieldKeys);
    const shared = pick(sharedFieldKeys);
    return {
      ...idea,
      variants: idea.variants.map((variant: unknown) =>
        isRecord(variant) ?
          {
            ...(variant.id === idea.chosenVariant ? shared : describing),
            ...variant,
          }
        : variant,
      ),
    };
  });

/**
 * Each step turns saved data of the version before into the version it is
 * listed under, up to 7. Version 8 moved the options into a pool of items
 * (`services/pool.ts`), built from the parsed version 7 in `parseGiftData`.
 * Versions 9 and 10 added fields with defaults, which older pool data gets
 * when parsed: `distinctFrom` on items (9), and delivery lists with each
 * card's pick and its cost (10).
 * Add a step, and raise `GIFT_SCHEMA_VERSION`, whenever the saved shape
 * changes in a way an older page would drop or misread.
 */
const migrations: Record<number, (data: Record<string, unknown>) => unknown> = {
  6: upgradeUnversioned,
  7: fillVariants,
};

const LAST_WHOLE_VERSION = 7;

/** Brings saved data older than the pool up to version 7. */
const migrateToV7 = (value: Record<string, unknown>, saved: number) => {
  let data: unknown = value;
  for (let version = saved + 1; version <= LAST_WHOLE_VERSION; version++) {
    const step = migrations[version];
    if (step && isRecord(data)) {
      data = step(data);
    }
  }
  return isRecord(data) ? { ...data, schemaVersion: LAST_WHOLE_VERSION } : null;
};

/** Saved data before the pool, made into version 8. */
const upgradeToPool = (value: Record<string, unknown>, saved: number) => {
  const result = GiftDataV7Schema.safeParse(migrateToV7(value, saved));
  if (!result.success) {
    return null;
  }
  const { schemaVersion: _version, recipients, ...rest } = result.data;
  // Item ids are named after the card and option, so two devices upgrading
  // the same data agree on them.
  return storeGiftData(emptyStoredData(), {
    ...rest,
    schemaVersion: GIFT_SCHEMA_VERSION,
    items: [],
    themes: [],
    recipients: recipients.map((recipient) => ({
      ...recipient,
      ideas: recipient.ideas.map((idea) =>
        // A chosen variant sets the option's fields; data from elsewhere may
        // not agree.
        withChosenVariant(
          mapAssignees(
            idea,
            (assignees) =>
              assignees && getAssignees({ assignees }, recipient.members),
          ),
        ),
      ),
    })),
  });
};

/**
 * Reads saved data of any version, including a GiftTracker v43 backup. Returns
 * null when a list, name, or id is missing or damaged, or a newer page wrote
 * it, so callers never replace good data with it. Details such as a price or a
 * category fall back to a default.
 */
export const parseGiftData = (value: unknown): StoredGiftData | null => {
  if (!isRecord(value)) {
    return null;
  }
  const saved = value.schemaVersion ?? 0;
  if (
    typeof saved !== 'number' ||
    !Number.isInteger(saved) ||
    // A newer page wrote it: reading it here would drop what this one lacks.
    saved > GIFT_SCHEMA_VERSION
  ) {
    return null;
  }
  if (saved <= LAST_WHOLE_VERSION) {
    return upgradeToPool(value, saved);
  }
  const result = StoredGiftDataSchema.safeParse({
    ...value,
    schemaVersion: GIFT_SCHEMA_VERSION,
  });
  return result.success ? result.data : null;
};
