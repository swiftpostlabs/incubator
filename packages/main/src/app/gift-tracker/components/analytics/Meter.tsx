import styles from '../../GiftTracker.module.css';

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
  <div className={styles.meter} style={{ height, borderRadius: height / 2 }}>
    {segments.map(({ percent, color, title }) => (
      <div
        key={color}
        title={title}
        style={{
          width: `${percent}%`,
          background: color,
          borderRadius: segments.length === 1 ? height / 2 : undefined,
        }}
      />
    ))}
  </div>
);

export type MeterProps = Props;
export default Meter;
