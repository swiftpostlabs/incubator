import QueryStatsRoundedIcon from '@mui/icons-material/QueryStatsRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import { useTranslations } from 'next-intl';
import {
  CURRENCY,
  getPlanningHabits,
  getPriceDistribution,
  getProfiles,
  getYearTrends,
} from '../../features/gifts';
import type { GiftData } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import styles from '../../GiftTracker.module.css';
import AnalyticsCard, { EmptyCard } from './AnalyticsCard';
import BarChart from './BarChart';

interface Props {
  data: GiftData;
  years: number[];
}

const BAR_COLOR = 'var(--idea)';

const priceBandLabels = {
  under25: `<${CURRENCY}25`,
  to50: `${CURRENCY}25-50`,
  to100: `${CURRENCY}50-100`,
  over100: `${CURRENCY}100+`,
};

const formatWhole = (value: number) => String(Math.round(value));
// Axis ticks stay whole: cents on every tick would crowd the chart.
const formatWholeMoney = (value: number) => `${CURRENCY}${Math.round(value)}`;

const ProfilesCard: React.FC<Pick<Props, 'data'>> = ({ data }) => {
  const t = useTranslations('giftTracker');
  return (
    <AnalyticsCard
      icon={<QueryStatsRoundedIcon fontSize="inherit" />}
      title={t('analytics.profiling')}
      help={t('analytics.profilingHelp')}
      isWide
    >
      <div className={styles.tableScroll}>
        <table>
          <thead>
            <tr>
              <th>{t('table.person')}</th>
              <th>{t('analytics.totalReceived')}</th>
              <th>{t('analytics.averagePerGift')}</th>
              <th>{t('analytics.indecision')}</th>
            </tr>
          </thead>
          <tbody>
            {getProfiles(data).map(
              ({ person, totalSpent, averageSpent, indecision }) => (
                <tr key={person}>
                  <td>{person}</td>
                  <td>{formatMoney(totalSpent)}</td>
                  <td>{formatMoney(averageSpent)}</td>
                  <td
                    className={
                      indecision !== null && indecision > 3 ?
                        styles.dangerText
                      : undefined
                    }
                  >
                    {indecision === null ? '-' : `${indecision.toFixed(1)}x`}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </AnalyticsCard>
  );
};

const GeneralTrends: React.FC<Props> = ({ data, years }) => {
  const t = useTranslations('giftTracker.analytics');
  const trends = getYearTrends(data, years);
  const distribution = getPriceDistribution(data);
  const habits = getPlanningHabits(data);
  const hasGifts = distribution.some(({ count }) => count > 0);
  const hasHabits = habits.some(({ count }) => count > 0);

  return (
    <>
      <h2 className={styles.sectionHeading}>{t('generalTrends')}</h2>
      <div className={styles.analyticsGrid}>
        <AnalyticsCard
          icon={<BarChartRoundedIcon fontSize="inherit" />}
          title={t('adherence')}
          help={t('adherenceHelp')}
        >
          <BarChart
            formatAxis={formatWholeMoney}
            columns={trends.map(({ year, limit, spent }) => ({
              label: String(year),
              bars: [
                {
                  value: limit,
                  color: 'rgba(255, 255, 255, 0.1)',
                  title: t('budgetBar', { amount: formatMoney(limit) }),
                },
                {
                  value: spent,
                  color: spent > limit ? 'var(--danger)' : 'var(--accent)',
                  title: t('spentBar', { amount: formatMoney(spent) }),
                },
              ],
            }))}
          />
        </AnalyticsCard>

        <AnalyticsCard
          icon={<TrendingUpRoundedIcon fontSize="inherit" />}
          title={t('inflation')}
          help={t('inflationHelp')}
        >
          {hasGifts ?
            <BarChart
              formatAxis={formatWholeMoney}
              columns={trends.map(({ year, averagePrice }) => ({
                label: String(year),
                bars: [{ value: averagePrice, color: BAR_COLOR }],
                valueLabel: formatMoney(averagePrice),
              }))}
            />
          : <EmptyCard />}
        </AnalyticsCard>

        <AnalyticsCard
          icon={<CalendarMonthOutlinedIcon fontSize="inherit" />}
          title={t('planning')}
          help={t('planningHelp')}
          note={t('planningNote')}
        >
          {hasHabits ?
            <BarChart
              formatAxis={formatWhole}
              columns={habits.map(({ band, count }) => ({
                label: t(band),
                bars: [{ value: count, color: BAR_COLOR }],
                valueLabel: String(count),
              }))}
            />
          : <EmptyCard message={t('planningEmpty')} />}
        </AnalyticsCard>

        <AnalyticsCard
          icon={<BarChartRoundedIcon fontSize="inherit" />}
          title={t('distribution')}
          help={t('distributionHelp')}
        >
          {hasGifts ?
            <BarChart
              formatAxis={formatWhole}
              columns={distribution.map(({ band, count }) => ({
                label: priceBandLabels[band],
                bars: [{ value: count, color: BAR_COLOR }],
                valueLabel: String(count),
              }))}
            />
          : <EmptyCard />}
        </AnalyticsCard>

        <ProfilesCard data={data} />
      </div>
    </>
  );
};

export type GeneralTrendsProps = Props;
export default GeneralTrends;
