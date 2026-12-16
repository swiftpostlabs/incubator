import { useTranslations } from 'next-intl';
import { getKpis } from '../../features/gifts';
import type { GiftData } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import styles from '../../GiftTracker.module.css';
import CategoryInsights from './CategoryInsights';
import GeneralTrends from './GeneralTrends';
import RiskAndEfficiency from './RiskAndEfficiency';

interface Props {
  data: GiftData;
  years: number[];
}

const AnalyticsView: React.FC<Props> = ({ data, years }) => {
  const t = useTranslations('giftTracker.analytics');
  const { totalSpent, giftCount, averageCost } = getKpis(data);
  const kpis = [
    { label: t('lifetimeSpend'), value: formatMoney(totalSpent, 0) },
    { label: t('giftsBought'), value: String(giftCount) },
    { label: t('averageCost'), value: formatMoney(averageCost, 0) },
  ];

  return (
    <div>
      <div className={styles.kpiRow}>
        {kpis.map(({ label, value }) => (
          <div key={label} className={styles.kpiCard}>
            <div className={styles.kpiValue}>{value}</div>
            <div className={styles.kpiLabel}>{label}</div>
          </div>
        ))}
      </div>
      <CategoryInsights data={data} />
      <RiskAndEfficiency data={data} />
      <GeneralTrends data={data} years={years} />
    </div>
  );
};

export type AnalyticsViewProps = Props;
export default AnalyticsView;
