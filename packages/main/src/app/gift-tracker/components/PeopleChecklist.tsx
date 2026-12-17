import type { Recipient } from '../features/gifts';
import styles from '../GiftTracker.module.css';

interface Props {
  people: Recipient[];
  selected: string[];
  emptyMessage: string;
  onToggle: (recipientId: string) => void;
}

/** Ticks people from the current list. */
const PeopleChecklist: React.FC<Props> = ({
  people,
  selected,
  emptyMessage,
  onToggle,
}) => {
  if (people.length === 0) {
    return <div className={styles.emptyState}>{emptyMessage}</div>;
  }
  return (
    <div className={styles.modalList}>
      {people.map((recipient) => (
        <label key={recipient.id} className={styles.modalItem}>
          <input
            data-testid="people-option"
            type="checkbox"
            checked={selected.includes(recipient.id)}
            onChange={() => {
              onToggle(recipient.id);
            }}
          />
          <span>{recipient.name}</span>
        </label>
      ))}
    </div>
  );
};

export const toggleId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];

export type PeopleChecklistProps = Props;
export default PeopleChecklist;
