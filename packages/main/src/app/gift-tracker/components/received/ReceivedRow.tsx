import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import NotesOutlinedIcon from '@mui/icons-material/NotesOutlined';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useTranslations } from 'next-intl';
import { CATEGORIES, toSafeUrl } from '../../features/gifts';
import type { ReceivedGift } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { formatDay } from '../formatDay';

interface Props {
  gift: ReceivedGift;
  onEdit: () => void;
  onDelete: () => void;
}

const ReceivedRow: React.FC<Props> = ({ gift, onEdit, onDelete }) => {
  const t = useTranslations('giftTracker');
  const { title, category, date, notes, appreciation } = gift;
  const url = toSafeUrl(gift.url);
  return (
    <li className={`${styles.ideaRow} ${styles.receivedRow}`}>
      <div className={styles.ideaDetails}>
        <div className={styles.ideaTitleRow}>
          <span
            className={styles.categoryIcon}
            role="img"
            aria-label={t(`categories.${category}`)}
            title={t(`categories.${category}`)}
          >
            {CATEGORIES[category].icon}
          </span>
          <span title={title}>{title}</span>
          {date !== '' && (
            <span className={styles.dateBadge}>
              <EventOutlinedIcon fontSize="inherit" /> {formatDay(date)}
            </span>
          )}
        </div>
        <small>
          {t('received.summary', {
            givers: gift.givers.join(', '),
            receivers: gift.receivers.join(', '),
          })}
          {appreciation > 0 && ` | ${t('form.score')}: ${appreciation}`}
        </small>
        {notes !== '' && (
          <div className={styles.ideaNotes}>
            <NotesOutlinedIcon fontSize="inherit" /> {notes}
          </div>
        )}
      </div>
      {url !== null && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label={t('idea.openLink', { title })}
        >
          <LinkRoundedIcon fontSize="inherit" />
        </a>
      )}
      <div className={styles.rowActions}>
        <button
          type="button"
          data-testid="received-edit"
          className={`${styles.iconBtn} ${styles.edit}`}
          aria-label={`${t('idea.edit')}: ${title}`}
          title={t('idea.edit')}
          onClick={onEdit}
        >
          <EditOutlinedIcon fontSize="inherit" />
        </button>
        <button
          type="button"
          data-testid="received-delete"
          className={`${styles.iconBtn} ${styles.delete}`}
          aria-label={`${t('received.delete')}: ${title}`}
          title={t('received.delete')}
          onClick={onDelete}
        >
          <CloseRoundedIcon fontSize="inherit" />
        </button>
      </div>
    </li>
  );
};

export type ReceivedRowProps = Props;
export default ReceivedRow;
