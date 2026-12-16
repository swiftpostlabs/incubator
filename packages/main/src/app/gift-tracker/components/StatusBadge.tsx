import { useTranslations } from 'next-intl';
import { REJECTION_REASONS } from '../features/gifts';
import type { RejectedReasonKey } from '../features/gifts';
import styles from '../GiftTracker.module.css';

interface Props {
  reason: RejectedReasonKey;
}

const StatusBadge: React.FC<Props> = ({ reason }) => {
  const t = useTranslations('giftTracker.reasons');
  const { icon, color } = REJECTION_REASONS[reason];
  return (
    <span
      className={styles.statusBadge}
      style={{ background: color }}
      role="img"
      aria-label={t(reason)}
      title={t(reason)}
    >
      {reason === 'expensive' ?
        <b>{icon}</b>
      : icon}
    </span>
  );
};

export type StatusBadgeProps = Props;
export default StatusBadge;
