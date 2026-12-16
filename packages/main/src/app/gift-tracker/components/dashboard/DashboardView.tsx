'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { getPeople, hasRecipient, isGroup } from '../../features/gifts';
import type { Idea, Recipient } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import PeopleDialog from '../PeopleDialog';
import YearNavigation from '../YearNavigation';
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
  const [newName, setNewName] = useState('');
  const [isGrouping, setIsGrouping] = useState(false);
  const [copying, setCopying] = useState<{
    from: Recipient;
    idea: Idea;
  } | null>(null);

  const inYear = data.recipients.filter((r) => r.year === year);
  const visible = inYear.filter((r) => showArchived || !r.isArchived);

  const handleAdd = (event: React.FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    if (name === '') {
      return;
    }
    if (hasRecipient(data, name, year)) {
      window.alert(t('people.duplicate'));
      return;
    }
    actions.addRecipient(name, year);
    setNewName('');
  };

  return (
    <>
      <YearNavigation />
      <section className={styles.addRecipientPanel}>
        <form className={styles.addRecipientForm} onSubmit={handleAdd}>
          <input
            data-testid="person-name"
            list="gift-people-suggestions"
            aria-label={t('people.addLabel')}
            placeholder={t('people.addPlaceholder', { year: String(year) })}
            value={newName}
            required
            autoComplete="off"
            onChange={(event) => {
              setNewName(event.target.value);
            }}
          />
          <datalist id="gift-people-suggestions">
            {getPeople(data).map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <button type="submit" data-testid="person-add">
            {t('people.add')}
          </button>
        </form>
        <button
          type="button"
          data-testid="group-form"
          className={`${styles.secondary} ${styles.formGroupBtn}`}
          onClick={() => {
            setIsGrouping(true);
          }}
        >
          👥 {t('people.formGroup')}
        </button>
      </section>

      <div className={styles.gridLayout}>
        {visible.length === 0 && (
          <div className={styles.emptyState}>
            {inYear.length > 0 ?
              t('people.allArchived')
            : t('people.empty', { year: String(year) })}
          </div>
        )}
        {visible.map((recipient) => {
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
