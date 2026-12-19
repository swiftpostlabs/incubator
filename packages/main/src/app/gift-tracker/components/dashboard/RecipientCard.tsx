import CallSplitRoundedIcon from '@mui/icons-material/CallSplitRounded';
import UndoRoundedIcon from '@mui/icons-material/UndoRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CURRENCY,
  getBoughtIdeas,
  isGroup,
  sumCost,
  getMainLink,
} from '../../features/gifts';
import type { GiftActions, Idea, Recipient } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import styles from '../../GiftTracker.module.css';
import IdeaDetailsDialog from './IdeaDetailsDialog';
import type { DetailsFocus } from './IdeaDetailsDialog';
import IdeaForm from './IdeaForm';
import IdeaRow from './IdeaRow';

const sortOrders = {
  default: undefined,
  likelihood: (a: Idea, b: Idea) => b.likelihood - a.likelihood,
  price: (a: Idea, b: Idea) => a.price - b.price,
  score: (a: Idea, b: Idea) => b.appreciation - a.appreciation,
} as const;
type SortKey = keyof typeof sortOrders;
const sortKeys = Object.keys(sortOrders) as SortKey[];

interface BudgetStatusProps {
  spent: number;
  limit: number;
}

const BudgetStatus: React.FC<BudgetStatusProps> = ({ spent, limit }) => {
  const t = useTranslations('giftTracker.card');
  const percent = Math.round((Math.abs(spent - limit) / limit) * 100);

  if (limit > 0 && spent > limit) {
    return (
      <span
        className={styles.budgetWarningText}
        title={t('totalSelected', { amount: formatMoney(spent) })}
      >
        {t('over', { percent })}
      </span>
    );
  }
  if (limit > 0 && spent < limit) {
    return (
      <span
        className={styles.budgetSuccessText}
        title={t('amountSaved', { amount: formatMoney(limit - spent) })}
      >
        {t('saved', { percent })}
      </span>
    );
  }
  return (
    <span title={t('totalSelected', { amount: formatMoney(spent) })}>
      {formatMoney(spent, 0)}
    </span>
  );
};

interface Props {
  recipient: Recipient;
  actions: GiftActions;
  onCopyIdea: (idea: Idea) => void;
  onDeleteIdea: (idea: Idea) => void;
  onDismissGroup: () => void;
  onRemove: () => void;
  onToggleArchived: () => void;
}

