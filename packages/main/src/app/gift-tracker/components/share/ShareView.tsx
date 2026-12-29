'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import type { MergeAnswers, MergeConflict } from '@/features/google-drive-sync';
import {
  decodeSharedCards,
  emptyStoredData,
  findTwin,
  fromSharedCards,
  mergeSharedCards,
  readShareVersions,
  resolveGiftData,
  saveShareVersions,
  sharedCardId,
  sumCost,
} from '../../features/gifts';
import type { SharedCard } from '../../features/gifts';
import { useGiftTracker } from '../../GiftTrackerContext';
import { routes } from '../../routes';
import ConflictDialog from '../ConflictDialog';
import { formatMoney } from '../formatMoney';
import Markdown from '../Markdown';
import SharedFileInput from './SharedFileInput';
import SharedOptionRow from './SharedOptionRow';

/**
 * Cards someone shared: in a link, read from the address's `#` part, which
 * never reaches the site, or in a file opened here. They can be added to this browser's tracker; the
 * ones already here are merged with it.
 */
const ShareView: React.FC = () => {
  const t = useTranslations('giftTracker');
  const router = useRouter();
  const { data, stored, replaceStored, runUndoable, notify, setSelectedYear } =
    useGiftTracker();
  // undefined while reading, null when the address holds no card.
  const [shared, setShared] = useState<SharedCard[] | null | undefined>();
  const [conflicts, setConflicts] = useState<MergeConflict[] | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const read = () => {
      void decodeSharedCards(window.location.hash).then((cards) => {
        if (isCurrent) {
          setConflicts(null);
          setShared(cards);
        }
      });
    };
    read();
    // Another link opened over this one changes only the `#` part.
    window.addEventListener('hashchange', read);
    return () => {
      isCurrent = false;
      window.removeEventListener('hashchange', read);
    };
  }, []);

  if (shared === undefined) {
    return <Text sx={{ py: 3 }}>{t('share.reading')}</Text>;
  }
  if (shared === null) {
    return (
      <Stack spacing={2} sx={{ py: 3, alignItems: 'flex-start' }}>
        <Text component="h2" variant="h5" sx={{ m: 0 }}>
          {t('share.pageTitle')}
        </Text>
        {window.location.hash === '' ?
          <Text sx={{ color: 'text.secondary' }}>{t('share.openHelp')}</Text>
        : <Text data-testid="share-invalid">{t('share.invalid')}</Text>}
        <SharedFileInput onOpen={setShared} />
      </Stack>
    );
  }

  // As the link says it, without anything this browser knows about them.
  const cards = fromSharedCards(
    resolveGiftData(emptyStoredData()),
    shared,
  ).cards.sort((a, b) => b.year - a.year);
  const isHere = (card: SharedCard) =>
    data.recipients.some(({ id }) => id === sharedCardId(card)) ||
    findTwin(data, card) !== undefined;
  const hereCount = shared.filter(isHere).length;
  const [newest] = cards;
  const names = [...new Set(cards.map(({ name }) => name))].join(', ');

  const openCards = () => {
    setSelectedYear(newest.year);
    const params = new URLSearchParams({ year: String(newest.year) });
    // A link to one gift ends on that gift.
    if (cards.length === 1 && newest.ideas.length === 1) {
      params.set('gift', newest.ideas[0].id);
    }
    router.push(`${routes.dashboard}?${params.toString()}`);
  };

  const save = (answers?: MergeAnswers) => {
    const result = mergeSharedCards({
      stored,
      cards: shared,
      versions: readShareVersions(),
      answers,
    });
    if (result.kind === 'conflict') {
      setConflicts(result.conflicts);
      return;
    }
    setConflicts(null);
    const forget = saveShareVersions(shared);
    if (JSON.stringify(result.data) === JSON.stringify(stored)) {
      notify(t('share.unchanged'));
    } else {
      runUndoable(
        t(hereCount > 0 ? 'share.updated' : 'share.added', { name: names }),
        () => {
          replaceStored(result.data);
        },
        forget,
      );
    }
    openCards();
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
          {names}
        </Text>
        <Text variant="body2" sx={{ color: 'text.secondary' }}>
          {shared.some(({ x }) => x === 1) ?
            t('share.personalIn')
          : t('share.personalOut')}
        </Text>
      </Box>
      {cards.map((card) => {
        const ticked = card.ideas.filter(({ selected }) => selected);
        return (
          <Stack
            key={card.id}
            component="section"
            spacing={1}
            data-testid="share-card"
            data-name={String(card.year)}
          >
            <Text component="h3" variant="h6" sx={{ m: 0 }}>
              {t('share.heading', { name: card.name, year: String(card.year) })}
            </Text>
            {card.notes !== '' && <Markdown text={card.notes} />}
            {card.ideas.length === 0 ?
              <Text sx={{ color: 'text.secondary' }}>{t('share.empty')}</Text>
            : <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
                {card.ideas.map((idea) => (
                  <SharedOptionRow key={idea.id} idea={idea} />
                ))}
              </Stack>
            }
            {ticked.length > 0 && (
              <Text variant="body2" data-testid="share-total">
                {t('share.total', { amount: formatMoney(sumCost(ticked)) })}
              </Text>
            )}
          </Stack>
        );
      })}
      <Stack spacing={1}>
        <Text variant="body2" sx={{ color: 'text.secondary' }}>
          {hereCount > 0 ? t('share.haveIt') : t('share.addHint')}
        </Text>
        <Button
          variant="contained"
          onClick={() => {
            save();
          }}
          data-testid={hereCount > 0 ? 'share-update' : 'share-add'}
          sx={{ alignSelf: 'flex-start' }}
        >
          {hereCount > 0 ? t('share.update') : t('share.add')}
        </Button>
      </Stack>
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
          onResolve={save}
        />
      )}
    </Stack>
  );
};

export default ShareView;
