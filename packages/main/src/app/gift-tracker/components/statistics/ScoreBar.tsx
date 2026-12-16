import styles from '../../GiftTracker.module.css';

interface Props {
  score: number;
  /** Shown instead of the number when there is no score. */
  emptyLabel?: string;
}

const ScoreBar: React.FC<Props> = ({ score, emptyLabel }) => (
  <div className={styles.scoreBar} style={{ width: `${score * 10}%` }}>
    {score === 0 && emptyLabel !== undefined ? emptyLabel : score}
  </div>
);

export type ScoreBarProps = Props;
export default ScoreBar;
