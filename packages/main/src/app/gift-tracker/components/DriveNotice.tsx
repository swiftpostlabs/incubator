import CloudOutlinedIcon from '@mui/icons-material/CloudOutlined';
import { useTranslations } from 'next-intl';
import type { DriveSync } from '@/features/google-drive-sync';
import styles from '../GiftTracker.module.css';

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
    <div className={styles.driveNotice} role="status">
      <span>{getMessage()}</span>
      <button type="button" data-testid="drive-notice-action" onClick={onPress}>
        <CloudOutlinedIcon fontSize="inherit" />{' '}
        {needsReconnect ? t('reconnect') : t('noticeAction')}
      </button>
    </div>
  );
};

export type DriveNoticeProps = Props;
export default DriveNotice;
