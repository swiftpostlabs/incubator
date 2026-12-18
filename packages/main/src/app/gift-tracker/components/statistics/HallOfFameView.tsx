'use client';

import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { useTranslations } from 'next-intl';
import { getHallOfFame } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import GiftName from './GiftName';
import ScoreBar from './ScoreBar';

const HallOfFameView: React.FC = () => {
  const { data } = useGiftTracker();
  const t = useTranslations('giftTracker');
  return (
    <div className={styles.rankingSection}>
      <h3>
        <AutoAwesomeOutlinedIcon fontSize="inherit" />{' '}
        {t('stats.allTimeFavorites')}
      </h3>
      <div className={styles.tableScroll}>
        <table>
          <thead>
            <tr>
              <th>{t('table.person')}</th>
              <th>{t('table.bestGift')}</th>
              <th>{t('table.year')}</th>
              <th>{t('table.score')}</th>
            </tr>
          </thead>
          <tbody>
            {getHallOfFame(data).map((gift) => (
              <tr key={gift.key}>
                <td>{gift.person}</td>
                <td>
                  <GiftName gift={gift} />
                </td>
                <td>
                  <span className={styles.yearBadge}>{gift.year}</span>
                </td>
                <td>
                  <ScoreBar score={gift.score} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default HallOfFameView;
