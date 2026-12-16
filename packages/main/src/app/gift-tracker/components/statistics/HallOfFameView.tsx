import { useTranslations } from 'next-intl';
import { getHallOfFame } from '../../features/gifts';
import type { GiftData } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import GiftName from './GiftName';
import ScoreBar from './ScoreBar';

interface Props {
  data: GiftData;
}

const HallOfFameView: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker');
  return (
    <div className={styles.rankingSection}>
      <h3>🌟 {t('stats.allTimeFavorites')}</h3>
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

export type HallOfFameViewProps = Props;
export default HallOfFameView;
