'use client';

import UndoRoundedIcon from '@mui/icons-material/UndoRounded';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import ThemeProvider from '@swiftpost/elysium/core/ThemeProvider';
import Button from '@swiftpost/elysium/ui/base/Button';
import Snackbar from '@swiftpost/elysium/ui/base/Snackbar';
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
import { useAskDialog } from './components/AskDialog';
import type { AskOptions } from './components/AskDialog';
import DriveControl from './components/DriveControl';
import DriveNotice from './components/DriveNotice';
import {
  clearShareVersions,
  emptyStoredData,
  GIFT_SCHEMA_VERSION,
  getCsvRows,
  getYears,
  giftMergeRules,
  parseGiftData,
  resolveGiftData,
  storeGiftData,
  useGifts,
} from './features/gifts';
import type { GiftData, StoredGiftData } from './features/gifts';
import styles from './GiftTracker.module.css';
import { GiftTrackerContext } from './GiftTrackerContext';
import { landingPath, yearPaths } from './routes';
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
/** Set once someone starts, so the landing page stays out of their way. */
const STARTED_KEY = 'gift-tracker-started';

const readStarted = () => {
  try {
    return localStorage.getItem(STARTED_KEY) === '1';
  } catch {
    return false;
  }
};

/** The page's address without its trailing slash, as the routes spell it. */
const trimPath = (path: string) => path.replace(/\/$/, '');

