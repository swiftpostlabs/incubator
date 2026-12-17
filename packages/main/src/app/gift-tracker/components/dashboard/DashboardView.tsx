'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { isGroup, matchesSearch } from '../../features/gifts';
import type { Idea, Recipient } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import PeopleDialog from '../PeopleDialog';
import YearNavigation from '../YearNavigation';
import AddPersonDialog from './AddPersonDialog';
import RecipientCard from './RecipientCard';

const DashboardView: React.FC = () => {
  const t = useTranslations('giftTracker');
  const {
    data,
    selectedYear: year,
    showArchived,
    actions,
    runUndoable,
  } = useGiftTracker();
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [isGrouping, setIsGrouping] = useState(false);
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
        <button
          type="button"
          data-testid="person-new"
          onClick={() => {
            setIsAdding(true);
          }}
        >
          {t('people.new')}
        </button>
        <button
          type="button"
          data-testid="group-form"
          className={styles.secondary}
          onClick={() => {
            setIsGrouping(true);
          }}
        >
          👥 {t('people.formGroup')}
        </button>
      </section>

      <div className={styles.gridLayout}>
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
      </div>

      {isAdding && (
        <AddPersonDialog
          onAdded={() => {
            // The new card must not be hidden by the search.
            setSearch('');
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
          minimum={1}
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
      {isGrouping && (
        <PeopleDialog
          title={t('dialog.groupTitle')}
          description={t('dialog.groupHelp')}
          people={visible.filter((recipient) => !isGroup(recipient))}
          emptyMessage={t('dialog.noCandidates')}
          confirmLabel={t('dialog.merge')}
          minimum={2}
          nameLabel={t('dialog.groupName')}
          onConfirm={(recipientIds, name) => {
            runUndoable(
              t('dialog.merged', { count: recipientIds.length }),
              () => {
                actions.createGroup(recipientIds, name);
              },
            );
            setIsGrouping(false);
          }}
          onClose={() => {
            setIsGrouping(false);
          }}
        />
      )}
    </>
  );
};

export default DashboardView;
