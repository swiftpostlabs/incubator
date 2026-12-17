import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { getPeople, hasRecipient } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import Modal from '../Modal';

interface Props {
  onAdded: () => void;
  onClose: () => void;
}

/** Adds a person, or a group typed as "Ada & Bruno", to the year shown. Mount it to open it. */
const AddPersonDialog: React.FC<Props> = ({ onAdded, onClose }) => {
  const t = useTranslations('giftTracker');
  const { data, selectedYear: year, actions } = useGiftTracker();
  const [name, setName] = useState('');
  const [isDuplicate, setIsDuplicate] = useState(false);
  const formId = useId();
  const suggestionsId = useId();

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === '') {
      return;
    }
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
            data-testid="person-add"
            disabled={name.trim() === ''}
          >
            {t('people.add')}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit}>
        <input
          data-testid="person-name"
          list={suggestionsId}
          aria-label={t('people.addLabel')}
          placeholder={t('people.addLabel')}
          value={name}
          autoComplete="off"
          // The dialog opens for this field alone.
          autoFocus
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
      </form>
      {isDuplicate && (
        <p role="alert" className={styles.formError}>
          {t('people.duplicate')}
        </p>
      )}
    </Modal>
  );
};

export type AddPersonDialogProps = Props;
export default AddPersonDialog;
