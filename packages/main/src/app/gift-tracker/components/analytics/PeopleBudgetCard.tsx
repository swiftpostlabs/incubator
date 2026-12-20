import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import { getBudgetRecords } from '../../features/gifts';
import type { GiftData, PersonBudgetRecord } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import AnalyticsCard, { EmptyCard } from './AnalyticsCard';

/** Over budget reads red, under green, on budget plain. */
const getTone = (percent: number) =>
  percent > 100 ? 'error.light'
  : percent < 100 ? 'success.main'
  : 'text.primary';

const PersonRow: React.FC<{ record: PersonBudgetRecord }> = ({ record }) => {
  const t = useTranslations('giftTracker.analytics');
  const [isOpen, setIsOpen] = useState(false);
  const { name, years, overCount, underCount, averagePercent } = record;
  return (
    <Box
      component="li"
      data-testid="person-budget"
      data-name={name}
      sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
    >
      <Box
        component="button"
        type="button"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
        sx={{
          width: '100%',
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto auto',
          alignItems: 'center',
          columnGap: 1.5,
          py: 1,
          px: 0,
          border: 0,
          bgcolor: 'transparent',
          color: 'text.primary',
          font: 'inherit',
          textAlign: 'left',
          cursor: 'pointer',
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Box
            sx={{
              fontWeight: 600,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {name}
          </Box>
          <Box sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>
            <Box
              component="span"
              sx={{ color: overCount > 0 ? 'error.light' : 'inherit' }}
            >
              {t('overTimes', { count: overCount })}
            </Box>
            {' · '}
            <Box
              component="span"
              sx={{ color: underCount > 0 ? 'success.main' : 'inherit' }}
            >
              {t('underTimes', { count: underCount })}
            </Box>
            {' · '}
            {t('yearsCounted', { count: years.length })}
          </Box>
        </Box>
        <Box
          data-testid="person-budget-average"
          title={t('averageOfBudget')}
          sx={{ fontWeight: 700, color: getTone(averagePercent) }}
        >
          {Math.round(averagePercent)}%
        </Box>
        {isOpen ?
          <ExpandLessRoundedIcon fontSize="small" />
        : <ExpandMoreRoundedIcon fontSize="small" />}
      </Box>
      {isOpen && (
        <Box
          component="ul"
          data-testid="person-budget-years"
          sx={{ listStyle: 'none', m: 0, p: 0, pb: 1, fontSize: '0.85rem' }}
        >
          {[...years].reverse().map(({ year, budget, spent }) => (
            <Box
              component="li"
              key={year}
              sx={{
                display: 'grid',
                gridTemplateColumns: '3.5rem minmax(0, 1fr) auto',
                columnGap: 1,
                color: 'text.secondary',
              }}
            >
              <span>{year}</span>
              <span>
                {t('spentOfBudget', {
                  spent: formatMoney(spent),
                  budget: formatMoney(budget),
                })}
              </span>
              <Box
                component="span"
                sx={{ color: getTone((spent / budget) * 100) }}
              >
                {Math.round((spent / budget) * 100)}%
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
};

interface Props {
  data: GiftData;
}

/**
 * For whom we go over budget most often, and for whom we save: each person's
 * finished years, with the average of spent against budget.
 */
const PeopleBudgetCard: React.FC<Props> = ({ data }) => {
  const t = useTranslations('giftTracker.analytics');
  const [currentYear] = useState(() => new Date().getFullYear());
  const records = getBudgetRecords(data, currentYear);
  return (
    <AnalyticsCard
      icon={<AccountBalanceWalletOutlinedIcon fontSize="inherit" />}
      title={t('peopleBudget')}
      help={t('peopleBudgetHelp')}
      note={t('peopleBudgetNote')}
      isWide
    >
      {records.length === 0 ?
        <EmptyCard message={t('peopleBudgetEmpty')} />
      : <Box
          component="ul"
          data-testid="people-budget"
          sx={{ listStyle: 'none', m: 0, p: 0 }}
        >
          {records.map((record) => (
            <PersonRow key={record.key} record={record} />
          ))}
        </Box>
      }
    </AnalyticsCard>
  );
};

export type PeopleBudgetCardProps = Props;
export default PeopleBudgetCard;
