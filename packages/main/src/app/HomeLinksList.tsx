'use client';

import Stack from '@swiftpost/elysium/ui/base/Stack';
import Link from '@swiftpost/elysium/ui/Link';
import { useTranslations } from 'next-intl';

const HomeLinksList: React.FC = () => {
  const t = useTranslations('home');
  return (
    <Stack alignItems="left" justifyContent="center" padding={4}>
      <Link href="/expense-tracker">{t('expenseTracker')}</Link>
      <Link href="/analytics-tools">{t('analyticsTools')}</Link>
      <Link href="/economic-bubble-analysis">
        {t('economicBubbleAnalysis')}
      </Link>
      <Link href="/meeting-scheduler">{t('meetingScheduler')}</Link>
      <Link href="/gift-tracker">{t('giftTracker')}</Link>
      {/* Add here more links when creating new features */}
    </Stack>
  );
};

export default HomeLinksList;
