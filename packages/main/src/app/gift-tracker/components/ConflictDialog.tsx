import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import type {
  MergeAnswers,
  MergeConflict,
  SyncSide,
} from '@/features/google-drive-sync';
import { getBoughtIdeas, sumCost } from '../features/gifts';
import type { Idea, ReceivedGift, Recipient } from '../features/gifts';
import styles from '../GiftTracker.module.css';
import { formatDay } from './formatDay';
import { formatMoney } from './formatMoney';
import Modal from './Modal';

interface Props {
  conflicts: MergeConflict[];
  onResolve: (answers: MergeAnswers) => void;
  onClose: () => void;
}

const fieldKeys = [
  'title',
  'name',
  'members',
  'price',
  'qty',
  'url',
  'label',
  'notes',
  'chosenVariant',
  'appreciation',
  'likelihood',
  'category',
  'selected',
  'boughtDate',
  'deliveryDate',
  'assignees',
  'isArchived',
  'targetBudget',
  'date',
  'receivers',
  'givers',
] as const;

type FieldKey =
  | (typeof fieldKeys)[number]
  | 'entry'
  | 'budget'
  | 'cards'
  | 'other';

const getField = ({
  path,
  entries,
  local,
  remote,
}: MergeConflict): FieldKey => {
  if (path[0] === 'budgetOffsets') {
    return 'budget';
  }
  if (path[0] === 'regrouped') {
    return 'cards';
  }
  if (entries.length > 0 && (local === undefined || remote === undefined)) {
    return 'entry';
  }
  return fieldKeys.find((key) => key === path.at(-1)) ?? 'other';
};

