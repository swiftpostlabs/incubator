'use client';

import PersonAddAltRoundedIcon from '@mui/icons-material/PersonAddAltRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { useEffect, useState } from 'react';
import Button from '@swiftpost/elysium/ui/base/Button';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import InputAdornment from '@swiftpost/elysium/ui/base/InputAdornment';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import { useTranslations } from 'next-intl';
import { hasRecipient, isSameName, matchesSearch } from '../../features/gifts';
import type { Idea, Recipient } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import AddButton from '../AddButton';
import PeopleDialog from '../PeopleDialog';
import YearNavigation from '../YearNavigation';
import NewPersonCard from './NewPersonCard';
import RecipientCard from './RecipientCard';

const DashboardView: React.FC = () => {
  const t = useTranslations('giftTracker');
  const {
    data,
    selectedYear: year,
    showArchived,
    setShowArchived,
    setSelectedYear,
    actions,
    runUndoable,
    notify,
    ask,
    confirm,
  } = useGiftTracker();
  const [details, setDetails] = useState<{
    recipientId: string;
    ideaId: string;
  } | null>(null);
  // A link may name a gift (?gift=…) that this device does not have yet,
  // such as before Drive brings another device's changes.
  // Undefined until the address is read: after the first render, not during
  // it, because arriving by a link inside the app, the address changes only
  // once the page has rendered.
  const [pendingGift, setPendingGift] = useState<string | null | undefined>(
    undefined,
  );

  useEffect(() => {
    setPendingGift(new URLSearchParams(window.location.search).get('gift'));
  }, []);

  useEffect(() => {
    if (pendingGift === null || pendingGift === undefined) {
      return;
    }
    const owner = data.recipients.find(({ ideas }) =>
      ideas.some((idea) => idea.id === pendingGift),
    );
    if (owner === undefined) {
      return;
    }
    setSelectedYear(owner.year);
    // Its card must be on screen, as the details open from it.
    setSearch('');
    if (owner.isArchived) {
      setShowArchived(true);
    }
    setDetails({ recipientId: owner.id, ideaId: pendingGift });
    setPendingGift(null);
  }, [data, pendingGift, setSelectedYear, setShowArchived]);

  // The address names the open gift, so it can be bookmarked or shared.
  useEffect(() => {
    if (pendingGift !== null) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const gift = details?.ideaId ?? null;
    if (params.get('gift') === gift) {
      return;
    }
    if (gift === null) {
      params.delete('gift');
    } else {
      params.set('gift', gift);
    }
    window.history.replaceState(null, '', `?${params.toString()}`);
  }, [details, pendingGift]);

  const shareIdea = (idea: Idea, recipientYear: number) => {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({
      year: String(recipientYear),
      gift: idea.id,
    }).toString();
    navigator.clipboard.writeText(url.toString()).then(
      () => {
        notify(t('idea.linkCopied'));
      },
      () => {
        // Copying was refused: the link is shown, selected, to copy by hand.
        void ask({
          message: t('idea.copyLinkManually'),
          input: { label: t('idea.link'), defaultValue: url.toString() },
          isNotice: true,
          confirmLabel: t('close'),
        });
      },
    );
  };
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  // The card whose ⋮ asked to group it with others.
  const [grouping, setGrouping] = useState<Recipient | null>(null);
  const [copying, setCopying] = useState<{
    from: Recipient;
    idea: Idea;
  } | null>(null);

  const inYear = data.recipients.filter((r) => r.year === year);
  const visible = inYear.filter((r) => showArchived || !r.isArchived);
  // Dialogs still offer everyone: the search only narrows what is shown.
  const shown = visible.filter((r) => matchesSearch(r, search));

  const getEmptyMessage = () => {
    if (visible.length > 0) {
      return t('people.noMatch', { query: search.trim() });
    }
    return inYear.length > 0 ?
        t('people.allArchived')
      : t('people.empty', { year: String(year) });
  };

  // People are added now and then, so the button is a quiet full-width row
  // before the first card and after the last, not a floating one.
  const renderAdd = (testId: string) => (
    <AddButton
      testId={testId}
      label={t('people.addOpen')}
      icon={<PersonAddAltRoundedIcon />}
      onClick={() => {
        setIsAdding(true);
      }}
      sx={{ gridColumn: '1 / -1' }}
    />
  );

  return (
    <>
      <YearNavigation />
      {/* The search takes the width; Show done is a quiet option under it. */}
      <Stack
        component="section"
        gap={0.5}
        sx={{
          p: 1.5,
          pb: 0.5,
          borderRadius: '12px',
          bgcolor: 'background.paper',
        }}
      >
        <TextField
          type="search"
          size="small"
          hiddenLabel
          placeholder={t('people.search')}
          value={search}
          autoComplete="off"
          onChange={(event) => {
            setSearch(event.target.value);
          }}
          slotProps={{
            htmlInput: {
              'aria-label': t('people.search'),
              'data-testid': 'person-search',
            },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        <FormControlLabel
          title={t('nav.showDoneHint')}
          slotProps={{
            typography: { variant: 'body2', color: 'text.secondary' },
          }}
          sx={{ mr: 0, alignSelf: 'flex-start', whiteSpace: 'nowrap' }}
          control={
            <Checkbox
              size="small"
              checked={showArchived}
              slotProps={{
                input: {
                  'data-testid': 'show-done',
                } as React.InputHTMLAttributes<HTMLInputElement>,
              }}
              onChange={(event) => {
                setShowArchived(event.target.checked);
              }}
            />
          }
          label={t('nav.showDone')}
        />
      </Stack>

      {typeof pendingGift === 'string' && (
        <Stack
          data-testid="gift-pending"
          role="status"
          direction="row"
          alignItems="center"
          gap={1}
          sx={{
            p: 1.5,
            mt: 2,
            borderRadius: '8px',
            bgcolor: 'background.paper',
          }}
        >
          <Text sx={{ flex: 1, fontSize: '0.9rem' }}>
            {t('idea.linkPending')}
          </Text>
          <Button
            size="small"
            onClick={() => {
              setPendingGift(null);
            }}
          >
            {t('cancel')}
          </Button>
        </Stack>
      )}

      <div className={styles.gridLayout}>
        {!isAdding && renderAdd('add-open')}
        {shown.length === 0 && (
          <div className={styles.emptyState}>{getEmptyMessage()}</div>
        )}
        {shown.map((recipient) => {
          const { id, name, isArchived } = recipient;
          return (
            <RecipientCard
              key={id}
              recipient={recipient}
              actions={actions}
              onCopyIdea={(idea) => {
                setCopying({ from: recipient, idea });
              }}
              onDeleteIdea={(idea) => {
                void (async () => {
                  const { title } = idea;
                  const message = t('idea.confirmDelete', { title });
                  const yes = await confirm(message, {
                    confirmLabel: t('idea.delete'),
                    isDanger: true,
                  });
                  if (yes) {
                    runUndoable(t('idea.deleted'), () => {
                      actions.removeIdea(id, idea.id);
                    });
                  }
                })();
              }}
              onGroup={() => {
                setGrouping(recipient);
              }}
              onRename={(newName) => {
                if (
                  !isSameName(newName, name) &&
                  hasRecipient(data, newName, year)
                ) {
                  notify(t('people.duplicate'));
                  return false;
                }
                actions.renameRecipient(id, newName);
                return true;
              }}
              onDismissGroup={() => {
                void (async () => {
                  const message = t('card.confirmDismiss', { name });
                  const yes = await confirm(message, {
                    confirmLabel: t('card.dismissGroup'),
                  });
                  if (yes) {
                    runUndoable(t('card.dismissed'), () => {
                      actions.dismissGroup(id);
                    });
                  }
                })();
              }}
              detailsId={details?.recipientId === id ? details.ideaId : null}
              onDetailsIdChange={(ideaId) => {
                setDetails(
                  ideaId === null ? null : { recipientId: id, ideaId },
                );
              }}
              onShareIdea={(idea) => {
                shareIdea(idea, recipient.year);
              }}
              onDuplicate={() => {
                void (async () => {
                  const copyName = await ask({
                    message: t('card.duplicatePrompt', { name }),
                    confirmLabel: t('card.duplicate'),
                    input: {
                      label: t('people.addLabel'),
                      validate: (text) => {
                        if (text === '') {
                          return t('people.nameNeeded');
                        }
                        return hasRecipient(data, text, year) ?
                            t('people.duplicate')
                          : null;
                      },
                    },
                  });
                  if (copyName !== null) {
                    runUndoable(
                      t('card.duplicated', { name: copyName }),
                      () => {
                        actions.duplicateRecipient(id, copyName);
                      },
                    );
                  }
                })();
              }}
              onRemove={() => {
                void (async () => {
                  const yes = await confirm(t('card.confirmDelete', { name }), {
                    confirmLabel: t('card.delete'),
                    isDanger: true,
                  });
                  if (yes) {
                    runUndoable(t('card.deleted', { name }), () => {
                      actions.removeRecipient(id);
                    });
                  }
                })();
              }}
              onToggleArchived={() => {
                runUndoable(
                  t(isArchived ? 'card.restored' : 'card.archived', { name }),
                  () => {
                    actions.setArchived(id, !isArchived);
                  },
                );
              }}
            />
          );
        })}
        {isAdding ?
          <NewPersonCard
            onName={(name) => {
              if (hasRecipient(data, name, year)) {
                return t('people.duplicate');
              }
              actions.addRecipient(name, year);
              // The new card must not be hidden by the search.
              setSearch('');
              setIsAdding(false);
              return null;
            }}
            onCancel={() => {
              setIsAdding(false);
            }}
          />
        : shown.length > 0 && renderAdd('add-open-end')}
      </div>

      {grouping && (
        <PeopleDialog
          title={t('card.groupTitle', { name: grouping.name })}
          people={visible.filter(({ id }) => id !== grouping.id)}
          emptyMessage={t('dialog.noCandidates')}
          confirmLabel={t('dialog.merge')}
          onConfirm={(recipientIds) => {
            runUndoable(
              t('dialog.merged', { count: recipientIds.length + 1 }),
              () => {
                actions.createGroup([grouping.id, ...recipientIds], '');
              },
            );
            setGrouping(null);
          }}
          onClose={() => {
            setGrouping(null);
          }}
        />
      )}
      {copying && (
        <PeopleDialog
          title={t('dialog.copyTitle', { title: copying.idea.title })}
          people={visible.filter(({ id }) => id !== copying.from.id)}
          emptyMessage={t('dialog.noTargets')}
          confirmLabel={t('copy')}
          onConfirm={(recipientIds) => {
            runUndoable(
              t('dialog.copied', { count: recipientIds.length }),
              () => {
                actions.copyIdea(copying.idea, recipientIds);
              },
            );
            setCopying(null);
          }}
          onClose={() => {
            setCopying(null);
          }}
        />
      )}
    </>
  );
};

export default DashboardView;
