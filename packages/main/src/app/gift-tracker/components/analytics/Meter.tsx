import Box from '@swiftpost/elysium/ui/base/Box';

interface Segment {
  percent: number;
  color: string;
  title?: string;
}

interface Props {
  segments: Segment[];
  height: number;
}

/** A horizontal bar filled from the left, in one or more colours. */
const Meter: React.FC<Props> = ({ segments, height }) => (
  <Box
    sx={{
      display: 'flex',
      width: '100%',
      height,
      overflow: 'hidden',
      borderRadius: `${height / 2}px`,
      bgcolor: 'rgba(255, 255, 255, 0.1)',
    }}
  >
    {segments.map(({ percent, color, title }) => (
      <Box
        key={color}
        title={title}
        sx={{
          width: `${percent}%`,
          bgcolor: color,
          borderRadius: segments.length === 1 ? `${height / 2}px` : undefined,
        }}
      />
    ))}
  </Box>
);

export type MeterProps = Props;
export default Meter;
