import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import SavingsOutlinedIcon from '@mui/icons-material/SavingsOutlined';
import HeartBrokenOutlinedIcon from '@mui/icons-material/HeartBrokenOutlined';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import { useTranslations } from 'next-intl';
import {
  CURRENCY,
  getMissedGifts,
  getRiskPoints,
  getTopSavings,
} from '../../features/gifts';
import type { GiftData } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import styles from '../../GiftTracker.module.css';
import AnalyticsCard, { EmptyCard } from './AnalyticsCard';

interface Props {
  data: GiftData;
}

const RiskCard: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker.analytics');
  const points = getRiskPoints(data);
  const highest = Math.max(0, ...points.map(({ price }) => price)) || 100;
  return (
    <AnalyticsCard
      icon={<WarningAmberRoundedIcon fontSize="inherit" />}
      title={t('risk')}
      help={t('riskHelp')}
    >
      <div className={styles.riskPlot}>
        {points.length === 0 && <EmptyCard message={t('riskEmpty')} />}
        {points.map(({ id, title, price, likelihood, isRisky }) => {
          const label = t('riskPoint', {
            title,
            price: formatMoney(price),
            likelihood,
          });
          return (
            <div
              key={id}
              role="img"
              aria-label={label}
              title={label}
              className={`${styles.riskPoint} ${isRisky ? styles.risky : ''}`}
              style={{
                left: `${(price / highest) * 100}%`,
                bottom: `${likelihood * 10}%`,
              }}
            />
          );
        })}
        <span className={styles.riskLow}>{formatMoney(0, 0)}</span>
        <span className={styles.riskHigh}>
          {t('high', { currency: CURRENCY })}
        </span>
      </div>
    </AnalyticsCard>
  );
};

const SavingsCard: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker.analytics');
  const rows = getTopSavings(data);
  return (
    <AnalyticsCard
      icon={<SavingsOutlinedIcon fontSize="inherit" />}
      title={t('savings')}
      help={t('savingsHelp')}
    >
      {rows.length === 0 && <EmptyCard message={t('savingsEmpty')} />}
      <div className={styles.meterList}>
        {rows.map(({ id, name, year, saved }, index) => (
          <div key={id} className={styles.savingsRow}>
            <span className={styles.savingsRank}>#{index + 1}</span>
            <span className={styles.savingsName}>
              {name} <small>({year})</small>
            </span>
            <strong className={styles.accentText}>
              +{formatMoney(saved, 0)}
            </strong>
          </div>
        ))}
      </div>
    </AnalyticsCard>
  );
};

const MissedCard: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker');
  const rows = getMissedGifts(data);
  return (
    <AnalyticsCard
      icon={<HeartBrokenOutlinedIcon fontSize="inherit" />}
      title={t('analytics.missed')}
      help={t('analytics.missedHelp')}
      isWide
    >
      {rows.length === 0 ?
        <EmptyCard message={t('analytics.missedEmpty')} />
      : <div className={styles.tableScroll}>
          <table className={styles.smallTable}>
            <thead>
              <tr>
                <th>{t('table.gift')}</th>
                <th>{t('table.person')}</th>
                <th>{t('table.price')}</th>
                <th>{t('table.score')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, title, name, year, price, score }) => (
                <tr key={id}>
                  <td>{title}</td>
                  <td>
                    {name} ({year})
                  </td>
                  <td className={styles.dangerText}>
                    {formatMoney(price, Number.isInteger(price) ? 0 : 2)}
                  </td>
                  <td>
                    <StarRoundedIcon fontSize="inherit" /> {score}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      }
    </AnalyticsCard>
  );
};

const RiskAndEfficiency: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker.analytics');
  return (
    <>
      <h2 className={styles.sectionHeading}>{t('riskAndEfficiency')}</h2>
      <div className={styles.analyticsGrid}>
        <RiskCard data={data} />
        <SavingsCard data={data} />
        <MissedCard data={data} />
      </div>
    </>
  );
};

export type RiskAndEfficiencyProps = Props;
export default RiskAndEfficiency;
