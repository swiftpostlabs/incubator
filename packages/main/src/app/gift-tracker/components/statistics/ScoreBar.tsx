import Box from '@swiftpost/elysium/ui/base/Box';

interface Props {
  score: number;
  /** Shown instead of the number when there is no score. */
  emptyLabel?: string;
}

const ScoreBar: React.FC<Props> = ({ score, emptyLabel }) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      width: `${score * 10}%`,
      height: 20,
      pl: 0.625,
      borderRadius: '4px',
      bgcolor: 'primary.main',
      color: 'common.white',
      fontSize: '0.7rem',
      whiteSpace: 'nowrap',
    }}
  >
    {score === 0 && emptyLabel !== undefined ? emptyLabel : score}
  </Box>
);

export type ScoreBarProps = Props;
export default ScoreBar;
