import { z } from 'zod';

/** What the Drive file holds. `data` is checked by the feature that owns it. */
export const SavedFileSchema = z.object({
  version: z.number().int(),
  savedAt: z.string(),
  data: z.unknown(),
});

/** The copy both sides agreed on at the last sync, kept on this device. */
export const SyncBaseSchema = z.object({
  fileId: z.string(),
  /** null when this device no longer has that copy, so it proves nothing. */
  text: z.string().nullable(),
});
export type SyncBase = z.infer<typeof SyncBaseSchema>;

export type SyncErrorCode =
  /** The session ended; connecting again fixes it. */
  | 'expired'
  /** Google's sign-in could not be loaded or failed. */
  | 'signIn'
  /** The user signed in without allowing access to the app's Drive folder. */
  | 'permission'
  /** The Drive file is not something this app wrote. */
  | 'unreadable'
  /** A newer version of the app wrote the Drive file. */
  | 'newerVersion'
  | 'request';

export class SyncError extends Error {
  readonly code: SyncErrorCode;

  constructor(code: SyncErrorCode, message: string) {
    super(message);
    this.name = 'SyncError';
    this.code = code;
  }
}

export type SyncSide = 'local' | 'remote';

/** One thing this device and Drive changed differently. */
export interface MergeConflict {
  /** Names the place and both values, so an answer fits only these. */
  key: string;
  /** Field names and entry ids, from the outside in. */
  path: string[];
  /** The entries on that path, to tell the user what it is about. */
  entries: Record<string, unknown>[];
  /** `undefined` means that side deleted it. Linked fields come as one object. */
  local: unknown;
  remote: unknown;
}

/** The side to keep, by the key of each conflict. */
export type MergeAnswers = Record<string, SyncSide>;

export interface SyncConflict {
  /** When the Drive copy was saved. */
  savedAt: string;
  /**
   * `sameItems`: everything merges except `items`; answer with `resolve`.
   * The others need a whole copy, with `sync(side)`. `otherFile`: this device last
   * synced with another file, perhaps in another account. `emptyDevice`: keeping
   * this device's copy would empty the Drive file.
   */
  reason: 'sameItems' | 'otherFile' | 'emptyDevice';
  items: MergeConflict[];
}

export type SyncStatus =
  | 'disconnected'
  | 'connecting'
  | 'syncing'
  | 'synced'
  | 'conflict'
  | 'error';
