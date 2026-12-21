import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import DiamondOutlinedIcon from '@mui/icons-material/DiamondOutlined';
import SavingsOutlinedIcon from '@mui/icons-material/SavingsOutlined';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Chip from '@swiftpost/elysium/ui/base/Chip';
import { labelKeys } from '../features/gifts';
import type { LabelKey } from '../features/gifts';

const labelLooks: Record<LabelKey, { icon: React.ReactNode; color: string }> = {
  recommended: { icon: <StarRoundedIcon />, color: 'warning.light' },
  bestValue: { icon: <SavingsOutlinedIcon />, color: 'success.light' },
  safeBet: { icon: <VerifiedOutlinedIcon />, color: 'info.light' },
  premium: { icon: <DiamondOutlinedIcon />, color: 'secondary.light' },
  original: { icon: <AutoAwesomeOutlinedIcon />, color: 'error.light' },
};

interface Props {
  labels: LabelKey[];
}

/** An option's labels, as small marks in its line of details. */
const Labels: React.FC<Props> = ({ labels }) => {
  const t = useTranslations('giftTracker.labels');
  return labels.map((key) => (
    <Box
      component="span"
      key={key}
      data-testid="idea-label"
      data-name={key}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.25,
        color: labelLooks[key].color,
        fontWeight: 600,
        '& svg': { fontSize: 'inherit' },
      }}
    >
      {labelLooks[key].icon}
      {t(key)}
    </Box>
  ));
};

interface PickerProps {
  labels: LabelKey[];
  onChange: (labels: LabelKey[]) => void;
}

/** Every label, each a toggle. */
export const LabelPicker: React.FC<PickerProps> = ({ labels, onChange }) => {
  const t = useTranslations('giftTracker.labels');
  return (
    <Box
      role="group"
      aria-label={t('title')}
      sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}
    >
      {labelKeys.map((key) => {
        const isOn = labels.includes(key);
        return (
          <Chip
            key={key}
            icon={labelLooks[key].icon as React.ReactElement}
            label={t(key)}
            variant={isOn ? 'filled' : 'outlined'}
            aria-pressed={isOn}
            data-testid="details-label"
            data-name={key}
            onClick={() => {
              onChange(
                labelKeys.filter((other) =>
                  other === key ? !isOn : labels.includes(other),
                ),
              );
            }}
            sx={{
              '& .MuiChip-icon': { color: labelLooks[key].color },
            }}
          />
        );
      })}
    </Box>
  );
};

export type LabelsProps = Props;
export default Labels;
