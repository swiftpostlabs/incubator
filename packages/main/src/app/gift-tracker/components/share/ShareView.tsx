'use client';

import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import {
  CATEGORIES,
  decodeSharedCard,
  fromSharedCard,
  getCost,
  mergeSharedCard,
  readShareBase,
  saveShareBase,
  sharedCardId,
  sumCost,
} from '../../features/gifts';
import type { SharedCard } from '../../features/gifts';
import type { MergeAnswers, MergeConflict } from '@/features/google-drive-sync';
import { useGiftTracker } from '../../GiftTrackerContext';
import { routes } from '../../routes';
import ConflictDialog from '../ConflictDialog';
import { formatMoney } from '../formatMoney';
import Labels from '../Labels';

/**
 * A card someone shared in a link, read from the address's `#` part, which
 * never reaches the site. It can be added to this browser's tracker, or, for a
 * card already here, merged into it.
 */
const ShareView: React.FC = () => {
  const t = useTranslations('giftTracker');
  const router = useRouter();
  const {
    data,
    stored,
    replaceStored,
    actions,
    runUndoable,
    notify,
    setSelectedYear,
  } = useGiftTracker();
  // undefined while reading, null when the address holds no card.
  const [shared, setShared] = useState<SharedCard | null | undefined>();
  const [conflicts, setConflicts] = useState<MergeConflict[] | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void decodeSharedCard(window.location.hash).then((card) => {
      if (isCurrent) {
        setShared(card);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  if (shared === undefined) {
    return <Text sx={{ py: 3 }}>{t('share.reading')}</Text>;
  }
  if (shared === null) {
    return (
      <Text sx={{ py: 3 }} data-testid="share-invalid">
        {t('share.invalid')}
      </Text>
    );
  }

  const { card } = fromSharedCard(data, shared);
  const isHere = data.recipients.some(({ id }) => id === sharedCardId(shared));

  const openCard = () => {
    setSelectedYear(card.year);
    router.push(`${routes.dashboard}?year=${card.year}`);
  };

  const add = () => {
    actions.addSharedCard(shared);
    saveShareBase(shared);
    notify(t('share.added', { name: card.name }));
    openCard();
  };

  const update = (answers?: MergeAnswers) => {
    const result = mergeSharedCard({
      stored,
      shared,
      base: readShareBase(sharedCardId(shared)),
      answers,
    });
    if (result.kind === 'conflict') {
      setConflicts(result.conflicts);
      return;
    }
    setConflicts(null);
    saveShareBase(shared);
    if (JSON.stringify(result.data) === JSON.stringify(stored)) {
      notify(t('share.unchanged'));
    } else {
      runUndoable(t('share.updated', { name: card.name }), () => {
        replaceStored(result.data);
      });
    }
    openCard();
  };

  return (
    <Stack spacing={2} sx={{ py: 2 }} data-testid="share-view">
      <Box>
        <Text variant="overline" sx={{ color: 'text.secondary' }}>
          {t('share.pageTitle')}
        </Text>
        <Text
          component="h2"
          variant="h5"
          sx={{ m: 0 }}
          data-testid="share-name"
        >
          {t('share.heading', { name: card.name, year: card.year })}
        </Text>
        <Text variant="body2" sx={{ color: 'text.secondary' }}>
          {shared.x === 1 ? t('share.personalIn') : t('share.personalOut')}
        </Text>
      </Box>
      {card.ideas.length === 0 ?
        <Text sx={{ color: 'text.secondary' }}>{t('share.empty')}</Text>
      : <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
          {card.ideas.map((idea) => {
            const chosen = idea.variants.find(
              ({ id }) => id === idea.chosenVariant,
            );
            return (
              <Box
                component="li"
                key={idea.id}
                data-testid="share-option"
                data-name={idea.title}
                sx={{
                  listStyle: 'none',
                  bgcolor: 'background.paper',
                  borderRadius: '12px',
                  px: 2,
                  py: 1.5,
                  display: 'grid',
                  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                  gap: 1,
                  alignItems: 'start',
                }}
              >
                <Box
                  component="span"
                  role="img"
                  aria-label={t(`categories.${idea.category}`)}
                >
                  {CATEGORIES[idea.category].icon}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Text
                    component="h3"
                    sx={{ m: 0, fontWeight: 600, overflowWrap: 'anywhere' }}
                  >
                    {idea.title}
                    {idea.selected && (
                      <CheckRoundedIcon
                        fontSize="inherit"
                        aria-label={t('share.ticked')}
                        data-testid="share-ticked"
                        sx={{
                          ml: 0.5,
                          verticalAlign: 'middle',
                          color: 'success.light',
                        }}
                      />
                    )}
                  </Text>
                  {chosen && (
                    <Text variant="body2" sx={{ color: 'text.secondary' }}>
                      {chosen.title}
                    </Text>
                  )}
                  <Labels labels={idea.labels} />
                </Box>
                <Text variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                  {idea.price > 0 ? formatMoney(getCost(idea)) : ''}
                </Text>
              </Box>
            );
          })}
        </Stack>
      }
      {card.ideas.some(({ selected }) => selected) && (
        <Text variant="body2" data-testid="share-total">
          {t('share.total', {
            amount: formatMoney(
              sumCost(card.ideas.filter(({ selected }) => selected)),
            ),
          })}
        </Text>
      )}
      {isHere ?
        <Stack spacing={1}>
          <Text variant="body2" sx={{ color: 'text.secondary' }}>
            {t('share.haveIt')}
          </Text>
          <Button
            variant="contained"
            onClick={() => {
              update();
            }}
            data-testid="share-update"
            sx={{ alignSelf: 'flex-start' }}
          >
            {t('share.update')}
          </Button>
        </Stack>
      : <Stack spacing={1}>
          <Text variant="body2" sx={{ color: 'text.secondary' }}>
            {t('share.addHint')}
          </Text>
          <Button
            variant="contained"
            onClick={add}
            data-testid="share-add"
            sx={{ alignSelf: 'flex-start' }}
          >
            {t('share.add')}
          </Button>
        </Stack>
      }
      {conflicts && (
        <ConflictDialog
          conflicts={conflicts}
          remoteNames={{
            keep: t('share.keepLink'),
            all: t('share.allLink'),
            intro: t('share.conflictIntro', { count: conflicts.length }),
          }}
          onClose={() => {
            setConflicts(null);
          }}
          onResolve={(answers) => {
            update(answers);
          }}
        />
      )}
    </Stack>
  );
};

export default ShareView;
