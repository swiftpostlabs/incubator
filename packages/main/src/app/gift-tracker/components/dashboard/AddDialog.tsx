import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import PeopleOutlineRoundedIcon from '@mui/icons-material/PeopleOutlineRounded';
import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { getPeople, hasRecipient } from '../../features/gifts';
import type { Recipient } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import Modal from '../Modal';
import PeopleChecklist, { toggleId } from '../PeopleChecklist';

const modes = ['person', 'group'] as const;
type Mode = (typeof modes)[number];

interface Props {
  /** People on the list who can join a group. */
  groupCandidates: Recipient[];
  onAdded: () => void;
  onGroup: (recipientIds: string[], name: string) => void;
  onClose: () => void;
}

/**
 * Adds a person to the year shown, or forms a group of people already on it.
 * Mount it to open it.
 */
const AddDialog: React.FC<Props> = ({
  groupCandidates,
  onAdded,
  onGroup,
  onClose,
}) => {
  const t = useTranslations('giftTracker');
  const { data, selectedYear: year, actions } = useGiftTracker();
  const [mode, setMode] = useState<Mode>('person');
  const [name, setName] = useState('');
  const [isDuplicate, setIsDuplicate] = useState(false);
  const [members, setMembers] = useState<string[]>([]);
  const [groupName, setGroupName] = useState('');
  const formId = useId();
  const suggestionsId = useId();

  const canConfirm =
    mode === 'person' ? name.trim() !== '' : members.length >= 2;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canConfirm) {
      return;
    }
    if (mode === 'group') {
      onGroup(members, groupName);
      return;
    }
    const trimmed = name.trim();
    if (hasRecipient(data, trimmed, year)) {
      setIsDuplicate(true);
      return;
    }
    actions.addRecipient(trimmed, year);
    onAdded();
  };

  return (
    <Modal
      title={t('people.addTitle', { year: String(year) })}
      onClose={onClose}
      actions={
        <>
          <button type="button" className={styles.secondary} onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="submit"
            form={formId}
            data-testid="add-confirm"
            disabled={!canConfirm}
          >
            {mode === 'person' ? t('people.add') : t('dialog.merge')}
          </button>
        </>
      }
    >
      <div
        className={styles.modeSwitch}
        role="group"
        aria-label={t('people.addTitle', { year: String(year) })}
      >
        {modes.map((option) => (
          <button
            key={option}
            type="button"
            data-testid={`add-mode-${option}`}
            className={option === mode ? styles.active : styles.secondary}
            aria-pressed={option === mode}
            onClick={() => {
              setMode(option);
            }}
          >
            {option === 'person' ?
              <>
                <PersonOutlineRoundedIcon fontSize="inherit" />{' '}
                {t('people.modePerson')}
              </>
            : <>
                <PeopleOutlineRoundedIcon fontSize="inherit" />{' '}
                {t('people.modeGroup')}
              </>
            }
          </button>
        ))}
      </div>
      <form id={formId} className={styles.addForm} onSubmit={handleSubmit}>
        {mode === 'person' ?
          <>
            <input
              data-testid="person-name"
              list={suggestionsId}
              aria-label={t('people.addLabel')}
              placeholder={t('people.addLabel')}
              value={name}
              autoComplete="off"
              // The dialog mostly opens for this field.
              data-autofocus
              onChange={(event) => {
                setName(event.target.value);
                setIsDuplicate(false);
              }}
            />
            <datalist id={suggestionsId}>
              {getPeople(data).map((person) => (
                <option key={person} value={person} />
              ))}
            </datalist>
            <p className={styles.modalDescription}>{t('people.personHelp')}</p>
            {isDuplicate && (
              <p role="alert" className={styles.formError}>
                {t('people.duplicate')}
              </p>
            )}
          </>
        : <>
            <p className={styles.modalDescription}>{t('dialog.groupHelp')}</p>
            <PeopleChecklist
              people={groupCandidates}
              selected={members}
              emptyMessage={t('dialog.noCandidates')}
              onToggle={(id) => {
                setMembers((current) => toggleId(current, id));
              }}
            />
            <input
              data-testid="people-group-name"
              aria-label={t('dialog.groupName')}
              placeholder={t('dialog.groupName')}
              value={groupName}
              onChange={(event) => {
                setGroupName(event.target.value);
              }}
            />
          </>
        }
      </form>
    </Modal>
  );
};

export type AddDialogProps = Props;
export default AddDialog;
