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
import StatusBadge from '../StatusBadge';
import styles from '../../GiftTracker.module.css';

interface Props {
  idea: Idea;
  members: string[];
  targetBudget: number;
  onToggle: () => void;
  onEdit: () => void;
  onDetails: () => void;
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
          {chosen !== undefined && (
            <span className={styles.variantBadge}>· {chosen.title}</span>
          )}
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
                👥
              </span>
            : <span className={`${styles.assigneeBadge} ${styles.individual}`}>
                {assignees.join(', ')}
              </span>)}
          {idea.deliveryDate !== '' && (
            <span
              className={styles.dateBadge}
              title={t('idea.due', { date: idea.deliveryDate })}
            >
              📅 {formatDay(idea.deliveryDate)}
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
              ⚠️
            </span>
          )}
        </small>
        <button
          type="button"
          data-testid="idea-details"
          className={styles.detailsLink}
          aria-label={`${t('details.open')}: ${idea.title}`}
          onClick={(event) => {
            // Not a click on the row, which would pick the gift.
            event.stopPropagation();
            onDetails();
          }}
        >
          ⓘ {t('details.open')}
          {chosen === undefined &&
            idea.variants.length > 0 &&
            ` · ${t('details.variantCount', { count: idea.variants.length })}`}
        </button>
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
          🔗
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
          ❐
        </button>
        <button
          type="button"
          data-testid="idea-edit"
          className={`${styles.iconBtn} ${styles.edit}`}
          aria-label={`${t('idea.edit')}: ${idea.title}`}
          title={t('idea.edit')}
          onClick={onEdit}
        >
          ✎
        </button>
        <button
          type="button"
          data-testid="idea-delete"
          className={`${styles.iconBtn} ${styles.delete}`}
          aria-label={`${t('idea.delete')}: ${idea.title}`}
          title={t('idea.delete')}
          onClick={onDelete}
        >
          ×
        </button>
      </div>
    </div>
  );
};

export type IdeaRowProps = Props;
export default IdeaRow;
