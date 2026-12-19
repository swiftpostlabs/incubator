import PeopleOutlineRoundedIcon from '@mui/icons-material/PeopleOutlineRounded';
import { useTranslations } from 'next-intl';
import type { GiftShare } from '../../features/gifts';
import Box from '@swiftpost/elysium/ui/base/Box';
import { giftColors } from '../../theme';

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
        <Box
          component="span"
          role="img"
          aria-label={sharedLabel}
          title={sharedLabel}
          sx={{
            ml: 0.75,
            color: giftColors.shared,
            fontSize: '1rem',
            cursor: 'help',
          }}
        >
          <PeopleOutlineRoundedIcon fontSize="inherit" />
        </Box>
      )}
    </>
  );
};

export type GiftNameProps = Props;
export default GiftName;
