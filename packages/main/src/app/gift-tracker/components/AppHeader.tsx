import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from '@swiftpost/elysium/ui/Link';
import styles from '../GiftTracker.module.css';
import { routeKeys, routes } from '../routes';
import SettingsSidebar from './SettingsSidebar';

interface Props {
  driveControl?: React.ReactNode;
  showArchived: boolean;
  onShowArchivedChange: (showArchived: boolean) => void;
  onExportCsv: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  onReset: () => void;
}

const AppHeader: React.FC<Props> = ({
  driveControl,
  showArchived,
  onShowArchivedChange,
  onExportCsv,
  onBackup,
  onRestore,
  onReset,
}) => {
  const t = useTranslations('giftTracker');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // The path ends in a slash once exported, but not always in development.
  const path = usePathname().replace(/\/$/, '');

  return (
    <header className={styles.appHeader}>
      <h1>🎁 {t('heading')}</h1>
      <div className={styles.headerColumn}>
        <nav className={styles.headerRow} aria-label={t('nav.label')}>
          {path === routes.dashboard && (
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
          {routeKeys.map((key) => {
            const isCurrent = routes[key] === path;
            return (
              <Link
                key={key}
                data-testid={`nav-${key}`}
                href={routes[key]}
                className={[
                  styles.navLink,
                  key === 'analytics' && styles.analyticsTab,
                  isCurrent && styles.active,
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-current={isCurrent ? 'page' : undefined}
              >
                {t(`nav.${key}`)}
              </Link>
            );
          })}
        </nav>
        <div className={styles.headerRow}>
          {driveControl}
          <button
            type="button"
            data-testid="settings-open"
            className={styles.secondary}
            onClick={() => {
              setIsSettingsOpen(true);
            }}
          >
            <SettingsOutlinedIcon fontSize="inherit" /> {t('settings.title')}
          </button>
        </div>
      </div>
      {isSettingsOpen && (
        <SettingsSidebar
          onExportCsv={onExportCsv}
          onBackup={onBackup}
          onRestore={onRestore}
          onReset={onReset}
          onClose={() => {
            setIsSettingsOpen(false);
          }}
        />
      )}
    </header>
  );
};

export type AppHeaderProps = Props;
export default AppHeader;
