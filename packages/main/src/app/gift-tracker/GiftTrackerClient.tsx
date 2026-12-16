'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  downloadCsv,
  downloadJson,
  readJsonFile,
} from '@/features/file-transfer';
import { usePersistedState } from '@/features/persisted-state';
import { useUndoToast } from '@/features/undo-toast';
import AnalyticsView from './components/analytics/AnalyticsView';
import AppHeader from './components/AppHeader';
import type { View } from './components/AppHeader';
import DashboardView from './components/dashboard/DashboardView';
import HallOfFameView from './components/statistics/HallOfFameView';
import HistoryView from './components/statistics/HistoryView';
import StatsView from './components/statistics/StatsView';
import YearNavigation from './components/YearNavigation';
import {
  DEFAULT_YEAR_BUDGET,
  getCsvRows,
  getYears,
  importYear,
  parseGiftData,
  useGifts,
} from './features/gifts';
import type { GiftData } from './features/gifts';
import styles from './GiftTracker.module.css';

const STORAGE_KEY = 'gift-tracker';

const createFreshData = (year: number): GiftData => ({
  recipients: [],
  budgets: { [year]: DEFAULT_YEAR_BUDGET },
  manualYears: [],
});

interface Props {
  /** Defines the font variable the stylesheet uses. */
  fontClassName: string;
}

const GiftTrackerClient: React.FC<Props> = ({ fontClassName }) => {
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
  const [view, setView] = useState<View>('dashboard');
  const [showArchived, setShowArchived] = useState(false);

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

  const years = getYears(data, currentYear);

  const handleRestore = async (file: File) => {
    const restored = await readJsonFile(file, parseGiftData);
    if (restored === null) {
      window.alert(t('data.invalidFile'));
      return;
    }
    if (window.confirm(t('data.confirmRestore'))) {
      runUndoable(t('data.restored'), () => {
        setData(() => restored);
      });
    }
  };

  const handleReset = () => {
    if (window.confirm(t('data.confirmReset'))) {
      runUndoable(t('data.wiped'), () => {
        setData(() => freshData);
        setSelectedYear(currentYear);
      });
    }
  };

  const handleImportYear = (from: number) => {
    if (window.confirm(t('year.confirmImport', { year: String(from) }))) {
      const { count } = importYear(data, from, selectedYear);
      runUndoable(t('year.imported', { count }), () => {
        actions.importYear(from, selectedYear);
      });
    }
  };

  const handleDeleteYear = () => {
    const year = String(selectedYear);
    if (window.confirm(t('year.confirmDelete', { year }))) {
      runUndoable(t('year.deleted', { year }), () => {
        actions.removeYear(selectedYear);
        setSelectedYear(currentYear);
      });
    }
  };

  const renderView = () => {
    switch (view) {
      case 'dashboard':
        return (
          <DashboardView
            data={data}
            year={selectedYear}
            showArchived={showArchived}
            actions={actions}
            onUndoable={runUndoable}
          />
        );
      case 'stats':
        return (
          <StatsView
            data={data}
            year={selectedYear}
            onBudgetChange={(budget) => {
              actions.setYearBudget(selectedYear, budget);
            }}
          />
        );
      case 'history':
        return <HistoryView data={data} />;
      case 'hallOfFame':
        return <HallOfFameView data={data} />;
      case 'analytics':
        return <AnalyticsView data={data} years={years} />;
    }
  };

  return (
    <div className={`${styles.root} ${fontClassName}`}>
      <div className={styles.appContainer}>
        <AppHeader
          view={view}
          showArchived={showArchived}
          onViewChange={setView}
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
          <>
            {(view === 'dashboard' || view === 'stats') && (
              <YearNavigation
                years={years}
                selectedYear={selectedYear}
                onSelect={setSelectedYear}
                onAdd={(year) => {
                  actions.addYear(year);
                  setSelectedYear(year);
                }}
                onImport={handleImportYear}
                onDelete={handleDeleteYear}
              />
            )}
            <main>{renderView()}</main>
          </>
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

export type GiftTrackerClientProps = Props;
export default GiftTrackerClient;
