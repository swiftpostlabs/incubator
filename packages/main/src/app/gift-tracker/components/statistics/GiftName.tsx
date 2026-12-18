import PeopleOutlineRoundedIcon from '@mui/icons-material/PeopleOutlineRounded';
import { useTranslations } from 'next-intl';
import type { GiftShare } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';

interface Props {
  gift: GiftShare;
}

const GiftName: React.FC<Props> = ({ gift }) => {
  const t = useTranslations('giftTracker');
  if (gift.title === null) {
    return t('table.noSelection');
  }
  const sharedLabel = t('sharedGift', { name: gift.cardName });
  return (
    <>
      {gift.title}
      {gift.qty > 1 && ` (x${gift.qty})`}{' '}
      {gift.isShared && (
        <span
          className={styles.sharedBadgeIcon}
          role="img"
          aria-label={sharedLabel}
          title={sharedLabel}
        >
          <PeopleOutlineRoundedIcon fontSize="inherit" />
        </span>
      )}
    </>
  );
};

export type GiftNameProps = Props;
export default GiftName;
