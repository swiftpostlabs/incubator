import EditNoteOutlinedIcon from '@mui/icons-material/EditNoteOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import { useTranslations } from 'next-intl';
import Chip from '@swiftpost/elysium/ui/base/Chip';
import Tooltip from '@swiftpost/elysium/ui/base/Tooltip';

interface Props {
  isResearched: boolean;
  onToggle: () => void;
  /** What it marks, for screen readers: a person or an option. */
  subject: string;
  testId: string;
}

/**
 * "Draft" until the information is collected, then "Researched". A tap
 * switches it, so drafts stand apart from what has been looked into.
 */
const ResearchChip: React.FC<Props> = ({
  isResearched,
  onToggle,
  subject,
  testId,
}) => {
  const t = useTranslations('giftTracker.research');
  return (
    <Tooltip title={t(isResearched ? 'markDraft' : 'markResearched')}>
      <Chip
        size="small"
        data-testid={testId}
        data-state={isResearched ? 'researched' : 'draft'}
        role="switch"
        aria-checked={isResearched}
        aria-label={t('label', { subject })}
        icon={
          isResearched ?
            <FactCheckOutlinedIcon fontSize="small" />
          : <EditNoteOutlinedIcon fontSize="small" />
        }
        label={t(isResearched ? 'researched' : 'draft')}
        variant={isResearched ? 'filled' : 'outlined'}
        color={isResearched ? 'success' : 'default'}
        onClick={(event) => {
          // The option row opens its details on a click; this is not one.
          event.stopPropagation();
          onToggle();
        }}
        sx={[
          { height: 22, fontSize: '0.75rem' },
          !isResearched && { color: 'text.secondary', borderStyle: 'dashed' },
        ]}
      />
    </Tooltip>
  );
};

export type ResearchChipProps = Props;
export default ResearchChip;
