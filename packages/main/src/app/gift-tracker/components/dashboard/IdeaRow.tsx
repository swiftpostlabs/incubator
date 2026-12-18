import PeopleOutlineRoundedIcon from '@mui/icons-material/PeopleOutlineRounded';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import AddLinkOutlinedIcon from '@mui/icons-material/AddLinkOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import NotesOutlinedIcon from '@mui/icons-material/NotesOutlined';
import { useTranslations } from 'next-intl';
import {
  CATEGORIES,
  getAssignees,
  getCost,
  getMainLink,
} from '../../features/gifts';
import type { Idea } from '../../features/gifts';
import { formatDay } from '../formatDay';
import { formatMoney } from '../formatMoney';
import Markdown from '../Markdown';
import type { DetailsFocus } from './IdeaDetailsDialog';
import StatusBadge from '../StatusBadge';
import styles from '../../GiftTracker.module.css';

interface Props {
  idea: Idea;
  members: string[];
  targetBudget: number;
  onToggle: () => void;
  onEdit: () => void;
  /** Opens the details, with the cursor in the notes or in a new link or variant. */
  onDetails: (focus: DetailsFocus) => void;
  onDelete: () => void;
  onCopy: () => void;
}

const IdeaRow: React.FC<Props> = ({
  idea,
  members,
  targetBudget,
  onToggle,
  onEdit,
  onDetails,
  onDelete,
  onCopy,
}) => {
  const t = useTranslations('giftTracker');
  const assignees = getAssignees(idea, members);
  const isForEveryone = assignees.length === members.length;
  const cost = getCost(idea);
  const url = getMainLink(idea);
  const chosen = idea.variants.find(({ id }) => id === idea.chosenVariant);
  const detailButtons: {
    focus: DetailsFocus;
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      focus: 'notes',
      label: t('details.notes'),
      icon: <NotesOutlinedIcon fontSize="inherit" />,
    },
    {
      focus: 'link',
      label: t('details.addLink'),
      icon: <AddLinkOutlinedIcon fontSize="inherit" />,
    },
    {
      focus: 'variant',
      label: t('details.addVariant'),
      icon: <LayersOutlinedIcon fontSize="inherit" />,
    },
  ];

  return (
    <div
      className={[
        styles.ideaRow,
        idea.selected && styles.active,
        idea.rejectionReason && styles.rejected,
      ]
        .filter(Boolean)
        .join(' ')}
      // The whole row is a larger target for the checkbox inside it.
      onClick={onToggle}
    >
      <div
        className={styles.likelihoodBar}
        style={{ width: `${idea.likelihood * 10}%` }}
      />
      <button
        type="button"
        role="checkbox"
        aria-checked={idea.selected}
        aria-label={t('idea.select', { title: idea.title })}
        className={styles.radioCircle}
      >
        {idea.selected && <span className={styles.dot} />}
      </button>
      <div className={styles.ideaDetails}>
        <div className={styles.ideaTitleRow}>
          <span
            className={styles.categoryIcon}
            role="img"
            aria-label={t(`categories.${idea.category}`)}
            title={t(`categories.${idea.category}`)}
          >
            {CATEGORIES[idea.category].icon}
          </span>
          {idea.qty > 1 && <span className={styles.qtyBadge}>{idea.qty}x</span>}
          <span title={idea.title}>{idea.title}</span>
          {chosen !== undefined ?
            <span className={styles.variantBadge}>· {chosen.title}</span>
          : idea.variants.length > 0 && (
              <span className={styles.variantBadge}>
                {t('details.variantCount', { count: idea.variants.length })}
              </span>
            )
          }
          {idea.rejectionReason !== '' && (
            <StatusBadge reason={idea.rejectionReason} />
          )}
          {members.length > 1 &&
            (isForEveryone ?
              <span
                className={`${styles.assigneeBadge} ${styles.shared}`}
                role="img"
                aria-label={t('idea.forEveryone')}
                title={t('idea.forEveryone')}
              >
                <PeopleOutlineRoundedIcon fontSize="inherit" />
              </span>
            : <span className={`${styles.assigneeBadge} ${styles.individual}`}>
                {assignees.join(', ')}
              </span>)}
          {idea.deliveryDate !== '' && (
            <span
              className={styles.dateBadge}
              title={t('idea.due', { date: idea.deliveryDate })}
            >
              <EventOutlinedIcon fontSize="inherit" />{' '}
              {formatDay(idea.deliveryDate)}
            </span>
          )}
        </div>
        <small>
          {t('idea.summary', {
            cost: formatMoney(cost, 0),
            score: idea.appreciation,
            likelihood: idea.likelihood,
          })}
          {targetBudget > 0 && cost > targetBudget && (
            <span
              className={styles.overBudgetIcon}
              role="img"
              aria-label={t('idea.overBudget')}
              title={t('idea.overBudget')}
            >
              <WarningAmberRoundedIcon fontSize="inherit" />
            </span>
          )}
        </small>
        <div
          className={styles.detailChips}
          // Not a click on the row, which would pick the gift.
          onClick={(event) => {
            event.stopPropagation();
          }}
        >
          {detailButtons.map(({ focus, label, icon }) => (
            <button
              key={focus}
              type="button"
              data-testid={`idea-${focus}`}
              className={styles.iconBtn}
              aria-label={`${label}: ${idea.title}`}
              title={label}
              onClick={() => {
                onDetails(focus);
              }}
            >
              {icon}
            </button>
          ))}
        </div>
        {idea.notes !== '' && (
          <div className={styles.ideaNotes}>
            <Markdown text={idea.notes} isPreview />
          </div>
        )}
      </div>
      {url !== null && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label={t('idea.openLink', { title: idea.title })}
          onClick={(event) => {
            event.stopPropagation();
          }}
        >
          <LinkRoundedIcon fontSize="inherit" />
        </a>
      )}
      <div
        className={styles.rowActions}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        <button
          type="button"
          data-testid="idea-copy"
          className={`${styles.iconBtn} ${styles.copy}`}
          aria-label={`${t('idea.copy')}: ${idea.title}`}
          title={t('idea.copy')}
          onClick={onCopy}
        >
          <ContentCopyOutlinedIcon fontSize="inherit" />
        </button>
        <button
          type="button"
          data-testid="idea-edit"
          className={`${styles.iconBtn} ${styles.edit}`}
          aria-label={`${t('idea.edit')}: ${idea.title}`}
          title={t('idea.edit')}
          onClick={onEdit}
        >
          <EditOutlinedIcon fontSize="inherit" />
        </button>
        <button
          type="button"
          data-testid="idea-delete"
          className={`${styles.iconBtn} ${styles.delete}`}
          aria-label={`${t('idea.delete')}: ${idea.title}`}
          title={t('idea.delete')}
          onClick={onDelete}
        >
          <CloseRoundedIcon fontSize="inherit" />
        </button>
      </div>
    </div>
  );
};

export type IdeaRowProps = Props;
export default IdeaRow;