const RecipientCard: React.FC<Props> = ({
  recipient,
  actions,
  onCopyIdea,
  onDeleteIdea,
  onDismissGroup,
  onRemove,
  onToggleArchived,
}) => {
  const t = useTranslations('giftTracker');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [details, setDetails] = useState<{
    ideaId: string;
    focus: DetailsFocus;
  } | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('default');

  const { id, name, members, ideas, isArchived, targetBudget } = recipient;
  // The live idea, so a choice made in the dialog shows at once; gone if deleted.
  const detailsIdea = ideas.find((idea) => idea.id === details?.ideaId);
  const bought = getBoughtIdeas(recipient);
  const spent = sumCost(bought);
  const sortOrder = sortOrders[sortKey];
  const sortedIdeas = sortOrder ? [...ideas].sort(sortOrder) : ideas;
  const archiveLabel = t(isArchived ? 'card.markNotDone' : 'card.markDone');

  return (
    <article
      className={`${styles.recipientCard} ${isArchived ? styles.archived : ''}`}
      aria-label={name}
    >
      <div className={styles.cardHeader}>
        <div className={styles.cardHeaderTop}>
          <h2>{name}</h2>
          <div className={styles.cardActions}>
            {isGroup(recipient) && (
              <button
                type="button"
                data-testid="group-dismiss"
                className={`${styles.iconBtn} ${styles.split}`}
                aria-label={t('card.dismissGroup')}
                title={`${t('card.dismissGroup')} (${members.join(', ')})`}
                onClick={onDismissGroup}
              >
                <CallSplitRoundedIcon fontSize="inherit" />
              </button>
            )}
            <button
              type="button"
              className={`${styles.iconBtn} ${styles.archive}`}
              aria-label={archiveLabel}
              title={archiveLabel}
              onClick={onToggleArchived}
            >
              {isArchived ?
                <UndoRoundedIcon fontSize="inherit" />
              : <CheckRoundedIcon fontSize="inherit" />}
            </button>
            <button
              type="button"
              data-testid="person-delete"
              className={`${styles.iconBtn} ${styles.delete}`}
              aria-label={t('card.delete')}
              title={t('card.delete')}
              onClick={onRemove}
            >
              <CloseRoundedIcon fontSize="inherit" />
            </button>
          </div>
        </div>
        <div className={styles.cardMetaRow}>
          <div className={styles.budgetControl}>
            <BudgetStatus spent={spent} limit={targetBudget} />
            <span className={styles.budgetDivider}>/</span>
            <input
              className={styles.budgetInput}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              aria-label={t('card.targetBudget')}
              title={t('card.targetBudget')}
              placeholder={t('card.limit')}
              value={targetBudget || ''}
              onChange={(event) => {
                actions.setTargetBudget(
                  id,
                  Math.max(0, parseFloat(event.target.value) || 0),
                );
              }}
            />
          </div>
          <select
            className={styles.sortSelect}
            aria-label={t('card.sort')}
            title={t('card.sort')}
            value={sortKey}
            onChange={(event) => {
              setSortKey(event.target.value as SortKey);
            }}
          >
            {sortKeys.map((key) => (
              <option key={key} value={key}>
                {t(`sort.${key}`, { currency: CURRENCY })}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.selectedGiftPreview}>
        {bought.length === 0 && (
          <div className={styles.previewEmpty}>{t('card.noGift')}</div>
        )}
        {bought.map((idea) => {
          const url = getMainLink(idea);
          return (
            <div key={idea.id} className={styles.previewContent}>
              <div className={styles.previewTitle}>
                {idea.qty > 1 && (
                  <strong className={styles.qtyBadge}>{idea.qty}x</strong>
                )}{' '}
                <strong>{idea.title}</strong>
              </div>
              {url !== null && (
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t('idea.openLink', { title: idea.title })}
                >
                  <LinkRoundedIcon fontSize="inherit" />
                </a>
              )}
            </div>
          );
        })}
        {bought.length > 0 && targetBudget === 0 && (
          <div className={styles.previewTotal}>
            {t('total')}: {formatMoney(spent)}
          </div>
        )}
      </div>

      <div className={styles.ideasList}>
        <h3 className={styles.optionsHeading}>
          {t('card.options', { count: ideas.length })}
        </h3>
        {sortedIdeas.map((idea) =>
          editingId === idea.id ?
            <IdeaForm
              key={idea.id}
              idea={idea}
              members={members}
              onSave={(_draft, changes) => {
                actions.updateIdea(id, idea.id, changes);
                setEditingId(null);
              }}
              onCancel={() => {
                setEditingId(null);
              }}
            />
          : <IdeaRow
              key={idea.id}
              idea={idea}
              members={members}
              targetBudget={targetBudget}
              onToggle={() => {
                actions.toggleIdea(id, idea.id);
              }}
              onEdit={() => {
                setEditingId(idea.id);
              }}
              onChange={(changes) => {
                actions.updateIdea(id, idea.id, changes);
              }}
              onAddLink={() => {
                setDetails({ ideaId: idea.id, focus: 'link' });
              }}
              onDelete={() => {
                onDeleteIdea(idea);
              }}
              onCopy={() => {
                onCopyIdea(idea);
              }}
            />,
        )}
      </div>

      {details !== null && detailsIdea !== undefined && (
        <IdeaDetailsDialog
          recipientId={id}
          idea={detailsIdea}
          focus={details.focus}
          onClose={() => {
            setDetails(null);
          }}
        />
      )}

      {isAdding ?
        <IdeaForm
          members={members}
          onSave={(draft) => {
            actions.addIdea(id, draft);
            setIsAdding(false);
          }}
          onCancel={() => {
            setIsAdding(false);
          }}
        />
      : <button
          type="button"
          data-testid="idea-add"
          className={styles.addIdeaBtn}
          onClick={() => {
            setIsAdding(true);
          }}
        >
          {t('card.addOption')}
        </button>
      }
    </article>
  );
};

export type RecipientCardProps = Props;
export default RecipientCard;
