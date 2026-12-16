import { useCallback, useEffect, useRef, useState } from 'react';
import { createDriveClient } from '../services/driveClient.ts';
import { loadGoogleSignIn, requestToken } from '../services/googleSignIn.ts';
import { SESSION_KEY, sessionStore } from '../services/sessionStore.ts';
import { syncOnce, toComparableText } from '../services/syncOnce.ts';
import type { SyncFormat } from '../services/syncOnce.ts';
import { SyncBaseSchema, SyncError } from '../types.ts';
import type {
  MergeAnswers,
  SyncBase,
  SyncConflict,
  SyncErrorCode,
  SyncSide,
  SyncStatus,
} from '../types.ts';

/** Long enough to send a burst of edits once. */
const UPLOAD_DELAY_MS = 1500;
const RETRY_DELAY_MS = 30_000;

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
  /**
   * Whether `data` was found on this device when the page loaded. If not, it may
   * have been lost, so it does not count as a change made here.
   */
  wasStored: boolean;
  /** Whether this device holds the current `data`, not only the page. */
  isSaved: boolean;
  /** Stores the data and returns whether that worked. */
  onRemoteData: (data: TData) => boolean;
}

/**
 * Keeps `data` in step with a file in the user's Google Drive while connected.
 *
 * Google's access lasts about an hour. Until then a reload stays connected;
 * afterwards it takes one click, since a page without a server cannot renew it.
 * `isLinked` tells whether this device has synced before. All open tabs of a page
 * connect and disconnect together.
 */