const driveFormat: SyncFormat<StoredGiftData> = {
  fileName: 'gift-tracker.json',
  // The data's own version, so an older page never reads data it would
  // drop or misread; parseGiftData lists what each one changed.
  version: GIFT_SCHEMA_VERSION,
  parse: parseGiftData,
  isEmpty: ({ recipients, manualYears, household, received }) =>
    [recipients, manualYears, household, received].every(
      (list) => list.length === 0,
    ),
  merge: giftMergeRules,
};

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
  const [freshData] = useState(emptyStoredData);
  const { toast, showToast, hideToast } = useUndoToast();
  const { ask, dialog: askDialog } = useAskDialog();
  const confirm = useCallback(
    async (message: string, options?: Omit<AskOptions, 'message' | 'input'>) =>
      (await ask({ message, ...options })) !== null,
    [ask],
  );
  const {
    value: stored,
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
  // The app reads options; the pool of items and links is what is saved.
  const data = useMemo(() => resolveGiftData(stored), [stored]);
  const [chosenYear, setSelectedYear] = useState(currentYear);
  const years = getYears(data, currentYear);
  // Another tab or device may have deleted the chosen year.
  const selectedYear = years.includes(chosenYear) ? chosenYear : currentYear;
  const [showArchived, setShowArchived] = useState(false);
  const [isDriveOpen, setIsDriveOpen] = useState(false);
  const [isStarted, setIsStarted] = useState(false);
  const path = trimPath(usePathname());
  const isYearPage = yearPaths.includes(path);

  useEffect(() => {
    setIsStarted(readStarted());
  }, []);

  const markStarted = useCallback(() => {
    setIsStarted(true);
    try {
      localStorage.setItem(STARTED_KEY, '1');
    } catch {
      // Without storage the landing shows again next time; nothing breaks.
    }
  }, []);

  // A page opened with ?year=… shows that year, when this device has it.
  useEffect(() => {
    if (!isLoaded || !isYearPage) {
      return;
    }
    const year = Number(
      new URLSearchParams(window.location.search).get('year'),
    );
    if (getYears(data, currentYear).includes(year)) {
      setSelectedYear(year);
    }
    // Only on arriving at a page: later the tabs set the year.
  }, [isLoaded, path]);

  // The address follows the year shown, so it can be bookmarked or shared.
  useEffect(() => {
    if (!isLoaded || !isYearPage) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get('year') === String(selectedYear)) {
      return;
    }
    params.set('year', String(selectedYear));
    window.history.replaceState(null, '', `?${params.toString()}`);
  }, [isLoaded, isYearPage, path, selectedYear]);

  /** Undo restores a whole copy, so any later change withdraws the offer. */
  const setData = useCallback(
    (update: (current: GiftData) => GiftData) => {
      hideToast();
      return setValue((current) =>
        storeGiftData(current, update(resolveGiftData(current))),
      );
    },
    [hideToast, setValue],
  );
  /** Replaces the saved data whole: from Drive, a backup, Undo or a reset. */
  const replaceStored = useCallback(
    (next: StoredGiftData) => {
      hideToast();
      return setValue(() => next);
    },
    [hideToast, setValue],
  );
  const actions = useGifts(setData);

  const runUndoable = (
    message: string,
    action: () => void,
    onUndo?: () => void,
  ) => {
    const before = stored;
    const yearBefore = selectedYear;
    action();
    showToast(message, () => {
      replaceStored(before);
      setSelectedYear(yearBefore);
      onUndo?.();
    });
  };

  const drive = useDriveSync({
    clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    format: driveFormat,
    data: stored,
    isReady: isLoaded,
    wasStored,
    isSaved: !hasSaveError,
    // No Undo: it would take back other devices' changes in Drive too.
    onRemoteData: (remote) => {
      const isStored = replaceStored(remote);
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
      await ask({ message: t('data.invalidFile'), isNotice: true });
      return;
    }
    if (
      await confirm(
        drive.isLinked ?
          t('data.confirmRestoreDrive')
        : t('data.confirmRestore'),
        { confirmLabel: t('data.restore'), isDanger: true },
      )
    ) {
      runUndoable(
        t('data.restored'),
        () => {
          replaceStored(restored);
        },
        clearShareVersions(),
      );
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

  const handleReset = async () => {
    if (
      await confirm(getResetQuestion(), {
        confirmLabel: t('data.reset'),
        isDanger: true,
      })
    ) {
      drive.acceptDeletion();
      discardUnreadable();
      runUndoable(
        t('data.wiped'),
        () => {
          replaceStored(freshData);
          setSelectedYear(currentYear);
        },
        clearShareVersions(),
      );
    }
  };

  const dataActions = {
    onExportCsv: () => {
      downloadCsv(
        getCsvRows(data, (reason) => t(`reasons.${reason}`)),
        'gift_tracker_export.csv',
      );
    },
    onBackup: () => {
      downloadJson(stored, 'gift_tracker_backup.json');
    },
    onRestore: (file: File) => {
      void handleRestore(file);
    },
    onReset: () => {
      void handleReset();
    },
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
            dataActions={dataActions}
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
                stored,
                replaceStored,
                years,
                selectedYear,
                currentYear,
                setSelectedYear,
                showArchived,
                setShowArchived,
                actions,
                runUndoable,
                dataActions,
                notify: showToast,
                ask,
                confirm,
                isDriveAvailable: drive.isAvailable,
                openDrive: handleDrivePress,
                hasStarted: isStarted || wasStored || drive.isLinked,
                markStarted,
              }}
            >
              {/* The landing page makes the same offer itself. */}
              {path !== landingPath && (
                <DriveNotice
                  drive={drive}
                  hasData={!driveFormat.isEmpty(stored)}
                  onPress={handleDrivePress}
                />
              )}
              <main>{children}</main>
            </GiftTrackerContext.Provider>
          : <p className={styles.previewEmpty}>{t('loading')}</p>}
        </div>
        <div role="status">
          {askDialog}
          {/* The hook owns the timer, so the Snackbar has no onClose and
              no autoHideDuration: a click elsewhere does not dismiss Undo. */}
          {toast && (
            <Snackbar
              key={toast.id}
              open
              anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
              message={toast.message}
              action={
                toast.onUndo && (
                  <Button
                    size="small"
                    data-testid="undo"
                    startIcon={<UndoRoundedIcon />}
                    onClick={() => {
                      toast.onUndo?.();
                      hideToast();
                    }}
                  >
                    {t('undo')}
                  </Button>
                )
              }
            />
          )}
        </div>
      </div>
    </ThemeProvider>
  );
};

export type GiftTrackerShellProps = Props;
export default GiftTrackerShell;
