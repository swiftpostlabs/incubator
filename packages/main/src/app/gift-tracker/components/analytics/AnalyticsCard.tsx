import { useTranslations } from 'next-intl';
import styles from '../../GiftTracker.module.css';

interface Props {
  icon: React.ReactNode;
  title: string;
  help: string;
  note?: string;
  isWide?: boolean;
  children: React.ReactNode;
}

const AnalyticsCard: React.FC<Props> = ({
  icon,
  title,
  help,
  note,
  isWide = false,
  children,
}) => (
  <section
    className={`${styles.analyticsCard} ${isWide ? styles.wide : ''}`}
    aria-label={title}
  >
    <h3>
      {icon} {title}
      <button type="button" className={styles.infoIcon} aria-label={help}>
        i
        <span className={styles.tooltipText} aria-hidden="true">
          {help}
        </span>
      </button>
    </h3>
    {note !== undefined && <div className={styles.cardNote}>{note}</div>}
    {children}
  </section>
);

interface EmptyProps {
  message?: string;
}

export const EmptyCard: React.FC<EmptyProps> = ({ message }) => {
  const t = useTranslations('giftTracker.analytics');
  return <div className={styles.previewEmpty}>{message ?? t('noData')}</div>;
};

export type AnalyticsCardProps = Props;
export default AnalyticsCard;
