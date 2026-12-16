import { useTranslations } from 'next-intl';
import styles from '../GiftTracker.module.css';

interface Props {
  years: number[];
  selectedYear: number;
  onSelect: (year: number) => void;
  onAdd: (year: number) => void;
  onImport: (from: number) => void;
  onDelete: () => void;
}

const YearNavigation: React.FC<Props> = ({
  years,
  selectedYear,
  onSelect,
  onAdd,
  onImport,
  onDelete,
}) => {
  const t = useTranslations('giftTracker.year');
  // Newest first, so the next entry is the year before.
  const previousYear = years[years.indexOf(selectedYear) + 1];

  const handleAdd = () => {
    const example = String(Math.max(...years) + 1);
    const answer = window.prompt(t('prompt', { example }))?.trim();
    if (!answer) {
      return;
    }
    if (!/^\d{4}$/.test(answer)) {
      window.alert(t('invalid'));
      return;
    }
    onAdd(Number(answer));
  };

  return (
    <div className={styles.yearNavigation}>
      <div className={styles.yearTabs} role="group" aria-label={t('label')}>
        {years.map((year) => (
          <button
            key={year}
            type="button"
            className={`${styles.yearTab} ${year === selectedYear ? styles.active : ''}`}
            aria-pressed={year === selectedYear}
            onClick={() => {
              onSelect(year);
            }}
          >
            {year}
          </button>
        ))}
        <button
          type="button"
          className={`${styles.yearTab} ${styles.addYearBtn}`}
          onClick={handleAdd}
        >
          {t('add')}
        </button>
      </div>
      <div className={styles.yearActions}>
        {previousYear !== undefined && (
          <button
            type="button"
            className={`${styles.yearTab} ${styles.importBtn}`}
            title={t('importHint', { year: String(previousYear) })}
            onClick={() => {
              onImport(previousYear);
            }}
          >
            {t('import', { year: String(previousYear) })}
          </button>
        )}
        <button
          type="button"
          className={`${styles.yearTab} ${styles.deleteYearBtn}`}
          title={t('deleteHint', { year: String(selectedYear) })}
          onClick={onDelete}
        >
          {t('delete', { year: String(selectedYear) })}
        </button>
      </div>
    </div>
  );
};

export type YearNavigationProps = Props;
export default YearNavigation;
