import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import styles from '../GiftTracker.module.css';
import Modal from './Modal';

interface Props {
  onExportCsv: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  onReset: () => void;
  onClose: () => void;
}

/** What people need now and then: local files, and deleting everything. */
const SettingsSidebar: React.FC<Props> = ({
  onExportCsv,
  onBackup,
  onRestore,
  onReset,
  onClose,
}) => {
  const t = useTranslations('giftTracker');
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <Modal title={t('settings.title')} isSidebar onClose={onClose}>
      <section className={styles.sidebarSection}>
        <h2>{t('settings.localFiles')}</h2>
        <p>{t('settings.localFilesHelp')}</p>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => {
            onClose();
            onBackup();
          }}
        >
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
            if (file) {
              onClose();
              onRestore(file);
            }
          }}
        />
        <button
          type="button"
          className={styles.secondary}
          onClick={() => {
            onClose();
            onExportCsv();
          }}
        >
          {t('data.csv')}
        </button>
      </section>
      <section className={styles.sidebarSection}>
        <h2>{t('settings.deleteData')}</h2>
        <button
          type="button"
          className={styles.dangerZone}
          onClick={() => {
            onClose();
            onReset();
          }}
        >
          {t('data.reset')}
        </button>
      </section>
    </Modal>
  );
};

export type SettingsSidebarProps = Props;
export default SettingsSidebar;
