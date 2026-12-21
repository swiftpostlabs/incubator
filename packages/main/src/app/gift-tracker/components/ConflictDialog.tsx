import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Radio from '@swiftpost/elysium/ui/base/Radio';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import type {
  MergeAnswers,
  MergeConflict,
  SyncSide,
} from '@/features/google-drive-sync';
import { getBoughtIdeas, sumCost } from '../features/gifts';
import type {
  Idea,
  LabelKey,
  ReceivedGift,
  Recipient,
} from '../features/gifts';
import { formatDay } from './formatDay';
import { formatMoney } from './formatMoney';
import Modal from './Modal';

/** How the dialog names the other copy, when it is not Google Drive. */
export interface RemoteNames {
  keep: string;
  all: string;
  intro: string;
}

interface Props {
  conflicts: MergeConflict[];
  onResolve: (answers: MergeAnswers) => void;
  onClose: () => void;
  remoteNames?: RemoteNames;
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
  'personNotes',
  'itemId',
  'labels',
  'deliveryId',
  'deliveryCost',
  'chosenVariant',
  'appreciation',
  'likelihood',
  'category',
  'selected',
  'rejectionReason',
  'boughtDate',
  'deliveryDate',
  'assignees',
  'isArchived',
  'isResearched',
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
const ConflictDialog: React.FC<Props> = ({
  conflicts,
  onResolve,
  onClose,
  remoteNames,
}) => {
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
      label: remoteNames?.keep ?? t('drive.keepRemote'),
      all: remoteNames?.all ?? t('drive.merge.allRemote'),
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
      case 'isResearched':
        return t(value ? 'drive.merge.researched' : 'drive.merge.draft');
      case 'selected': {
        const { selected, rejectionReason } = value as Idea;
        const pick = t(
          selected ? 'drive.merge.selected' : 'drive.merge.notSelected',
        );
        return rejectionReason === '' ? pick : (
            `${pick}, ${t(`reasons.${rejectionReason}`)}`
          );
      }
      // A variant's own; an option's comes with `selected`.
      case 'rejectionReason':
        return t(`reasons.${(value as Idea['rejectionReason']) || 'active'}`);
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
      case 'deliveryCost':
        return formatMoney(value as number);
      case 'deliveryId': {
        const delivery = entries
          .filter((entry): entry is Idea => Array.isArray(entry.deliveries))
          .flatMap(({ deliveries, variants }) => [
            ...deliveries,
            ...variants.flatMap((variant) => variant.deliveries),
          ])
          .find(({ id }) => id === value);
        return value === '' ?
            t('drive.merge.empty')
          : (delivery?.label ?? t('drive.merge.other'));
      }
      case 'labels':
        return (value as LabelKey[]).length === 0 ?
            t('drive.merge.empty')
          : (value as LabelKey[]).map((key) => t(`labels.${key}`)).join(', ');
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
      description={
        remoteNames?.intro ??
        t('drive.merge.intro', { count: conflicts.length })
      }
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('drive.merge.later')}</Button>
          <Button
            variant="contained"
            data-testid="conflict-apply"
            disabled={Object.keys(chosen).length < conflicts.length}
            onClick={() => {
              onResolve(chosen);
            }}
          >
            {t('drive.merge.apply')}
          </Button>
        </>
      }
    >
      {conflicts.length > 1 && (
        <Stack direction="row" gap={1} sx={{ mb: 2, flexWrap: 'wrap' }}>
          {sides.map(({ side, all }) => (
            <Button
              key={side}
              variant="outlined"
              size="small"
              data-testid={`conflict-all-${side}`}
              onClick={() => {
                setAnswers(
                  Object.fromEntries(conflicts.map(({ key }) => [key, side])),
                );
              }}
            >
              {all}
            </Button>
          ))}
        </Stack>
      )}
      <Stack gap={2}>
        {conflicts.map((conflict, index) => {
          const { key } = conflict;
          const field = getField(conflict);
          return (
            <Box
              key={key}
              component="fieldset"
              data-testid="conflict"
              data-name={field}
              sx={{ m: 0, p: 0, border: 0, minWidth: 0 }}
            >
              <Box
                component="legend"
                sx={{ p: 0, mb: 1, fontWeight: 600, overflowWrap: 'anywhere' }}
              >
                {getTitle(conflict)}
                <Box
                  component="span"
                  sx={{
                    ml: 1,
                    fontWeight: 400,
                    fontSize: '0.85rem',
                    color: 'text.secondary',
                  }}
                >
                  {t(`drive.merge.fields.${field}`)}
                </Box>
              </Box>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 1,
                }}
              >
                {sides.map(({ side, label }) => {
                  const isChosen = chosen[key] === side;
                  return (
                    <Box
                      key={side}
                      component="label"
                      sx={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 0.5,
                        p: 1,
                        pl: 0.5,
                        borderRadius: '8px',
                        border: '1px solid',
                        borderColor: isChosen ? 'primary.light' : 'divider',
                        bgcolor: isChosen ? 'action.selected' : 'transparent',
                        cursor: 'pointer',
                        minWidth: 0,
                      }}
                    >
                      <Radio
                        size="small"
                        name={`${id}-${index}`}
                        checked={isChosen}
                        onChange={() => {
                          setAnswers((current) => ({
                            ...current,
                            [key]: side,
                          }));
                        }}
                        slotProps={{
                          input: {
                            'data-testid': `conflict-${side}`,
                          } as React.InputHTMLAttributes<HTMLInputElement>,
                        }}
                        sx={{ p: 0.5 }}
                      />
                      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                        <Box
                          component="small"
                          sx={{ display: 'block', color: 'text.secondary' }}
                        >
                          {label}
                        </Box>
                        {formatValue(field, conflict[side], conflict.entries)}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          );
        })}
      </Stack>
    </Modal>
  );
};

export type ConflictDialogProps = Props;
export default ConflictDialog;
