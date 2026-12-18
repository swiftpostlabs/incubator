import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { useTranslations } from 'next-intl';
import { importYear } from '../features/gifts';
import styles from '../GiftTracker.module.css';
import { useGiftTracker } from '../GiftTrackerContext';

interface Props {
  /** Whether to offer copying the people of the year before. */
  canImport?: boolean;
}

/** Picks the year the page shows, and adds, fills, or deletes one. */
const YearNavigation: React.FC<Props> = ({ canImport = true }) => {
  const t = useTranslations('giftTracker.year');
  const {
    data,
    years,
    selectedYear,
    currentYear,
    setSelectedYear,
    actions,
    runUndoable,
  } = useGiftTracker();
  // Oldest first, so the entry before is the year before.
  const previousYear = years[years.indexOf(selectedYear) - 1];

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
    actions.addYear(Number(answer));
    setSelectedYear(Number(answer));
  };

  const handleImport = (from: number) => {
    if (window.confirm(t('confirmImport', { year: String(from) }))) {
      const { count } = importYear(data, from, selectedYear);
      runUndoable(t('imported', { count }), () => {
        actions.importYear(from, selectedYear);
      });
    }
  };

  const handleDelete = () => {
    const year = String(selectedYear);
    if (window.confirm(t('confirmDelete', { year }))) {
      runUndoable(t('deleted', { year }), () => {
        actions.removeYear(selectedYear);
        setSelectedYear(currentYear);
      });
    }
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
              setSelectedYear(year);
            }}
          >
            {year}
          </button>
        ))}
        <button
          type="button"
          data-testid="year-add"
          className={`${styles.yearTab} ${styles.addYearBtn}`}
          onClick={handleAdd}
        >
          {t('add')}
        </button>
      </div>
      <div className={styles.yearActions}>
        {canImport && previousYear !== undefined && (
          <button
            type="button"
            className={`${styles.yearTab} ${styles.importBtn}`}
            title={t('importHint', { year: String(previousYear) })}
            onClick={() => {
              handleImport(previousYear);
            }}
          >
            {t('import', { year: String(previousYear) })}
          </button>
        )}
        <button
          type="button"
          data-testid="year-delete"
          className={`${styles.yearTab} ${styles.deleteYearBtn}`}
          title={t('deleteHint', { year: String(selectedYear) })}
          onClick={handleDelete}
        >
          <DeleteOutlineRoundedIcon fontSize="inherit" />{' '}
          {t('delete', { year: String(selectedYear) })}
        </button>
      </div>
    </div>
  );
};

export type YearNavigationProps = Props;
export default YearNavigation;
