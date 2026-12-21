'use client';

import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { getKnownGivers, getReceived } from '../../features/gifts';
import type { ReceivedGift } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import AddButton from '../AddButton';
import YearNavigation from '../YearNavigation';
import NamesField from './NamesField';
import ReceivedForm from './ReceivedForm';
import ReceivedRow from './ReceivedRow';

const ReceivedView: React.FC = () => {
  const t = useTranslations('giftTracker');
  const { data, selectedYear, setSelectedYear, actions, runUndoable, confirm } =
    useGiftTracker();
  const { household } = data;
  const [filter, setFilter] = useState<string[]>([]);
  const [memberText, setMemberText] = useState('');
  /** The id of the gift being edited, or 'new'. */
  const [editing, setEditing] = useState<string | null>(null);

  // Someone removed from the household must not keep filtering the list.
  const activeFilter = filter.filter((name) => household.includes(name));
  const gifts = getReceived(data, selectedYear, activeFilter);
  const knownGivers = getKnownGivers(data);

  const closeForm = () => {
    setEditing(null);
  };

  /** The saved gift may be in another year, or hidden by the filter. */
  const showSaved = (date: string) => {
    setFilter([]);
    if (date !== '') {
      setSelectedYear(Number(date.slice(0, 4)));
    }
  };

  const handleDelete = async ({ id, title }: ReceivedGift) => {
    const yes = await confirm(t('received.confirmDelete', { title }), {
      confirmLabel: t('received.delete'),
      isDanger: true,
    });
    if (yes) {
      runUndoable(t('received.deleted'), () => {
        actions.removeReceived(id);
      });
    }
  };

  return (
    <>
      <YearNavigation canImport={false} />
      <section className={styles.householdPanel}>
        <NamesField
          testId="member"
          label={
            <>
              <HomeOutlinedIcon fontSize="inherit" /> {t('received.household')}
            </>
          }
          placeholder={t('received.memberName')}
          names={household}
          text={memberText}
          onTextChange={setMemberText}
          onAdd={actions.addMembers}
          onRemove={(name) => {
            runUndoable(t('received.memberRemoved', { name }), () => {
              actions.removeMember(name);
            });
          }}
        />
        {household.length === 0 && (
          <p className={styles.householdHelp}>{t('received.householdHelp')}</p>
        )}
      </section>

      <section className={styles.recipientCard}>
        <h2 className={styles.receivedHeading}>
          <CardGiftcardOutlinedIcon fontSize="inherit" />{' '}
          {t('received.heading', { year: String(selectedYear) })}
        </h2>
        {household.length > 1 && (
          <div
            className={styles.filterCloud}
            role="group"
            aria-label={t('history.filter')}
          >
            {household.map((name) => {
              const isSelected = activeFilter.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  className={`${styles.filterTag} ${isSelected ? styles.selected : ''}`}
                  data-testid="received-filter"
                  data-name={name}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setFilter(
                      isSelected ?
                        activeFilter.filter((other) => other !== name)
                      : [...activeFilter, name],
                    );
                  }}
                >
                  {name}
                </button>
              );
            })}
          </div>
        )}
        {gifts.length === 0 && editing !== 'new' && (
          <div className={styles.emptyState}>{t('received.empty')}</div>
        )}
        <ul className={styles.ideasList}>
          {gifts.map((gift) =>
            gift.id === editing ?
              <li key={gift.id}>
                <ReceivedForm
                  household={household}
                  knownGivers={knownGivers}
                  gift={gift}
                  onSave={(draft, changes) => {
                    actions.updateReceived(gift.id, changes);
                    showSaved(draft.date);
                    closeForm();
                  }}
                  onCancel={closeForm}
                />
              </li>
            : <ReceivedRow
                key={gift.id}
                gift={gift}
                onEdit={() => {
                  setEditing(gift.id);
                }}
                onDelete={() => {
                  void handleDelete(gift);
                }}
              />,
          )}
        </ul>
        {editing === 'new' ?
          <ReceivedForm
            household={household}
            knownGivers={knownGivers}
            onSave={(draft) => {
              actions.addReceived(draft, selectedYear);
              showSaved(draft.date);
              closeForm();
            }}
            onCancel={closeForm}
          />
        : <AddButton
            testId="received-add"
            label={t('received.add')}
            isDisabled={household.length === 0}
            onClick={() => {
              setEditing('new');
            }}
          />
        }
      </section>
    </>
  );
};

export default ReceivedView;
