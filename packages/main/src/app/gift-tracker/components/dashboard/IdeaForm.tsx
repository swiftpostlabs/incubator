import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  CATEGORIES,
  CURRENCY,
  categoryKeys,
  createId,
  getAssignees,
  getChanges,
  rejectionReasonKeys,
} from '../../features/gifts';
import type {
  CategoryKey,
  Idea,
  IdeaDraft,
  RejectionReasonKey,
} from '../../features/gifts';
import styles from '../../GiftTracker.module.css';

/** Numbers stay text while typing, so "12." and "" are not rewritten. */
type FormValues = Omit<IdeaDraft, 'price' | 'qty' | 'assignees'> & {
  price: string;
  qty: string;
  assignees: string[];
};

const emptyIdea: IdeaDraft = {
  title: '',
  price: 0,
  qty: 1,
  links: [],
  notes: '',
  variants: [],
  chosenVariant: '',
  appreciation: 0,
  likelihood: 5,
  category: 'NONE',
  rejectionReason: '',
  boughtDate: '',
  deliveryDate: '',
  assignees: null,
};

interface Props {
  members: string[];
  /** The idea to edit; leave out to add one. */
  idea?: Idea;
  /** `changes` holds only the fields that were edited. */
  onSave: (draft: IdeaDraft, changes: Partial<IdeaDraft>) => void;
  onCancel: () => void;
}

const IdeaForm: React.FC<Props> = ({ members, idea, onSave, onCancel }) => {
  const t = useTranslations('giftTracker');
  const id = useId();
  // As it was when the form opened; `idea` may change meanwhile.
  const [original] = useState<IdeaDraft>(idea ?? emptyIdea);
  const [values, setValues] = useState<FormValues>(() => {
    const source = original;
    return {
      title: source.title,
      links: source.links,
      notes: source.notes,
      variants: source.variants,
      chosenVariant: source.chosenVariant,
      appreciation: source.appreciation,
      likelihood: source.likelihood,
      category: source.category,
      rejectionReason: source.rejectionReason,
      boughtDate: source.boughtDate,
      deliveryDate: source.deliveryDate,
      price: source.price === 0 ? '' : String(source.price),
      qty: String(source.qty),
      assignees: getAssignees(source, members),
    };
  });

  // The form edits the first link; the details dialog edits all of them.
  const [link, setLink] = useState(original.links[0]?.url ?? '');
  const chosen = original.variants.find(
    ({ id: variantId }) => variantId === original.chosenVariant,
  );

  const update = (changes: Partial<FormValues>) => {
    setValues((current) => ({ ...current, ...changes }));
  };

  const toggleAssignee = (name: string) => {
    const { assignees } = values;
    update({
      assignees:
        assignees.includes(name) ?
          assignees.filter((other) => other !== name)
        : [...assignees, name],
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const title = values.title.trim();
    if (title === '') {
      return;
    }
    const { assignees, links } = values;
    const url = link.trim();
    const [first, ...others] = links;
    const draft: IdeaDraft = {
      ...values,
      title,
      links:
        url === '' ? others
        : first === undefined ? [{ id: createId(), label: '', url }]
        : [{ ...first, url }, ...others],
      price: Math.max(0, parseFloat(values.price) || 0),
      qty: Math.max(1, parseInt(values.qty, 10) || 1),
      // Nobody ticked means the same as everybody ticked.
      assignees:
        assignees.length === 0 || assignees.length === members.length ?
          null
        : members.filter((member) => assignees.includes(member)),
    };
    onSave(draft, getChanges(original, draft));
  };

  return (
    <form
      className={`${styles.miniForm} ${idea ? styles.editing : ''}`}
      onSubmit={handleSubmit}
    >
      <div className={styles.inlineRow}>
        <input
          data-testid="idea-name"
          aria-label={t('form.name')}
          placeholder={t('form.name')}
          value={values.title}
          required
          autoFocus
          onChange={(event) => {
            update({ title: event.target.value });
          }}
        />
        <input
          className={styles.qtyInput}
          type="number"
          inputMode="numeric"
          min="1"
          aria-label={t('form.qty')}
          placeholder={t('form.qty')}
          value={values.qty}
          onChange={(event) => {
            update({ qty: event.target.value });
          }}
        />
      </div>
      {members.length > 1 && (
        <div
          className={styles.assigneeField}
          role="group"
          aria-labelledby={`${id}-assignees`}
        >
          <span id={`${id}-assignees`} className={styles.fieldLabel}>
            {t('form.forWhom')}
          </span>
          <div className={styles.multiSelectContainer}>
            {members.map((member) => (
              <label
                key={member}
                className={`${styles.multiSelectLabel} ${
                  values.assignees.includes(member) ? styles.active : ''
                }`}
              >
                <input
                  type="checkbox"
                  checked={values.assignees.includes(member)}
                  onChange={() => {
                    toggleAssignee(member);
                  }}
                />
                {member}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className={styles.row}>
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          data-testid="idea-price"
          aria-label={t('form.unitPrice', { currency: CURRENCY })}
          placeholder={t('form.unitPrice', { currency: CURRENCY })}
          value={values.price}
          disabled={chosen !== undefined}
          title={
            chosen === undefined ? undefined : (
              t('details.priceFromVariant', { title: chosen.title })
            )
          }
          onChange={(event) => {
            update({ price: event.target.value });
          }}
        />
        <input
          data-testid="idea-link"
          inputMode="url"
          aria-label={t('form.url')}
          placeholder={t('form.url')}
          value={link}
          onChange={(event) => {
            setLink(event.target.value);
          }}
        />
      </div>
      <div className={styles.row}>
        <label className={styles.sliderContainer}>
          <span className={styles.sliderLabel}>
            <span>{t('form.likelihood')}</span>
            <span>{values.likelihood}/10</span>
          </span>
          <input
            type="range"
            min="1"
            max="10"
            value={values.likelihood}
            onChange={(event) => {
              update({ likelihood: Number(event.target.value) });
            }}
          />
        </label>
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
      </div>
      <div className={styles.row}>
        <label className={styles.dateField}>
          <span className={styles.sliderLabel}>{t('form.boughtOn')}</span>
          <input
            type="date"
            value={values.boughtDate}
            onChange={(event) => {
              update({ boughtDate: event.target.value });
            }}
          />
        </label>
        <label className={styles.dateField}>
          <span className={styles.sliderLabel}>{t('form.eventDate')}</span>
          <input
            type="date"
            value={values.deliveryDate}
            onChange={(event) => {
              update({ deliveryDate: event.target.value });
            }}
          />
        </label>
      </div>
      <div className={styles.row}>
        <select
          aria-label={t('form.category')}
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
        <select
          aria-label={t('form.status')}
          value={values.rejectionReason}
          onChange={(event) => {
            update({
              rejectionReason: event.target.value as RejectionReasonKey,
            });
          }}
        >
          {rejectionReasonKeys.map((key) => (
            <option key={key} value={key}>
              {t(`reasons.${key || 'active'}`)}
            </option>
          ))}
        </select>
      </div>
      <textarea
        aria-label={t('form.notes')}
        placeholder={t('form.notes')}
        value={values.notes}
        onChange={(event) => {
          update({ notes: event.target.value });
        }}
      />
      <div className={styles.formActions}>
        <button type="submit" data-testid="idea-save">
          {t('save')}
        </button>
        <button type="button" className={styles.secondary} onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </form>
  );
};

export type IdeaFormProps = Props;
export default IdeaForm;
