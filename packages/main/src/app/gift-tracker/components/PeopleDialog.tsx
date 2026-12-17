import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Recipient } from '../features/gifts';
import styles from '../GiftTracker.module.css';
import Modal from './Modal';
import PeopleChecklist, { toggleId } from './PeopleChecklist';

interface Props {
  title: string;
  people: Recipient[];
  emptyMessage: string;
  confirmLabel: string;
  onConfirm: (recipientIds: string[]) => void;
  onClose: () => void;
}

/** Picks one or more people from the current list. Mount it to open it. */
const PeopleDialog: React.FC<Props> = ({
  title,
  people,
  emptyMessage,
  confirmLabel,
  onConfirm,
  onClose,
}) => {
  const t = useTranslations('giftTracker');
  const [selected, setSelected] = useState<string[]>([]);

  return (
    <Modal
      title={title}
      onClose={onClose}
      actions={
        <>
          <button type="button" className={styles.secondary} onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="button"
            data-testid="people-confirm"
            disabled={selected.length === 0}
            onClick={() => {
              onConfirm(selected);
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <PeopleChecklist
        people={people}
        selected={selected}
        emptyMessage={emptyMessage}
        onToggle={(id) => {
          setSelected((current) => toggleId(current, id));
        }}
      />
    </Modal>
  );
};

export type PeopleDialogProps = Props;
export default PeopleDialog;
