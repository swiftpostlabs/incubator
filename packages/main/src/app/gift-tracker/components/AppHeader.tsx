import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import styles from '../GiftTracker.module.css';

export const views = [
  'dashboard',
  'stats',
  'history',
  'hallOfFame',
  'analytics',
] as const;
export type View = (typeof views)[number];

interface Props {
  view: View;
  /** Shown after the other data buttons. */
  driveControl?: React.ReactNode;
  showArchived: boolean;
  onViewChange: (view: View) => void;
  onShowArchivedChange: (showArchived: boolean) => void;
  onExportCsv: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  onReset: () => void;
}

const AppHeader: React.FC<Props> = ({
  view,
  driveControl,
  showArchived,
  onViewChange,
  onShowArchivedChange,
  onExportCsv,
  onBackup,
  onRestore,
  onReset,
}) => {
  const t = useTranslations('giftTracker');
  const fileInput = useRef<HTMLInputElement>(null);

  const getViewClassName = (option: View) =>
    [
      option === 'analytics' && styles.analyticsTab,
      option === view && styles.active,
    ]
      .filter(Boolean)
      .join(' ');

  return (
    <header className={styles.appHeader}>
      <h1>🎁 {t('heading')}</h1>
      <div className={styles.headerColumn}>
        <nav className={styles.headerRow} aria-label={t('nav.label')}>
          {view === 'dashboard' && (
            <label
              className={styles.checkboxLabel}
              title={t('nav.showDoneHint')}
            >
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => {
                  onShowArchivedChange(event.target.checked);
                }}
              />
              {t('nav.showDone')}
            </label>
          )}
          {views.map((option) => (
            <button
              key={option}
              type="button"
              className={getViewClassName(option)}
              aria-current={option === view ? 'page' : undefined}
              onClick={() => {
                onViewChange(option);
              }}
            >
              {t(`nav.${option}`)}
            </button>
          ))}
        </nav>
        <div className={styles.headerRow}>
          <button
            type="button"
            className={styles.secondary}
            onClick={onExportCsv}
          >
            {t('data.csv')}
          </button>
          <button type="button" className={styles.secondary} onClick={onBackup}>
            {t('data.backup')}
          </button>
          <button
            type="button"
            className={`${styles.secondary} ${styles.dashed}`}
            onClick={() => fileInput.current?.click()}
          >
            {t('data.restore')}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Cleared so that choosing the same file again still fires.
              event.target.value = '';
              if (file) {
                onRestore(file);
              }
            }}
          />
          {driveControl}
          <button type="button" className={styles.dangerZone} onClick={onReset}>
            {t('data.reset')}
          </button>
        </div>
      </div>
    </header>
  );
};

export type AppHeaderProps = Props;
export default AppHeader;
