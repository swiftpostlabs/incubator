import { SharedCardSchema } from '../services/share.ts';
import type { SharedCard } from '../services/share.ts';
import { sharedCardId } from '../services/share.ts';

/**
 * The last copy of each card this device sent or received in a link, so a
 * link that comes back merges three ways, as Drive does with its agreed copy.
 * It stays on this device: it is about the links, not the data.
 */
const STORAGE_KEY = 'gift-tracker-shared';

const readAll = (): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? '{}',
    );
    return typeof parsed === 'object' && parsed !== null ?
        (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

export const readShareBase = (cardId: string): SharedCard | null => {
  const parsed = SharedCardSchema.safeParse(readAll()[cardId]);
  return parsed.success ? parsed.data : null;
};

export const saveShareBase = (shared: SharedCard) => {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...readAll(), [sharedCardId(shared)]: shared }),
    );
  } catch {
    // Full or blocked storage: a later merge asks about more, nothing breaks.
  }
};
