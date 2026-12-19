import AddRoundedIcon from '@mui/icons-material/AddRounded';
import Button from '@swiftpost/elysium/ui/base/Button';
import type { SxProps } from '@swiftpost/elysium/ui/types';
import { spreadSx } from '@swiftpost/elysium/utils/styles/sxProps';

interface Props {
  label: string;
  onClick: () => void;
  testId: string;
  /** Defaults to a plus. */
  icon?: React.ReactNode;
  isDisabled?: boolean;
  sx?: SxProps;
}

/**
 * The one way to add an item to a list (a person, an option, a gift): a
 * quiet full-width row with a dashed outline, where the next item would go.
 */
const AddButton: React.FC<Props> = ({
  label,
  onClick,
  testId,
  icon = <AddRoundedIcon />,
  isDisabled = false,
  sx,
}) => (
  <Button
    data-testid={testId}
    variant="outlined"
    color="inherit"
    startIcon={icon}
    disabled={isDisabled}
    onClick={onClick}
    sx={[
      {
        width: '100%',
        py: 1.25,
        borderStyle: 'dashed',
        borderColor: 'divider',
        color: 'text.secondary',
        '&:hover': { borderStyle: 'dashed', color: 'text.primary' },
      },
      ...spreadSx(sx),
    ]}
  >
    {label}
  </Button>
);

export type AddButtonProps = Props;
export default AddButton;
