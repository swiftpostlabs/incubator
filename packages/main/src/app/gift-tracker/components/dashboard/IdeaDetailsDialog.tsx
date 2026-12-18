import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CURRENCY, createId, getChanges } from '../../features/gifts';
import type { Idea, IdeaLink, Variant } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import Modal from '../Modal';
import LinksEditor from './LinksEditor';

type Details = Pick<Idea, 'notes' | 'links' | 'variants' | 'chosenVariant'>;

/** What the dialog opens for: the cursor goes there. */
export type DetailsFocus = 'notes' | 'link' | 'variant';

/** Prices stay text while typing, so "12." and "" are not rewritten. */
type VariantValues = Omit<Variant, 'price'> & { price: string };

const toValues = (variant: Variant): VariantValues => ({
  ...variant,
  price: variant.price === 0 ? '' : String(variant.price),
});

const emptyLink = (): IdeaLink => ({ id: createId(), label: '', url: '' });

const emptyVariant = (): VariantValues => ({
  id: createId(),
  title: '',
  price: '',
  links: [],
  notes: '',
});

/** Links without an address and variants without a name are dropped. */
const clean = (
  notes: string,
  links: IdeaLink[],
  variants: VariantValues[],
  chosenVariant: string,
): Details => {
  const keepLinks = (list: IdeaLink[]) =>
    list
      .filter(({ url }) => url.trim() !== '')
      .map((link) => ({
        ...link,
        label: link.label.trim(),
        url: link.url.trim(),
      }));
  const kept = variants
    .filter(({ title }) => title.trim() !== '')
    .map((variant) => ({
      ...variant,
      title: variant.title.trim(),
      price: Math.max(0, parseFloat(variant.price) || 0),
      links: keepLinks(variant.links),
      notes: variant.notes.trim(),
    }));
  return {
    notes: notes.trim(),
    links: keepLinks(links),
    variants: kept,
    chosenVariant:
      kept.some(({ id }) => id === chosenVariant) ? chosenVariant : '',
  };
};

interface Props {
  recipientId: string;
  idea: Idea;
  focus: DetailsFocus;
  onClose: () => void;
}

