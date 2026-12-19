'use client';

import PersonAddAltRoundedIcon from '@mui/icons-material/PersonAddAltRounded';
import { useState } from 'react';
import Button from '@swiftpost/elysium/ui/base/Button';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import { useTranslations } from 'next-intl';
import { isGroup, matchesSearch } from '../../features/gifts';
import type { Idea, Recipient } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import PeopleDialog from '../PeopleDialog';
import YearNavigation from '../YearNavigation';
import AddDialog from './AddDialog';
import RecipientCard from './RecipientCard';

const DashboardView: React.FC = () => {
  const t = useTranslations('giftTracker');
  const {
    data,
    selectedYear: year,
    showArchived,
    setShowArchived,
    actions,
    runUndoable,
  } = useGiftTracker();
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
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
    <Button
      data-testid={testId}
      variant="outlined"
      color="inherit"
      startIcon={<PersonAddAltRoundedIcon />}
      onClick={() => {
        setIsAdding(true);
      }}
      sx={{
        gridColumn: '1 / -1',
        py: 1.25,
        borderStyle: 'dashed',
        borderColor: 'divider',
        color: 'text.secondary',
        '&:hover': { borderStyle: 'dashed', color: 'text.primary' },
      }}
    >
      {t('people.addOpen')}
    </Button>
  );

  return (
    <>
      <YearNavigation />
      <section className={styles.peopleToolbar}>
        <input
          type="search"
          data-testid="person-search"
          className={styles.peopleSearch}
          aria-label={t('people.search')}
          placeholder={t('people.search')}
          value={search}
          autoComplete="off"
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
        <FormControlLabel
          title={t('nav.showDoneHint')}
          sx={{ mr: 0, whiteSpace: 'nowrap' }}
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
      </section>

      <div className={styles.gridLayout}>
        {renderAdd('add-open')}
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
                const { title } = idea;
                if (window.confirm(t('idea.confirmDelete', { title }))) {
                  runUndoable(t('idea.deleted'), () => {
                    actions.removeIdea(id, idea.id);
                  });
                }
              }}
              onDismissGroup={() => {
                if (window.confirm(t('card.confirmDismiss', { name }))) {
                  runUndoable(t('card.dismissed'), () => {
                    actions.dismissGroup(id);
                  });
                }
              }}
              onDuplicate={() => {
                const copyName = window
                  .prompt(t('card.duplicatePrompt', { name }))
                  ?.trim();
                if (copyName) {
                  runUndoable(t('card.duplicated', { name: copyName }), () => {
                    actions.duplicateRecipient(id, copyName);
                  });
                }
              }}
              onRemove={() => {
                if (window.confirm(t('card.confirmDelete', { name }))) {
                  runUndoable(t('card.deleted', { name }), () => {
                    actions.removeRecipient(id);
                  });
                }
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
        {shown.length > 0 && renderAdd('add-open-end')}
      </div>

      {isAdding && (
        <AddDialog
          groupCandidates={visible.filter((recipient) => !isGroup(recipient))}
          onAdded={() => {
            // The new card must not be hidden by the search.
            setSearch('');
            setIsAdding(false);
          }}
          onGroup={(recipientIds, name) => {
            runUndoable(
              t('dialog.merged', { count: recipientIds.length }),
              () => {
                actions.createGroup(recipientIds, name);
              },
            );
            setIsAdding(false);
          }}
          onClose={() => {
            setIsAdding(false);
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
