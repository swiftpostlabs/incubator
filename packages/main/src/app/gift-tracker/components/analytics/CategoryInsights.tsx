import SellOutlinedIcon from '@mui/icons-material/SellOutlined';
import BiotechOutlinedIcon from '@mui/icons-material/BiotechOutlined';
import PsychologyOutlinedIcon from '@mui/icons-material/PsychologyOutlined';
import FavoriteBorderRoundedIcon from '@mui/icons-material/FavoriteBorderRounded';
import GpsFixedRoundedIcon from '@mui/icons-material/GpsFixedRounded';
import TrendingDownRoundedIcon from '@mui/icons-material/TrendingDownRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import { useTranslations } from 'next-intl';
import {
  CATEGORIES,
  getCategoryLove,
  getInterests,
  getIntuition,
  getSpendByCategory,
} from '../../features/gifts';
import type { GiftData } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import styles from '../../GiftTracker.module.css';
import AnalyticsCard, { EmptyCard } from './AnalyticsCard';
import Meter from './Meter';

interface Props {
  data: GiftData;
}

const colors = {
  spotOn: 'var(--accent)',
  under: 'var(--individual)',
  over: 'var(--danger)',
};

const SpendCard: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker');
  const rows = getSpendByCategory(data);
  const highest = rows.at(0)?.spend || 1;
  return (
    <AnalyticsCard
      icon={<SellOutlinedIcon fontSize="inherit" />}
      title={t('analytics.spend')}
      help={t('analytics.spendHelp')}
    >
      {rows.length === 0 && <EmptyCard />}
      <div className={styles.meterList}>
        {rows.map(({ category, spend }) => (
          <div key={category}>
            <div className={styles.meterLabel}>
              <span>
                {CATEGORIES[category].icon} {t(`categories.${category}`)}
              </span>
              <span>{formatMoney(spend, 0)}</span>
            </div>
            <Meter
              height={6}
              segments={[
                {
                  percent: (spend / highest) * 100,
                  color: CATEGORIES[category].color,
                },
              ]}
            />
          </div>
        ))}
      </div>
    </AnalyticsCard>
  );
};

const InterestsCard: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker');
  const rows = getInterests(data);
  return (
    <AnalyticsCard
      icon={<BiotechOutlinedIcon fontSize="inherit" />}
      title={t('analytics.dna')}
      help={t('analytics.dnaHelp')}
      note={t('analytics.dnaNote')}
    >
      {rows.length === 0 && <EmptyCard message={t('analytics.dnaEmpty')} />}
      <div className={styles.interestList}>
        {rows.map(({ person, category, count, percent }) => (
          <div key={person} className={styles.interestRow}>
            <span>{person}</span>
            <span className={styles.interestCategory}>
              <small>
                {Math.round(percent)}% ({count})
              </small>
              <span
                role="img"
                aria-label={t(`categories.${category}`)}
                title={t(`categories.${category}`)}
              >
                {CATEGORIES[category].icon}
              </span>
            </span>
          </div>
        ))}
      </div>
    </AnalyticsCard>
  );
};

const IntuitionCard: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker');
  const intuition = getIntuition(data);
  const results = [
    {
      key: 'spotOn',
      icon: <GpsFixedRoundedIcon fontSize="inherit" />,
      label: t('analytics.accurate'),
    },
    {
      key: 'under',
      icon: <TrendingDownRoundedIcon fontSize="inherit" />,
      label: t('analytics.under'),
    },
    {
      key: 'over',
      icon: <TrendingUpRoundedIcon fontSize="inherit" />,
      label: t('analytics.over'),
    },
  ] as const;

  return (
    <AnalyticsCard
      icon={<PsychologyOutlinedIcon fontSize="inherit" />}
      title={t('analytics.intuition')}
      help={t('analytics.intuitionHelp')}
      note={t('analytics.intuitionNote')}
    >
      {intuition.total === 0 ?
        <EmptyCard message={t('analytics.intuitionEmpty')} />
      : <>
          <div className={styles.intuitionList}>
            {results.map(({ key, icon, label }) => (
              <div key={key}>
                <div className={styles.intuitionLabel}>
                  <span>
                    {icon} {label}
                  </span>
                  <span>{Math.round(intuition[key])}%</span>
                </div>
                <Meter
                  height={8}
                  segments={[{ percent: intuition[key], color: colors[key] }]}
                />
              </div>
            ))}
          </div>
          <div className={styles.byCategory}>
            <h4>{t('analytics.byCategory')}</h4>
            {intuition.byCategory.map(({ category, under, spotOn, over }) => (
              <div key={category}>
                <div className={styles.meterLabel}>
                  <span>
                    {CATEGORIES[category].icon} {t(`categories.${category}`)}
                  </span>
                  <span className={styles.accentText}>
                    {t('analytics.accuracy', { percent: Math.round(spotOn) })}
                  </span>
                </div>
                <Meter
                  height={6}
                  segments={[
                    {
                      percent: under,
                      color: colors.under,
                      title: `${t('analytics.under')}: ${Math.round(under)}%`,
                    },
                    {
                      percent: spotOn,
                      color: colors.spotOn,
                      title: `${t('analytics.accurate')}: ${Math.round(spotOn)}%`,
                    },
                    {
                      percent: over,
                      color: colors.over,
                      title: `${t('analytics.over')}: ${Math.round(over)}%`,
                    },
                  ]}
                />
              </div>
            ))}
          </div>
        </>
      }
    </AnalyticsCard>
  );
};

const LoveCard: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker');
  const rows = getCategoryLove(data);
  return (
    <AnalyticsCard
      icon={<FavoriteBorderRoundedIcon fontSize="inherit" />}
      title={t('analytics.love')}
      help={t('analytics.loveHelp')}
      note={t('analytics.loveNote')}
    >
      {rows.length === 0 && <EmptyCard />}
      <div className={styles.meterList}>
        {rows.map(({ category, count, score }) => (
          <div key={category} className={styles.loveRow}>
            <div className={styles.loveIcon}>{CATEGORIES[category].icon}</div>
            <div className={styles.loveMeter}>
              <div className={styles.meterLabel}>
                <span>
                  {t(`categories.${category}`)} ({count})
                </span>
                <strong className={score >= 8 ? styles.accentText : undefined}>
                  <StarRoundedIcon fontSize="inherit" /> {score.toFixed(1)}
                </strong>
              </div>
              <Meter
                height={4}
                segments={[
                  { percent: score * 10, color: CATEGORIES[category].color },
                ]}
              />
            </div>
          </div>
        ))}
      </div>
    </AnalyticsCard>
  );
};

const CategoryInsights: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker.analytics');
  return (
    <>
      <h2 className={styles.sectionHeading}>{t('categoryInsights')}</h2>
      <div className={styles.analyticsGrid}>
        <SpendCard data={data} />
        <InterestsCard data={data} />
        <IntuitionCard data={data} />
        <LoveCard data={data} />
      </div>
    </>
  );
};

export type CategoryInsightsProps = Props;
export default CategoryInsights;
