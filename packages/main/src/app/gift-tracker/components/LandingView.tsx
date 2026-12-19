'use client';

import CloudOutlinedIcon from '@mui/icons-material/CloudOutlined';
import ChecklistRoundedIcon from '@mui/icons-material/ChecklistRounded';
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded';
import DataUsageRoundedIcon from '@mui/icons-material/DataUsageRounded';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import { useGiftTracker } from '../GiftTrackerContext';
import { routes } from '../routes';

const features = [
  { key: 'plan', icon: <ChecklistRoundedIcon /> },
  { key: 'budget', icon: <DataUsageRoundedIcon /> },
  { key: 'learn', icon: <InsightsRoundedIcon /> },
] as const;

/**
 * What newcomers see first: what the gift tracker is, and two ways to start.
 * Anyone who has started before goes straight to the dashboard.
 */
const LandingView: React.FC = () => {
  const t = useTranslations('giftTracker.landing');
  const router = useRouter();
  const { hasStarted, markStarted, isDriveAvailable, openDrive } =
    useGiftTracker();

  useEffect(() => {
    if (hasStarted) {
      router.replace(routes.dashboard);
    }
  }, [hasStarted, router]);

  if (hasStarted) {
    return null;
  }

  const start = () => {
    markStarted();
    router.push(routes.dashboard);
  };

  return (
    <Stack
      component="section"
      data-testid="landing"
      gap={4}
      sx={{ maxWidth: 640, mx: 'auto', py: { xs: 3, sm: 6 } }}
    >
      <Stack gap={1.5}>
        <Text
          component="h2"
          sx={{
            m: 0,
            fontSize: { xs: '1.75rem', sm: '2.25rem' },
            fontWeight: 700,
            lineHeight: 1.2,
          }}
        >
          {t('title')}
        </Text>
        <Text sx={{ color: 'text.secondary', fontSize: '1.05rem' }}>
          {t('lead')}
        </Text>
      </Stack>

      <Stack component="ul" gap={2} sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {features.map(({ key, icon }) => (
          <Stack component="li" key={key} direction="row" gap={1.5}>
            <Box sx={{ color: 'primary.light', pt: 0.25 }} aria-hidden="true">
              {icon}
            </Box>
            <Box>
              <Text sx={{ fontWeight: 600 }}>{t(`features.${key}.title`)}</Text>
              <Text sx={{ color: 'text.secondary', fontSize: '0.95rem' }}>
                {t(`features.${key}.text`)}
              </Text>
            </Box>
          </Stack>
        ))}
      </Stack>

      <Stack gap={1.5}>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
          <Button
            data-testid="landing-local"
            variant="contained"
            size="large"
            onClick={start}
          >
            {t('startLocal')}
          </Button>
          {isDriveAvailable && (
            <Button
              data-testid="landing-google"
              variant="outlined"
              size="large"
              startIcon={<CloudOutlinedIcon />}
              onClick={() => {
                start();
                // The Drive dialog loads Google's sign-in only now, on request.
                openDrive();
              }}
            >
              {t('startGoogle')}
            </Button>
          )}
        </Stack>
        <Text sx={{ color: 'text.secondary', fontSize: '0.9rem' }}>
          {t('hint')}
        </Text>
      </Stack>
    </Stack>
  );
};

export default LandingView;
