import { useCallback, useEffect, useRef, useState } from 'react';
import { createDriveClient } from '../services/driveClient.ts';
import { loadGoogleSignIn, requestToken } from '../services/googleSignIn.ts';
import { sessionStore } from '../services/sessionStore.ts';
import { syncOnce, toComparableText } from '../services/syncOnce.ts';
import type { SyncFormat } from '../services/syncOnce.ts';
import { SyncBaseSchema, SyncError } from '../types.ts';
import type {
  SyncBase,
  SyncErrorCode,
  SyncSide,
  SyncStatus,
} from '../types.ts';

/** Long enough to send a burst of edits once. */
const UPLOAD_DELAY_MS = 1500;

const getBaseKey = (fileName: string) => `google-drive-sync:${fileName}`;

const readBase = (fileName: string): SyncBase | null => {
  try {
    const stored = localStorage.getItem(getBaseKey(fileName));
    return stored === null ? null : SyncBaseSchema.parse(JSON.parse(stored));
  } catch {
    return null;
  }
};

const writeBase = (fileName: string, base: SyncBase | null) => {
  try {
    if (base === null) {
      localStorage.removeItem(getBaseKey(fileName));
    } else {
      localStorage.setItem(getBaseKey(fileName), JSON.stringify(base));
    }
  } catch (error) {
    // Without it the next sync may ask which copy to keep, but loses nothing.
    console.error('Could not remember the last sync:', error);
  }
};

interface Options<TData> {
  /** The site's Google OAuth client ID. Without one, sync is unavailable. */
  clientId: string | undefined;
  /** Pass a constant: a new object on every render restarts the sync. */
  format: SyncFormat<TData>;
  data: TData;
  /** False until `data` holds what this device stored. */
  isReady: boolean;
  onRemoteData: (data: TData) => void;
}

/**
 * Keeps `data` in step with a file in the user's Google Drive while connected.
 *
 * Google's access lasts about an hour. Until then a reload stays connected;
 * afterwards it takes one click, since a page without a server cannot renew it.
 * `isLinked` tells whether this device has synced before.
 */
export const useDriveSync = <TData>({
  clientId,
  format,
  data,
  isReady,
  onRemoteData,
}: Options<TData>) => {
  const [status, setStatus] = useState<SyncStatus>('disconnected');
  const [errorCode, setErrorCode] = useState<SyncErrorCode | null>(null);
  const [conflictSavedAt, setConflictSavedAt] = useState<string | null>(null);
  const [isLinked, setIsLinked] = useState(false);

  const token = useRef<string | null>(null);
  const isRunning = useRef(false);
  const isQueued = useRef(false);
  const hasConflict = useRef(false);
  const latest = useRef({ data, onRemoteData });
  useEffect(() => {
    latest.current = { data, onRemoteData };
  }, [data, onRemoteData]);

  const isAvailable = clientId !== undefined && clientId !== '';

  useEffect(() => {
    if (isAvailable && readBase(format.fileName) !== null) {
      setIsLinked(true);
      // Ready early, so that reconnecting opens the window straight away.
      loadGoogleSignIn().catch(() => undefined);
    }
  }, [format, isAvailable]);

  const fail = useCallback((error: unknown) => {
    const code = error instanceof SyncError ? error.code : 'request';
    console.error('Google Drive sync failed:', error);
    if (code === 'expired') {
      token.current = null;
      sessionStore.clear();
    }
    setErrorCode(code);
    setStatus('error');
  }, []);

  const sync = useCallback(
    async (keep?: SyncSide) => {
      if (isRunning.current) {
        isQueued.current = true;
        return;
      }
      isRunning.current = true;
      try {
        do {
          isQueued.current = false;
          const session = token.current;
          if (session === null) {
            return;
          }
          setStatus('syncing');
          const result = await syncOnce({
            drive: createDriveClient(session),
            format,
            getLocal: () => latest.current.data,
            base: readBase(format.fileName),
            keep,
          });
          keep = undefined;
          if (token.current !== session) {
            // Disconnected meanwhile: leave this device as it is.
            continue;
          }
          setErrorCode(null);
          if (result.kind === 'conflict') {
            hasConflict.current = true;
            setConflictSavedAt(result.savedAt);
            setStatus('conflict');
            return;
          }
          hasConflict.current = false;
          setConflictSavedAt(null);
          writeBase(format.fileName, result.base);
          setIsLinked(true);
          if (result.kind === 'downloaded') {
            latest.current.data = result.data;
            latest.current.onRemoteData(result.data);
          }
          setStatus('synced');
        } while (isQueued.current);
      } catch (error) {
        if (token.current !== null) {
          fail(error);
        }
      } finally {
        isRunning.current = false;
      }
    },
    [fail, format],
  );

  useEffect(() => {
    if (!isAvailable || !isReady || token.current !== null) {
      return;
    }
    // Pages share the session, but each one syncs only once the user chose to.
    if (readBase(format.fileName) === null) {
      return;
    }
    token.current = sessionStore.read();
    if (token.current !== null) {
      void sync();
    }
  }, [format, isAvailable, isReady, sync]);

  /** Uploads local changes; does nothing when there are none. */
  const syncIfChanged = useCallback(() => {
    if (token.current === null || hasConflict.current) {
      return;
    }
    const text = toComparableText(latest.current.data, format.parse);
    if (readBase(format.fileName)?.text !== text) {
      void sync();
    }
  }, [format, sync]);

  useEffect(() => {
    if (!isReady) {
      return;
    }
    const timer = setTimeout(syncIfChanged, UPLOAD_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [data, isReady, syncIfChanged]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        // The page may never come back, so do not wait for the timer.
        syncIfChanged();
      } else if (token.current !== null && !hasConflict.current) {
        // Another device may have saved meanwhile.
        void sync();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [sync, syncIfChanged]);

  /** Call it directly in a click handler, after `prepare` has resolved. */
  const connect = useCallback(async () => {
    if (clientId === undefined || !isReady) {
      return;
    }
    setStatus('connecting');
    try {
      const session = await requestToken(clientId);
      if (session === null) {
        setStatus('disconnected');
        return;
      }
      token.current = session.token;
      sessionStore.write(session);
    } catch (error) {
      fail(error);
      return;
    }
    await sync();
  }, [clientId, fail, isReady, sync]);

  /** Stops syncing on this device. Both copies stay as they are. */
  const disconnect = useCallback(() => {
    token.current = null;
    sessionStore.clear();
    hasConflict.current = false;
    writeBase(format.fileName, null);
    setConflictSavedAt(null);
    setErrorCode(null);
    setIsLinked(false);
    setStatus('disconnected');
  }, [format]);

  return {
    status,
    /** Synced before, but not connected now. Call `connect` in one click. */
    needsReconnect:
      isLinked &&
      (status === 'disconnected' ||
        (status === 'error' && errorCode === 'expired')),
    errorCode,
    conflictSavedAt,
    isAvailable,
    isLinked,
    prepare: loadGoogleSignIn,
    connect,
    disconnect,
    sync,
  };
};

export type DriveSync = ReturnType<typeof useDriveSync>;
