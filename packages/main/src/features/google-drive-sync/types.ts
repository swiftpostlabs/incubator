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

export interface SyncConflict {
  /** When the Drive copy was saved. */
  savedAt: string;
  /** `emptyDevice`: keeping this device's copy would empty the Drive file. */
  reason: 'bothChanged' | 'emptyDevice';
}

export type SyncStatus =
  | 'disconnected'
  | 'connecting'
  | 'syncing'
  | 'synced'
  | 'conflict'
  | 'error';
