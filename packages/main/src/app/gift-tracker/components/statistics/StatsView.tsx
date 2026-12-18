'use client';

import SavingsOutlinedIcon from '@mui/icons-material/SavingsOutlined';
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';
import { useTranslations } from 'next-intl';
import { CURRENCY, getYearlyStats } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import YearNavigation from '../YearNavigation';
import GiftName from './GiftName';
import ScoreBar from './ScoreBar';

const StatsView: React.FC = () => {
  const t = useTranslations('giftTracker');
  const { data, selectedYear: year, actions } = useGiftTracker();
  const stats = getYearlyStats(data, year);
  const yearText = { year: String(year) };

  return (
    <div>
      <YearNavigation />
      <div className={styles.budgetPanel}>
        <div className={styles.budgetHeader}>
          <h3>
            <SavingsOutlinedIcon fontSize="inherit" />{' '}
            {t('stats.budget', yearText)}
          </h3>
          <label>
            {t('stats.limit', { currency: CURRENCY })}
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={stats.budget || ''}
              placeholder="0"
              onChange={(event) => {
                actions.setYearBudget(
                  year,
                  Math.max(0, parseFloat(event.target.value) || 0),
                );
              }}
            />
          </label>
        </div>
        <div className={styles.budgetLabels}>
          <span>
            {t('stats.spent')} <strong>{formatMoney(stats.spent)}</strong>
          </span>
          <span
            className={stats.isOver ? styles.dangerText : styles.accentText}
          >
            {t(stats.isOver ? 'stats.over' : 'stats.left', {
              amount: formatMoney(Math.abs(stats.remaining)),
            })}
          </span>
        </div>
        <div className={styles.progressTrack}>
          <div
            className={`${styles.progressFill} ${stats.isOver ? styles.danger : ''}`}
            style={{ width: `${Math.min(stats.percent, 100)}%` }}
          />
        </div>
      </div>
      <div className={styles.rankingSection}>
        <h3>
          <EmojiEventsOutlinedIcon fontSize="inherit" />{' '}
          {t('stats.rankings', yearText)}
        </h3>
        <div className={styles.tableScroll}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>{t('table.person')}</th>
                <th>{t('table.gift')}</th>
                <th>{t('table.priceSplit')}</th>
                <th>{t('table.score')}</th>
              </tr>
            </thead>
            <tbody>
              {stats.ranking.map((gift, index) => (
                <tr key={gift.key}>
                  <td>{index + 1}</td>
                  <td>{gift.person}</td>
                  <td>
                    <GiftName gift={gift} />
                  </td>
                  <td>{formatMoney(gift.price)}</td>
                  <td>
                    <ScoreBar score={gift.score} />
                  </td>
                </tr>
              ))}
              {stats.ranking.length === 0 && (
                <tr>
                  <td colSpan={5} className={styles.emptyCell}>
                    {t('stats.noData', yearText)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default StatsView;
