import CloudOutlinedIcon from '@mui/icons-material/CloudOutlined';
import { useTranslations } from 'next-intl';
import type { DriveSync } from '@/features/google-drive-sync';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import { alpha } from '@swiftpost/elysium/utils/styles/color';

interface Props {
  drive: DriveSync;
  hasData: boolean;
  onPress: () => void;
}

/** Points to Drive while this page is not loading from or saving to it. */
const DriveNotice: React.FC<Props> = ({ drive, hasData, onPress }) => {
  const t = useTranslations('giftTracker.drive');
  const isOff = drive.status === 'disconnected' || drive.status === 'error';
  if (!drive.isAvailable || !isOff || (hasData && !drive.isLinked)) {
    return null;
  }
  const { errorCode, needsReconnect } = drive;
  const getMessage = () => {
    if (needsReconnect) {
      return t('noticeLinked');
    }
    return errorCode === null ? t('noticeEmpty') : t(`errors.${errorCode}`);
  };

  return (
    <Box
      role="status"
      sx={(theme) => ({
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1.5,
        mb: 2.5,
        p: 1.875,
        borderRadius: '12px',
        border: `1px solid ${alpha(theme.palette.primary.main, 0.3)}`,
        bgcolor: alpha(theme.palette.primary.main, 0.1),
      })}
    >
      <Box component="span" sx={{ flex: '1 1 220px' }}>
        {getMessage()}
      </Box>
      <Button
        variant="contained"
        size="small"
        data-testid="drive-notice-action"
        startIcon={<CloudOutlinedIcon />}
        onClick={onPress}
      >
        {needsReconnect ? t('reconnect') : t('noticeAction')}
      </Button>
    </Box>
  );
};

export type DriveNoticeProps = Props;
export default DriveNotice;
