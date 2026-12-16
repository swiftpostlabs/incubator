import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CATEGORIES,
  categoryKeys,
  getChanges,
  splitNames,
} from '../../features/gifts';
import type {
  CategoryKey,
  ReceivedGift,
  ReceivedGiftDraft,
} from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import NamesField from './NamesField';

interface Props {
  household: string[];
  knownGivers: string[];
  /** The gift to edit; leave out to add one. */
  gift?: ReceivedGift;
  /** `changes` holds only the fields that were edited. */
  onSave: (
    draft: ReceivedGiftDraft,
    changes: Partial<ReceivedGiftDraft>,
  ) => void;
  onCancel: () => void;
}

const ReceivedForm: React.FC<Props> = ({
  household,
  knownGivers,
  gift,
  onSave,
  onCancel,
}) => {
  const t = useTranslations('giftTracker');
  const id = useId();
  // As it was when the form opened; `gift` may change meanwhile.
  const [original] = useState<ReceivedGiftDraft>(() => ({
    title: gift?.title ?? '',
    date: gift?.date ?? '',
    receivers: gift?.receivers ?? (household.length === 1 ? household : []),
    givers: gift?.givers ?? [],
    category: gift?.category ?? 'NONE',
    appreciation: gift?.appreciation ?? 0,
    url: gift?.url ?? '',
    notes: gift?.notes ?? '',
  }));
  const [values, setValues] = useState(original);
  const [giverText, setGiverText] = useState('');
  const [hasTriedToSave, setHasTriedToSave] = useState(false);

  // Someone may have left the household since, and still got this gift.
  const people = [...new Set([...household, ...(gift?.receivers ?? [])])];
  // A giver that was typed but not added still counts.
  const givers = [...new Set([...values.givers, ...splitNames(giverText)])];
  const isMissingPeople = values.receivers.length === 0 || givers.length === 0;

  const update = (changes: Partial<ReceivedGiftDraft>) => {
    setValues((current) => ({ ...current, ...changes }));
  };

  const toggleReceiver = (name: string) => {
    const isChosen = values.receivers.includes(name);
    update({
      receivers: people.filter((person) =>
        person === name ? !isChosen : values.receivers.includes(person),
      ),
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setHasTriedToSave(true);
    const title = values.title.trim();
    if (title !== '' && !isMissingPeople) {
      const draft = { ...values, title, givers };
      onSave(draft, getChanges(original, draft));
    }
  };

  return (
    <form
      className={`${styles.miniForm} ${gift ? styles.editing : ''}`}
      onSubmit={handleSubmit}
    >
      <input
        data-testid="received-name"
        aria-label={t('form.name')}
        placeholder={t('form.name')}
        value={values.title}
        required
        autoFocus
        onChange={(event) => {
          update({ title: event.target.value });
        }}
      />
      <div
        className={styles.assigneeField}
        role="group"
        aria-labelledby={`${id}-receivers`}
      >
        <span id={`${id}-receivers`} className={styles.fieldLabel}>
          {t('received.receivers')}
        </span>
        <div className={styles.multiSelectContainer}>
          {people.map((name) => (
            <label
              key={name}
              className={`${styles.multiSelectLabel} ${
                values.receivers.includes(name) ? styles.active : ''
              }`}
            >
              <input
                type="checkbox"
                data-testid="received-receiver"
                data-name={name}
                checked={values.receivers.includes(name)}
                onChange={() => {
                  toggleReceiver(name);
                }}
              />
              {name}
            </label>
          ))}
        </div>
      </div>
      <NamesField
        testId="giver"
        label={t('received.givers')}
        placeholder={t('received.giverName')}
        names={values.givers}
        suggestions={knownGivers}
        text={giverText}
        onTextChange={setGiverText}
        onAdd={(names) => {
          setValues((current) => ({
            ...current,
            givers: [...new Set([...current.givers, ...names])],
          }));
        }}
        onRemove={(name) => {
          update({ givers: values.givers.filter((other) => other !== name) });
        }}
      />
      <div className={styles.row}>
        <label className={styles.dateField}>
          <span className={styles.sliderLabel}>{t('received.date')}</span>
          <input
            data-testid="received-date"
            type="date"
            value={values.date}
            onChange={(event) => {
              update({ date: event.target.value });
            }}
          />
        </label>
        <label className={styles.dateField}>
          <span className={styles.sliderLabel}>{t('form.category')}</span>
          <select
            value={values.category}
            onChange={(event) => {
              update({ category: event.target.value as CategoryKey });
            }}
          >
            {categoryKeys.map((key) => (
              <option key={key} value={key}>
                {CATEGORIES[key].icon} {t(`categories.${key}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={styles.sliderContainer}>
        <span className={styles.sliderLabel}>
          <span>{t('form.score')}</span>
          <span>
            {values.appreciation > 0 ?
              `${values.appreciation}/10`
            : t('notAvailable')}
          </span>
        </span>
        <input
          className={styles.scoreRange}
          type="range"
          min="0"
          max="10"
          value={values.appreciation}
          onChange={(event) => {
            update({ appreciation: Number(event.target.value) });
          }}
        />
      </label>
      <input
        inputMode="url"
        aria-label={t('form.url')}
        placeholder={t('form.url')}
        value={values.url}
        onChange={(event) => {
          update({ url: event.target.value });
        }}
      />
      <textarea
        data-testid="received-notes"
        aria-label={t('received.notes')}
        placeholder={t('received.notes')}
        value={values.notes}
        onChange={(event) => {
          update({ notes: event.target.value });
        }}
      />
      {hasTriedToSave && isMissingPeople && (
        <p
          role="alert"
          data-testid="received-missing-people"
          className={styles.dangerText}
        >
          {t('received.missingPeople')}
        </p>
      )}
      <div className={styles.formActions}>
        <button type="submit" data-testid="received-save">
          {t('save')}
        </button>
        <button type="button" className={styles.secondary} onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </form>
  );
};

export type ReceivedFormProps = Props;
export default ReceivedForm;