/** Edits the notes, links, and variants of one gift. Mount it to open it. */
const IdeaDetailsDialog: React.FC<Props> = ({
  recipientId,
  idea,
  focus,
  onClose,
}) => {
  const t = useTranslations('giftTracker');
  const { actions } = useGiftTracker();
  // As it was when the dialog opened; `idea` may change meanwhile.
  const [original] = useState<Details>(idea);
  const [notes, setNotes] = useState(idea.notes);
  // The empty entry asked for; dropped on saving if left empty.
  const [newId] = useState(createId);
  const [links, setLinks] = useState<IdeaLink[]>(() =>
    focus === 'link' ?
      [...idea.links, { ...emptyLink(), id: newId }]
    : idea.links,
  );
  const [variants, setVariants] = useState<VariantValues[]>(() => [
    ...idea.variants.map(toValues),
    ...(focus === 'variant' ? [{ ...emptyVariant(), id: newId }] : []),
  ]);
  const [chosenVariant, setChosenVariant] = useState(idea.chosenVariant);
  const [addedVariantId, setAddedVariantId] = useState<string | null>(null);

  const getEdits = () =>
    getChanges(original, clean(notes, links, variants, chosenVariant));

  const save = () => {
    const changes = getEdits();
    if (Object.keys(changes).length > 0) {
      actions.updateIdea(recipientId, idea.id, changes);
    }
    onClose();
  };

  /** Escape or a tap outside must not lose typing without asking. */
  const close = () => {
    if (
      Object.keys(getEdits()).length === 0 ||
      window.confirm(t('details.discard'))
    ) {
      onClose();
    }
  };

  const updateVariant = (id: string, changes: Partial<VariantValues>) => {
    setVariants((current) =>
      current.map((variant) =>
        variant.id === id ? { ...variant, ...changes } : variant,
      ),
    );
  };

  return (
    <Modal
      title={idea.title}
      onClose={close}
      actions={
        <>
          <button type="button" className={styles.secondary} onClick={close}>
            {t('cancel')}
          </button>
          <button type="button" data-testid="details-save" onClick={save}>
            {t('save')}
          </button>
        </>
      }
    >
      <section className={styles.detailsSection}>
        <h3>{t('details.notes')}</h3>
        <textarea
          data-testid="details-notes"
          data-autofocus={focus === 'notes' ? true : undefined}
          aria-label={t('details.notes')}
          placeholder={t('details.notes')}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
          }}
        />
        <p className={styles.modalDescription}>{t('details.notesHint')}</p>
      </section>

      <section className={styles.detailsSection}>
        <h3>{t('details.links')}</h3>
        <LinksEditor links={links} focusId={newId} onChange={setLinks} />
      </section>

      <section className={styles.detailsSection}>
        <h3>{t('details.variants')}</h3>
        <p className={styles.modalDescription}>{t('details.variantsHelp')}</p>
        {variants.map((variant) => {
          const isChosen = variant.id === chosenVariant;
          return (
            <div
              key={variant.id}
              className={`${styles.variantCard} ${isChosen ? styles.chosen : ''}`}
            >
              <div className={styles.linkRow}>
                <input
                  data-testid="variant-title"
                  data-autofocus={variant.id === newId ? true : undefined}
                  // A variant added here is typed into at once.
                  autoFocus={variant.id === addedVariantId}
                  aria-label={t('details.variantTitle')}
                  placeholder={t('details.variantTitle')}
                  value={variant.title}
                  onChange={(event) => {
                    updateVariant(variant.id, { title: event.target.value });
                  }}
                />
                <input
                  data-testid="variant-price"
                  className={styles.variantPrice}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  aria-label={t('details.variantPrice', { currency: CURRENCY })}
                  placeholder={t('details.variantPrice', {
                    currency: CURRENCY,
                  })}
                  value={variant.price}
                  onChange={(event) => {
                    updateVariant(variant.id, { price: event.target.value });
                  }}
                />
                <button
                  type="button"
                  data-testid="variant-remove"
                  className={`${styles.iconBtn} ${styles.delete}`}
                  aria-label={t('details.removeVariant')}
                  title={t('details.removeVariant')}
                  onClick={() => {
                    setVariants((current) =>
                      current.filter(({ id }) => id !== variant.id),
                    );
                  }}
                >
                  <CloseRoundedIcon fontSize="inherit" />
                </button>
              </div>
              <button
                type="button"
                data-testid="variant-choose"
                data-name={variant.title}
                data-status={isChosen ? 'chosen' : 'open'}
                className={`${styles.variantChoose} ${
                  isChosen ? styles.active : styles.secondary
                }`}
                aria-pressed={isChosen}
                onClick={() => {
                  setChosenVariant(isChosen ? '' : variant.id);
                }}
              >
                {isChosen ?
                  <>
                    <CheckRoundedIcon fontSize="inherit" />{' '}
                    {t('details.chosenLabel')}
                  </>
                : t('details.choose')}
              </button>
              <textarea
                data-testid="variant-notes"
                aria-label={t('details.notes')}
                placeholder={t('details.notes')}
                value={variant.notes}
                onChange={(event) => {
                  updateVariant(variant.id, { notes: event.target.value });
                }}
              />
              <LinksEditor
                links={variant.links}
                onChange={(next) => {
                  updateVariant(variant.id, { links: next });
                }}
              />
            </div>
          );
        })}
        <button
          type="button"
          data-testid="variant-add"
          className={`${styles.secondary} ${styles.addEntry}`}
          onClick={() => {
            const added = emptyVariant();
            setAddedVariantId(added.id);
            setVariants((current) => [...current, added]);
          }}
        >
          {t('details.addVariant')}
        </button>
      </section>
    </Modal>
  );
};

export type IdeaDetailsDialogProps = Props;
export default IdeaDetailsDialog;
