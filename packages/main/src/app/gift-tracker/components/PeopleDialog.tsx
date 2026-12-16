import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Recipient } from '../features/gifts';
import styles from '../GiftTracker.module.css';
import Modal from './Modal';

interface Props {
  title: string;
  description?: string;
  people: Recipient[];
  emptyMessage: string;
  confirmLabel: string;
  minimum: number;
  /** Adds a text field; its value is passed to onConfirm. */
  nameLabel?: string;
  onConfirm: (recipientIds: string[], name: string) => void;
  onClose: () => void;
}

/** Picks people from the current list. Mount it to open it. */
const PeopleDialog: React.FC<Props> = ({
  title,
  description,
  people,
  emptyMessage,
  confirmLabel,
  minimum,
  nameLabel,
  onConfirm,
  onClose,
}) => {
  const t = useTranslations('giftTracker');
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState('');

  const toggle = (id: string) => {
    setSelected((current) =>
      current.includes(id) ?
        current.filter((other) => other !== id)
      : [...current, id],
    );
  };

  return (
    <Modal
      title={title}
      description={description}
      onClose={onClose}
      actions={
        <>
          <button type="button" className={styles.secondary} onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="button"
            data-testid="people-confirm"
            disabled={selected.length < minimum}
            onClick={() => {
              onConfirm(selected, name);
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      {people.length > 0 ?
        <div className={styles.modalList}>
          {people.map((recipient) => (
            <label key={recipient.id} className={styles.modalItem}>
              <input
                data-testid="people-option"
                type="checkbox"
                checked={selected.includes(recipient.id)}
                onChange={() => {
                  toggle(recipient.id);
                }}
              />
              <span>{recipient.name}</span>
            </label>
          ))}
        </div>
      : <div className={styles.emptyState}>{emptyMessage}</div>}
      {nameLabel !== undefined && (
        <input
          data-testid="people-group-name"
          aria-label={nameLabel}
          placeholder={nameLabel}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      )}
    </Modal>
  );
};

export type PeopleDialogProps = Props;
export default PeopleDialog;
