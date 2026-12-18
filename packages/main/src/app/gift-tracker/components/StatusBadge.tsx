import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded';
import StarHalfRoundedIcon from '@mui/icons-material/StarHalfRounded';
import ThumbDownOutlinedIcon from '@mui/icons-material/ThumbDownOutlined';
import { useTranslations } from 'next-intl';
import { CURRENCY, REJECTION_REASONS } from '../features/gifts';
import type { RejectedReasonKey } from '../features/gifts';
import styles from '../GiftTracker.module.css';

const icons: Record<RejectedReasonKey, React.ReactNode> = {
  hasIt: <HomeOutlinedIcon fontSize="inherit" />,
  expensive: <b>{CURRENCY}</b>,
  disliked: <ThumbDownOutlinedIcon fontSize="inherit" />,
  badReviews: <StarHalfRoundedIcon fontSize="inherit" />,
  outOfStock: <BlockRoundedIcon fontSize="inherit" />,
  other: <MoreHorizRoundedIcon fontSize="inherit" />,
};

interface Props {
  reason: RejectedReasonKey;
}

const StatusBadge: React.FC<Props> = ({ reason }) => {
  const t = useTranslations('giftTracker.reasons');
  return (
    <span
      className={styles.statusBadge}
      style={{ background: REJECTION_REASONS[reason].color }}
      role="img"
      aria-label={t(reason)}
      title={t(reason)}
    >
      {icons[reason]}
    </span>
  );
};

export type StatusBadgeProps = Props;
export default StatusBadge;
