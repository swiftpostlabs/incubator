import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Recipient } from '../features/gifts';
import styles from '../GiftTracker.module.css';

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);

  const toggle = (id: string) => {
    setSelected((current) =>
      current.includes(id) ?
        current.filter((other) => other !== id)
      : [...current, id],
    );
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.modal}
      aria-labelledby="gift-people-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The dialog itself is only hit outside its content: the backdrop.
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={styles.modalContent}>
        <div id="gift-people-dialog-title" className={styles.modalTitle}>
          {title}
        </div>
        {description !== undefined && (
          <p className={styles.modalDescription}>{description}</p>
        )}
        {people.length > 0 ?
          <div className={styles.modalList}>
            {people.map((recipient) => (
              <label key={recipient.id} className={styles.modalItem}>
                <input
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
            aria-label={nameLabel}
            placeholder={nameLabel}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        )}
        <div className={styles.modalActions}>
          <button type="button" className={styles.secondary} onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={selected.length < minimum}
            onClick={() => {
              onConfirm(selected, name);
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
};

export type PeopleDialogProps = Props;
export default PeopleDialog;
