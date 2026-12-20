import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded';
import StarHalfRoundedIcon from '@mui/icons-material/StarHalfRounded';
import ThumbDownOutlinedIcon from '@mui/icons-material/ThumbDownOutlined';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import type { SxProps } from '@swiftpost/elysium/ui/types';
import { spreadSx } from '@swiftpost/elysium/utils/styles/sxProps';
import { CURRENCY, REJECTION_REASONS } from '../features/gifts';
import type { RejectedReasonKey } from '../features/gifts';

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
  sx?: SxProps;
}

const StatusBadge: React.FC<Props> = ({ reason, sx }) => {
  const t = useTranslations('giftTracker.reasons');
  return (
    <Box
      component="span"
      role="img"
      aria-label={t(reason)}
      title={t(reason)}
      sx={[
        {
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 24,
          height: 24,
          ml: 0.75,
          px: 0.75,
          borderRadius: '12px',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          bgcolor: REJECTION_REASONS[reason].color,
          color: 'common.white',
          fontSize: '0.8rem',
          cursor: 'help',
        },
        ...spreadSx(sx),
      ]}
    >
      {icons[reason]}
    </Box>
  );
};

export type StatusBadgeProps = Props;
export default StatusBadge;
