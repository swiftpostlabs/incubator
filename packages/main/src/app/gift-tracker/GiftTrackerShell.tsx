'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  downloadCsv,
  downloadJson,
  readJsonFile,
} from '@/features/file-transfer';
import { useDriveSync } from '@/features/google-drive-sync';
import type { SyncFormat } from '@/features/google-drive-sync';
import { usePersistedState } from '@/features/persisted-state';
import { useUndoToast } from '@/features/undo-toast';
import AppHeader from './components/AppHeader';
import DriveControl from './components/DriveControl';
import DriveNotice from './components/DriveNotice';
import {
  DEFAULT_YEAR_BUDGET,
  getCsvRows,
  getYears,
  parseGiftData,
  useGifts,
} from './features/gifts';
import type { GiftData } from './features/gifts';
import styles from './GiftTracker.module.css';
import { GiftTrackerContext } from './GiftTrackerContext';

const STORAGE_KEY = 'gift-tracker';

const driveFormat: SyncFormat<GiftData> = {
  fileName: 'gift-tracker.json',
  // 2 added received gifts, which an older page would drop.
  version: 2,
  parse: parseGiftData,
  isEmpty: ({ recipients, manualYears, household, received }) =>
    [recipients, manualYears, household, received].every(
      (list) => list.length === 0,
    ),
};

const createFreshData = (year: number): GiftData => ({
  recipients: [],
  budgets: { [year]: DEFAULT_YEAR_BUDGET },
  manualYears: [],
  household: [],
  received: [],
});

interface Props {
  /** Defines the font variable the stylesheet uses. */
  fontClassName: string;
  children: React.ReactNode;
}

/**
 * What all pages of the gift tracker share. It stays mounted while moving
 * between them, so the Drive connection, year, and Undo offer survive.
 */

const GiftTrackerShell: React.FC<Props> = ({ fontClassName, children }) => {
  const t = useTranslations('giftTracker');
  const [currentYear] = useState(() => new Date().getFullYear());
  const [freshData] = useState(() => createFreshData(currentYear));
  const {
    value: data,
    setValue,
    isLoaded,
    hasSaveError,
  } = usePersistedState({
    key: STORAGE_KEY,
    fallback: freshData,
    parse: parseGiftData,
  });
  const { toast, showToast, hideToast } = useUndoToast();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [showArchived, setShowArchived] = useState(false);
  const [isDriveOpen, setIsDriveOpen] = useState(false);

  /** Undo restores a whole copy, so any later change withdraws the offer. */
  const setData = useCallback(
    (update: (current: GiftData) => GiftData) => {
      hideToast();
      setValue(update);
    },
    [hideToast, setValue],
  );
  const actions = useGifts(setData);

  const runUndoable = (message: string, action: () => void) => {
    const before = data;
    const yearBefore = selectedYear;
    action();
    showToast(message, () => {
      setData(() => before);
      setSelectedYear(yearBefore);
    });
  };

  const drive = useDriveSync({
    clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    format: driveFormat,
    data,
    isReady: isLoaded,
    onRemoteData: (remote) => {
      runUndoable(t('drive.updated'), () => {
        setData(() => remote);
      });
    },
  });

  const handleDrivePress = () => {
    if (drive.needsReconnect) {
      void drive.connect();
    } else {
      setIsDriveOpen(true);
    }
  };

  const handleRestore = async (file: File) => {
    const restored = await readJsonFile(file, parseGiftData);
    if (restored === null) {
      window.alert(t('data.invalidFile'));
      return;
    }
    if (
      window.confirm(
        drive.isLinked ?
          t('data.confirmRestoreDrive')
        : t('data.confirmRestore'),
      )
    ) {
      runUndoable(t('data.restored'), () => {
        setData(() => restored);
      });
    }
  };

  const handleReset = () => {
    if (
      window.confirm(
        drive.isLinked ? t('data.confirmResetDrive') : t('data.confirmReset'),
      )
    ) {
      runUndoable(t('data.wiped'), () => {
        setData(() => freshData);
        setSelectedYear(currentYear);
      });
    }
  };

  return (
    <div className={`${styles.root} ${fontClassName}`}>
      <div className={styles.appContainer}>
        <AppHeader
          driveControl={
            drive.isAvailable ?
              <DriveControl
                drive={drive}
                isOpen={isDriveOpen}
                onOpenChange={setIsDriveOpen}
                onPress={handleDrivePress}
              />
            : undefined
          }
          showArchived={showArchived}
          onShowArchivedChange={setShowArchived}
          onExportCsv={() => {
            downloadCsv(
              getCsvRows(data, (reason) => t(`reasons.${reason}`)),
              'gift_tracker_export.csv',
            );
          }}
          onBackup={() => {
            downloadJson(data, 'gift_tracker_backup.json');
          }}
          onRestore={(file) => {
            void handleRestore(file);
          }}
          onReset={handleReset}
        />
        {hasSaveError && (
          <p role="alert" className={styles.saveError}>
            {t('data.saveFailed')}
          </p>
        )}
        {isLoaded ?
          <GiftTrackerContext.Provider
            value={{
              data,
              years: getYears(data, currentYear),
              selectedYear,
              currentYear,
              setSelectedYear,
              showArchived,
              actions,
              runUndoable,
            }}
          >
            <DriveNotice
              drive={drive}
              hasData={!driveFormat.isEmpty(data)}
              onPress={handleDrivePress}
            />
            <main>{children}</main>
          </GiftTrackerContext.Provider>
        : <p className={styles.previewEmpty}>{t('loading')}</p>}
      </div>
      <div role="status">
        {toast && (
          <div key={toast.id} className={styles.toastContainer}>
            <span>{toast.message}</span>
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toast.onUndo?.();
                  hideToast();
                }}
              >
                ↩ {t('undo')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export type GiftTrackerShellProps = Props;
export default GiftTrackerShell;