/** One choice per thing that two devices changed differently. */
const ConflictDialog: React.FC<Props> = ({ conflicts, onResolve, onClose }) => {
  const t = useTranslations('giftTracker');
  const id = useId();
  const [answers, setAnswers] = useState<MergeAnswers>({});

  const sides: { side: SyncSide; label: string; all: string }[] = [
    {
      side: 'local',
      label: t('drive.keepLocal'),
      all: t('drive.merge.allLocal'),
    },
    {
      side: 'remote',
      label: t('drive.keepRemote'),
      all: t('drive.merge.allRemote'),
    },
  ];
  // The list may have changed since: only answers to these count.
  const chosen = Object.fromEntries(
    conflicts
      .filter(({ key }) => key in answers)
      .map(({ key }) => [key, answers[key]]),
  );

  const getTitle = ({
    path,
    entries,
    local,
    remote,
  }: MergeConflict): string => {
    if (path[0] === 'regrouped') {
      const cards = [local, remote].flat() as Recipient[];
      const people = new Set(cards.flatMap(({ members }) => members));
      return t('drive.merge.card', {
        name: [...people].join(', '),
        year: String(cards[0].year),
      });
    }
    if (path[0] === 'budgetOffsets') {
      return t('drive.merge.yearBudget', { year: path[1] });
    }
    const names = entries.map(({ name, title, year, label, url }) =>
      typeof name === 'string' ?
        t('drive.merge.card', { name, year: String(year) })
      : typeof title === 'string' ? title
        // A link: its name, or else its address.
      : String(label || url),
    );
    if (names.length > 0) {
      return names.join(' › ');
    }
    return path[0] === 'household' ?
        t('drive.merge.people')
      : t('drive.merge.other');
  };

  const formatValue = (
    field: FieldKey,
    value: unknown,
    entries: Record<string, unknown>[],
  ): string => {
    if (value === undefined) {
      return t('drive.merge.remove');
    }
    switch (field) {
      case 'chosenVariant': {
        // The variants of both sides are on the idea named in the title.
        const ideas = entries.filter((entry): entry is Idea =>
          Array.isArray(entry.variants),
        );
        const variant = ideas
          .flatMap(({ variants }) => variants)
          .find(({ id }) => id === value);
        return value === '' ?
            t('details.unchosen')
          : (variant?.title ?? t('drive.merge.other'));
      }
      case 'entry':
        return t('drive.merge.keep');
      case 'price':
        return formatMoney(value as number);
      // A year budget is kept as a change to the cards' estimate.
      case 'budget': {
        const amount = value as number;
        return `${amount < 0 ? '−' : '+'}${formatMoney(Math.abs(amount))}`;
      }
      case 'targetBudget':
        return value === 0 ?
            t('drive.merge.noLimit')
          : formatMoney(value as number);
      case 'appreciation':
      case 'likelihood':
        return value === 0 ?
            t('notAvailable')
          : `${String(value as number)}/10`;
      case 'category':
        return t(`categories.${value as Idea['category']}`);
      case 'isArchived':
        return t(value ? 'drive.merge.done' : 'drive.merge.notDone');
      case 'selected': {
        const { selected, rejectionReason } = value as Idea;
        const pick = t(
          selected ? 'drive.merge.selected' : 'drive.merge.notSelected',
        );
        return rejectionReason === '' ? pick : (
            `${pick}, ${t(`reasons.${rejectionReason}`)}`
          );
      }
      case 'date': {
        const { date, year } = value as ReceivedGift;
        return date === '' ? String(year) : formatDay(date, true);
      }
      case 'boughtDate':
      case 'deliveryDate':
        return value === '' ?
            t('drive.merge.empty')
          : formatDay(value as string, true);
      case 'assignees':
        return value === null || (value as string[]).length === 0 ?
            t('idea.forEveryone')
          : (value as string[]).join(', ');
      case 'cards':
        return (value as Recipient[])
          .map((card) =>
            t('drive.merge.cardSummary', {
              name: card.name,
              count: card.ideas.length,
              amount: formatMoney(sumCost(getBoughtIdeas(card))),
            }),
          )
          .join('\n');
      case 'other':
        return Array.isArray(value) ?
            t('drive.merge.entries', { count: value.length })
          : JSON.stringify(value);
      default:
        return (
          value === '' ? t('drive.merge.empty')
          : Array.isArray(value) ? value.join(', ')
          : String(value as string | number)
        );
    }
  };

  return (
    <Modal
      title={t('drive.merge.title')}
      description={t('drive.merge.intro', { count: conflicts.length })}
      onClose={onClose}
      actions={
        <>
          <button type="button" className={styles.secondary} onClick={onClose}>
            {t('drive.merge.later')}
          </button>
          <button
            type="button"
            data-testid="conflict-apply"
            disabled={Object.keys(chosen).length < conflicts.length}
            onClick={() => {
              onResolve(chosen);
            }}
          >
            {t('drive.merge.apply')}
          </button>
        </>
      }
    >
      {conflicts.length > 1 && (
        <div className={styles.conflictSides}>
          {sides.map(({ side, all }) => (
            <button
              key={side}
              type="button"
              className={styles.secondary}
              data-testid={`conflict-all-${side}`}
              onClick={() => {
                setAnswers(
                  Object.fromEntries(conflicts.map(({ key }) => [key, side])),
                );
              }}
            >
              {all}
            </button>
          ))}
        </div>
      )}
      <div className={styles.conflictList}>
        {conflicts.map((conflict, index) => {
          const { key } = conflict;
          const field = getField(conflict);
          return (
            <fieldset
              key={key}
              className={styles.conflict}
              data-testid="conflict"
              data-name={field}
            >
              <legend>
                {getTitle(conflict)}
                <span className={styles.fieldLabel}>
                  {t(`drive.merge.fields.${field}`)}
                </span>
              </legend>
              <div className={styles.conflictSides}>
                {sides.map(({ side, label }) => (
                  <label
                    key={side}
                    className={`${styles.conflictSide} ${
                      chosen[key] === side ? styles.active : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name={`${id}-${index}`}
                      data-testid={`conflict-${side}`}
                      checked={chosen[key] === side}
                      onChange={() => {
                        setAnswers((current) => ({ ...current, [key]: side }));
                      }}
                    />
                    <span>
                      <small>{label}</small>
                      {formatValue(field, conflict[side], conflict.entries)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
    </Modal>
  );
};

export type ConflictDialogProps = Props;
export default ConflictDialog;
