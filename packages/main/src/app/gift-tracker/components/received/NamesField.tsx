import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { splitNames } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';

interface Props {
  /** Starts the test ids of the parts: `-input` and `-remove`. */
  testId: string;
  label: React.ReactNode;
  placeholder: string;
  names: string[];
  suggestions?: string[];
  /** What is typed but not added yet, so a form can still save it. */
  text: string;
  onTextChange: (text: string) => void;
  onAdd: (names: string[]) => void;
  onRemove: (name: string) => void;
}

/** A list of names to add to and remove from. "Ada & Bruno" adds both. */
const NamesField: React.FC<Props> = ({
  testId,
  label,
  placeholder,
  names,
  suggestions = [],
  text,
  onTextChange,
  onAdd,
  onRemove,
}) => {
  const t = useTranslations('giftTracker.received');
  const id = useId();

  const add = () => {
    const added = splitNames(text);
    if (added.length > 0) {
      onAdd(added);
      onTextChange('');
    }
  };

  return (
    <div
      className={styles.assigneeField}
      role="group"
      aria-labelledby={`${id}-label`}
    >
      <span id={`${id}-label`} className={styles.fieldLabel}>
        {label}
      </span>
      {names.length > 0 && (
        <ul className={styles.nameList}>
          {names.map((name) => (
            <li key={name} className={styles.namePill}>
              {name}
              <button
                type="button"
                data-testid={`${testId}-remove`}
                data-name={name}
                aria-label={t('removeName', { name })}
                onClick={() => {
                  onRemove(name);
                }}
              >
                <CloseRoundedIcon fontSize="inherit" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.inlineRow}>
        <input
          data-testid={`${testId}-input`}
          list={`${id}-suggestions`}
          aria-label={placeholder}
          placeholder={placeholder}
          value={text}
          autoComplete="off"
          onChange={(event) => {
            onTextChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && text.trim() !== '') {
              event.preventDefault();
              add();
            }
          }}
        />
        <datalist id={`${id}-suggestions`}>
          {suggestions
            .filter((name) => !names.includes(name))
            .map((name) => (
              <option key={name} value={name} />
            ))}
        </datalist>
        <button type="button" onClick={add}>
          {t('addName')}
        </button>
      </div>
    </div>
  );
};

export type NamesFieldProps = Props;
export default NamesField;
