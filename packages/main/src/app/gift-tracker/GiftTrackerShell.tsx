'use client';

import UndoRoundedIcon from '@mui/icons-material/UndoRounded';
import { useCallback, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import ThemeProvider from '@swiftpost/elysium/core/ThemeProvider';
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
  getCsvRows,
  getYears,
  giftMergeRules,
  parseGiftData,
  useGifts,
} from './features/gifts';
import type { GiftData } from './features/gifts';
import styles from './GiftTracker.module.css';
import { GiftTrackerContext } from './GiftTrackerContext';
import { createGiftTheme, giftColors } from './theme';

// The stylesheet's colours beyond the theme's palette, from one place.
const colorVariables = {
  '--input-bg': giftColors.inputBg,
  '--idea': giftColors.idea,
  '--shared': giftColors.shared,
  '--individual': giftColors.individual,
  '--likelihood': giftColors.likelihood,
} as React.CSSProperties;

const STORAGE_KEY = 'gift-tracker';

const driveFormat: SyncFormat<GiftData> = {
  fileName: 'gift-tracker.json',
  // 2 added received gifts, 3 links and variants, and 4 kept budgets as changes
  // to an estimate; an older page would drop or misread them.
  version: 4,
  parse: parseGiftData,
  isEmpty: ({ recipients, manualYears, household, received }) =>
    [recipients, manualYears, household, received].every(
      (list) => list.length === 0,
    ),
  merge: giftMergeRules,
};

const createFreshData = (year: number): GiftData => ({
  recipients: [],
  budgetOffsets: {},
  manualYears: [],
  household: [],
  received: [],
});

interface Props {
  /** Defines the font variable the stylesheet uses. */
  fontClassName: string;
  /** The same font by name, for the theme. */
  fontFamily: string;
  children: React.ReactNode;
}

/**
 * What all pages of the gift tracker share. It stays mounted while moving
 * between them, so the Drive connection, year, and Undo offer survive.
 */
const GiftTrackerShell: React.FC<Props> = ({
  fontClassName,
  fontFamily,
  children,
}) => {
  const giftTheme = useMemo(() => createGiftTheme(fontFamily), [fontFamily]);
  const t = useTranslations('giftTracker');
  const [currentYear] = useState(() => new Date().getFullYear());
  const [freshData] = useState(() => createFreshData(currentYear));
  const { toast, showToast, hideToast } = useUndoToast();
  const {
    value: data,
    setValue,
    isLoaded,
    wasStored,
    hasSaveError,
    discardUnreadable,
  } = usePersistedState({
    key: STORAGE_KEY,
    fallback: freshData,
    parse: parseGiftData,
    // Undo would restore a copy from before the other tab's change.
    onOtherTabChange: hideToast,
  });
  const [chosenYear, setSelectedYear] = useState(currentYear);
  const years = getYears(data, currentYear);
  // Another tab or device may have deleted the chosen year.
  const selectedYear = years.includes(chosenYear) ? chosenYear : currentYear;
  const [showArchived, setShowArchived] = useState(false);
  const [isDriveOpen, setIsDriveOpen] = useState(false);

  /** Undo restores a whole copy, so any later change withdraws the offer. */
  const setData = useCallback(
    (update: (current: GiftData) => GiftData) => {
      hideToast();
      return setValue(update);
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
    wasStored,
    isSaved: !hasSaveError,
    // No Undo: it would take back other devices' changes in Drive too.
    onRemoteData: (remote) => {
      const isStored = setData(() => remote);
      showToast(t('drive.updated'));
      return isStored;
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

  const getResetQuestion = () => {
    if (drive.isConnected) {
      return t('data.confirmResetDrive');
    }
    return drive.isLinked ?
        t('data.confirmResetLinked')
      : t('data.confirmReset');
  };

  const handleReset = () => {
    if (window.confirm(getResetQuestion())) {
      drive.acceptDeletion();
      discardUnreadable();
      runUndoable(t('data.wiped'), () => {
        setData(() => freshData);
        setSelectedYear(currentYear);
      });
    }
  };

  return (
    <ThemeProvider theme={giftTheme}>
      <div className={`${styles.root} ${fontClassName}`} style={colorVariables}>
        <div className={styles.appContainer}>
          <AppHeader
            onHome={() => {
              setSelectedYear(currentYear);
            }}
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
            <p
              role="alert"
              data-testid="save-error"
              className={styles.saveError}
            >
              {t('data.saveFailed')}
            </p>
          )}
          {isLoaded ?
            <GiftTrackerContext.Provider
              value={{
                data,
                years,
                selectedYear,
                currentYear,
                setSelectedYear,
                showArchived,
                setShowArchived,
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
                  data-testid="undo"
                  onClick={() => {
                    toast.onUndo?.();
                    hideToast();
                  }}
                >
                  <UndoRoundedIcon fontSize="inherit" /> {t('undo')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </ThemeProvider>
  );
};

export type GiftTrackerShellProps = Props;
export default GiftTrackerShell;
