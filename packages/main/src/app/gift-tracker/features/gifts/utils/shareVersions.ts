import { z } from 'zod';
import {
  KEPT_VERSIONS,
  SharedCardSchema,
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

export const saveShareVersions = (cards: SharedCard[]) => {
  const versions = readShareVersions();
  for (const { b: _named, ...card } of cards) {
    const id = sharedCardId(card);
    const others = (versions[id] ?? []).filter(
      (other) => versionOf(other) !== versionOf(card),
    );
    versions[id] = [card, ...others].slice(0, KEPT_VERSIONS);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(versions));
  } catch {
    // Full or blocked storage: a later merge asks about more, nothing breaks.
  }
};