export const useDriveSync = <TData>({
  clientId,
  format,
  data,
  isReady,
  wasStored,
  isSaved,
  onRemoteData,
}: Options<TData>) => {
  const [status, setStatus] = useState<SyncStatus>('disconnected');
  const [errorCode, setErrorCode] = useState<SyncErrorCode | null>(null);
  const [conflict, setConflict] = useState<SyncConflict | null>(null);
  const [isLinked, setIsLinked] = useState(false);

  const token = useRef<string | null>(null);
  const isRunning = useRef(false);
  const isQueued = useRef(false);
  const openConflict = useRef<SyncConflict | null>(null);
  /** Kept until the sync succeeds, as another conflict may come up first. */
  const answers = useRef<MergeAnswers>({});
  const mayEmptyDrive = useRef(false);
  /** The last sync, while this device could not store the data it was about. */
  const unsavedBase = useRef<SyncBase | null>(null);
  const latest = useRef({ data, isSaved, onRemoteData });
  useEffect(() => {
    latest.current = { data, isSaved, onRemoteData };
  }, [data, isSaved, onRemoteData]);
  useEffect(() => {
    if (!format.isEmpty(data)) {
      mayEmptyDrive.current = false;
    }
  }, [data, format]);

  const getBase = useCallback(
    () => unsavedBase.current ?? readBase(format.fileName),
    [format],
  );

  /** Forgets what the last sync held, but not that there was one. */
  const forgetLastCopy = useCallback(() => {
    const base = getBase();
    unsavedBase.current = null;
    if (base !== null) {
      writeBase(format.fileName, { ...base, text: null });
    }
  }, [format, getBase]);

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
    async (side?: SyncSide) => {
      if (isRunning.current) {
        isQueued.current = true;
        return;
      }
      isRunning.current = true;
      const answered = openConflict.current;
      let keep =
        side && answered ? { side, savedAt: answered.savedAt } : undefined;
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
            base: getBase(),
            answers: answers.current,
            keep,
            mayEmptyDrive: () => mayEmptyDrive.current,
          });
          keep = undefined;
          if (token.current !== session) {
            // Disconnected meanwhile: leave this device as it is.
            continue;
          }
          setErrorCode(null);
          if (result.kind === 'conflict') {
            const { savedAt, reason, items } = result;
            openConflict.current = { savedAt, reason, items };
            setConflict(openConflict.current);
            setStatus('conflict');
            return;
          }
          openConflict.current = null;
          answers.current = {};
          setConflict(null);
          if (result.kind === 'downloaded' || result.kind === 'merged') {
            latest.current.data = result.data;
            latest.current.isSaved = latest.current.onRemoteData(result.data);
          }
          // Recorded only with the data stored here: otherwise, after a reload,
          // the older data on this device would look like a newer change.
          if (latest.current.isSaved) {
            unsavedBase.current = null;
            writeBase(format.fileName, result.base);
          } else {
            unsavedBase.current = result.base;
          }
          setIsLinked(true);
          if (result.kind === 'merged') {
            // This device has both sides' changes now; Drive still needs them.
            isQueued.current = true;
            // Both sides' deletions left nothing: that was asked for, not lost.
            mayEmptyDrive.current ||= format.isEmpty(result.data);
          } else {
            setStatus('synced');
          }
        } while (isQueued.current);
      } catch (error) {
        if (token.current !== null) {
          fail(error);
        }
      } finally {
        isRunning.current = false;
      }
    },
    [fail, format, getBase],
  );

  /** Settles single conflicts; the rest is merged. */
  const resolve = useCallback(
    async (chosen: MergeAnswers) => {
      answers.current = { ...answers.current, ...chosen };
      await sync();
    },
    [sync],
  );

  useEffect(() => {
    if (!isAvailable || !isReady || token.current !== null) {
      return;
    }
    // Pages share the session, but each one syncs only once the user chose to.
    if (readBase(format.fileName) === null) {
      return;
    }
    if (!wasStored) {
      forgetLastCopy();
    }
    token.current = sessionStore.read();
    if (token.current !== null) {
      void sync();
    }
  }, [forgetLastCopy, format, isAvailable, isReady, sync, wasStored]);

  /** Uploads local changes; does nothing when there are none. */
  const syncIfChanged = useCallback(() => {
    if (token.current === null || openConflict.current) {
      return;
    }
    const text = toComparableText(latest.current.data, format.parse);
    if (getBase()?.text !== text) {
      void sync();
    }
  }, [format, getBase, sync]);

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
      } else if (token.current !== null && !openConflict.current) {
        // Another device may have saved meanwhile.
        void sync();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [sync, syncIfChanged]);

  // A failed save must not wait for the next edit.
  useEffect(() => {
    if (status !== 'error' || errorCode !== 'request') {
      return;
    }
    const retry = () => {
      void sync();
    };
    const timer = setInterval(() => {
      if (navigator.onLine) {
        retry();
      }
    }, RETRY_DELAY_MS);
    window.addEventListener('online', retry);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', retry);
    };
  }, [errorCode, status, sync]);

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

  const stop = useCallback(() => {
    token.current = null;
    openConflict.current = null;
    answers.current = {};
    unsavedBase.current = null;
    setConflict(null);
    setErrorCode(null);
    setIsLinked(false);
    setStatus('disconnected');
  }, []);

  /**
   * Stops syncing on this device, in every tab. Both copies stay as they are, and
   * so does the permission in the user's Google account.
   */
  const disconnect = useCallback(() => {
    sessionStore.clear();
    writeBase(format.fileName, null);
    stop();
  }, [format, stop]);

  // Storage events come from other tabs only.
  useEffect(() => {
    if (!isAvailable || !isReady) {
      return;
    }
    const handleStorage = ({ key }: StorageEvent) => {
      const isBase = key === getBaseKey(format.fileName) || key === null;
      if (!isBase && key !== SESSION_KEY) {
        return;
      }
      if (readBase(format.fileName) === null) {
        if (isBase) {
          stop();
        }
        return;
      }
      setIsLinked(true);
      const wasConnected = token.current !== null;
      token.current ??= sessionStore.read();
      // Another tab connected, or answered the question this one still shows.
      if (token.current !== null && (!wasConnected || openConflict.current)) {
        void sync();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [format, isAvailable, isReady, stop, sync]);

  const isConnected = status === 'syncing' || status === 'synced';

  /**
   * Call it before deleting everything, once the user agreed. While connected the
   * Drive file is emptied too. Otherwise it keeps its copy, and this device
   * forgets the one it last synced.
   */
  const acceptDeletion = useCallback(() => {
    if (isConnected) {
      mayEmptyDrive.current = true;
    } else {
      forgetLastCopy();
    }
  }, [forgetLastCopy, isConnected]);

  return {
    status,
    /** Synced before, but not connected now. Call `connect` in one click. */
    needsReconnect:
      isLinked &&
      (status === 'disconnected' ||
        (status === 'error' && errorCode === 'expired')),
    errorCode,
    conflict,
    /** Changes made now reach Drive. */
    isConnected,
    isAvailable,
    isLinked,
    prepare: loadGoogleSignIn,
    connect,
    disconnect,
    acceptDeletion,
    resolve,
    sync,
  };
};

export type DriveSync = ReturnType<typeof useDriveSync>;
