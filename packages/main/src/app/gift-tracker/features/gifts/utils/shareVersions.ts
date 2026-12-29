import { z } from 'zod';
import {
  SharedCardSchema,
  addVersion,
  sharedCardId,
  versionOf,
} from '../services/shareLink.ts';
import type { KnownVersions, SharedCard } from '../services/shareLink.ts';

/**
 * The versions of each card this device passed on or took in through links,
 * newest first. A link names the ones its sender knows, so a merge starts from
 * the newest copy both sides had, even when an older link is answered. They
 * stay on this device: they are about the links, not the data.
 */
const STORAGE_KEY = 'gift-tracker-shared';

const VersionsSchema = z.record(
  z.string(),
  // A card alone is the form used before versions; no link names it.
  z.array(SharedCardSchema).catch([]),
);

export const readShareVersions = (): KnownVersions => {
  try {
    return VersionsSchema.parse(
      JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'),
    );
  } catch {
    return {};
  }
};

const writeShareVersions = (versions: KnownVersions) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(versions));
  } catch {
    // Full or blocked storage: a later merge asks about more, nothing breaks.
  }
};

/**
 * Puts back the versions of before, and keeps what was added since the change
 * being undone, such as a link copied meanwhile.
 */
const restore = (before: KnownVersions, changed: KnownVersions) => {
  const now = readShareVersions();
  const ids = new Set([...Object.keys(before), ...Object.keys(now)]);
  writeShareVersions(
    Object.fromEntries(
      [...ids].map((id) => {
        const stamps = new Set((changed[id] ?? []).map(versionOf));
        const added = (now[id] ?? []).filter(
          (version) => !stamps.has(versionOf(version)),
        );
        return [id, [...added, ...(before[id] ?? [])]];
      }),
    ),
  );
};

/**
 * Remembers cards passed on or taken in. Returns what forgets them again, for
 * Undo: data that never took them in did not start from them, and a merge
 * would take every difference for a change made here.
 */
export const saveShareVersions = (cards: SharedCard[]) => {
  const before = readShareVersions();
  const changed = { ...before };
  for (const card of cards) {
    const id = sharedCardId(card);
    changed[id] = addVersion(changed[id] ?? [], card);
  }
  writeShareVersions(changed);
  return () => {
    restore(before, changed);
  };
};

/**
 * Forgets every version, when other data takes the place of this one. Returns
 * what remembers them again, for Undo.
 */
export const clearShareVersions = () => {
  const before = readShareVersions();
  writeShareVersions({});
  return () => {
    restore(before, {});
  };
};
