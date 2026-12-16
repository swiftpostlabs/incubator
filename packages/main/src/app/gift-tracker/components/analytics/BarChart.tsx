import styles from '../../GiftTracker.module.css';

interface Bar {
  value: number;
  color: string;
  title?: string;
}

interface Column {
  label: string;
  bars: Bar[];
  /** Printed above a single bar. */
  valueLabel?: string;
}

interface Props {
  columns: Column[];
  formatAxis: (value: number) => string;
}

const BarChart: React.FC<Props> = ({ columns, formatAxis }) => {
  const max =
    Math.max(...columns.flatMap(({ bars }) => bars.map((b) => b.value))) || 1;
  const middle = formatAxis(max / 2);

  return (
    <div className={styles.chartWrapper}>
      <div className={styles.yAxis} aria-hidden="true">
        <span>{formatAxis(max)}</span>
        {/* Rounding can repeat the top label on small scales. */}
        <span>{middle === formatAxis(max) ? '' : middle}</span>
        <span>0</span>
      </div>
      <div className={styles.chartContent}>
        {columns.map(({ label, bars, valueLabel }) => (
          <div key={label} className={styles.chartCol}>
            <div className={styles.chartBars}>
              {bars.map(({ value, color, title }, index) => (
                <div
                  key={index}
                  className={bars.length > 1 ? styles.thinBar : styles.wideBar}
                  title={title}
                  style={{
                    height: `${(value / max) * 100}%`,
                    background: color,
                  }}
                >
                  {valueLabel !== undefined && (
                    <span className={styles.barValue}>{valueLabel}</span>
                  )}
                </div>
              ))}
            </div>
            <div className={styles.chartLabel}>{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

export type BarChartProps = Props;
export default BarChart;
