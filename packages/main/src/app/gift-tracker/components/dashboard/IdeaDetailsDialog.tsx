import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CURRENCY, createId, getChanges } from '../../features/gifts';
import type { Idea, IdeaLink, Variant } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import { formatMoney } from '../formatMoney';
import Markdown from '../Markdown';
import Modal from '../Modal';
import LinkList from './LinkList';
import LinksEditor from './LinksEditor';

type Details = Pick<Idea, 'notes' | 'links' | 'variants'>;

/** Prices stay text while typing, so "12." and "" are not rewritten. */
type VariantValues = Omit<Variant, 'price'> & { price: string };

const toValues = (variant: Variant): VariantValues => ({
  ...variant,
  price: variant.price === 0 ? '' : String(variant.price),
});

/** Links without an address and variants without a name are dropped. */
const clean = (
  notes: string,
  links: IdeaLink[],
  variants: VariantValues[],
): Details => {
  const keepLinks = (list: IdeaLink[]) =>
    list
      .filter(({ url }) => url.trim() !== '')
      .map((link) => ({
        ...link,
        label: link.label.trim(),
        url: link.url.trim(),
      }));
  return {
    notes: notes.trim(),
    links: keepLinks(links),
    variants: variants
      .filter(({ title }) => title.trim() !== '')
      .map((variant) => ({
        ...variant,
        title: variant.title.trim(),
        price: Math.max(0, parseFloat(variant.price) || 0),
        links: keepLinks(variant.links),
        notes: variant.notes.trim(),
      })),
  };
};

interface Props {
  recipientId: string;
  idea: Idea;
  onClose: () => void;
}

/** Notes, links, and variants of one gift, to read or edit. Mount it to open it. */
const IdeaDetailsDialog: React.FC<Props> = ({ recipientId, idea, onClose }) => {
  const t = useTranslations('giftTracker');
  const { actions, runUndoable } = useGiftTracker();
  const [isEditing, setIsEditing] = useState(false);
  // As it was when editing began; `idea` may change meanwhile.
  const [original, setOriginal] = useState<Details>(idea);
  const [notes, setNotes] = useState('');
  const [links, setLinks] = useState<IdeaLink[]>([]);
  const [variants, setVariants] = useState<VariantValues[]>([]);

  const startEditing = () => {
    setOriginal(idea);
    setNotes(idea.notes);
    setLinks(idea.links);
    setVariants(idea.variants.map(toValues));
    setIsEditing(true);
  };

  const save = () => {
    const changes = getChanges(original, clean(notes, links, variants));
    if (Object.keys(changes).length > 0) {
      actions.updateIdea(recipientId, idea.id, changes);
    }
    setIsEditing(false);
  };

  const choose = (variant: Variant) => {
    const isChosen = variant.id === idea.chosenVariant;
    runUndoable(
      isChosen ?
        t('details.unchosen')
      : t('details.chosen', { title: variant.title }),
      () => {
        actions.chooseVariant(recipientId, idea.id, isChosen ? '' : variant.id);
      },
    );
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
      onClose={onClose}
      actions={
        isEditing ?
          <>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => {
                setIsEditing(false);
              }}
            >
              {t('cancel')}
            </button>
            <button type="button" data-testid="details-save" onClick={save}>
              {t('save')}
            </button>
          </>
        : <>
            <button
              type="button"
              className={styles.secondary}
              onClick={onClose}
            >
              {t('close')}
            </button>
            <button
              type="button"
              data-testid="details-edit"
              onClick={startEditing}
            >
              {t('details.edit')}
            </button>
          </>
      }
    >
      <section className={styles.detailsSection}>
        <h3>{t('details.notes')}</h3>
        {isEditing ?
          <>
            <textarea
              data-testid="details-notes"
              aria-label={t('details.notes')}
              placeholder={t('details.notes')}
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value);
              }}
            />
            <p className={styles.modalDescription}>{t('details.notesHint')}</p>
          </>
        : idea.notes === '' ?
          <p className={styles.modalDescription}>{t('details.noNotes')}</p>
        : <Markdown text={idea.notes} />}
      </section>

      <section className={styles.detailsSection}>
        <h3>{t('details.links')}</h3>
        {isEditing ?
          <LinksEditor links={links} onChange={setLinks} />
        : idea.links.length === 0 ?
          <p className={styles.modalDescription}>{t('details.noLinks')}</p>
        : <LinkList links={idea.links} />}
      </section>

      <section className={styles.detailsSection}>
        <h3>{t('details.variants')}</h3>
        <p className={styles.modalDescription}>{t('details.variantsHelp')}</p>
        {isEditing ?
          <>
            {variants.map((variant) => (
              <div key={variant.id} className={styles.variantCard}>
                <div className={styles.linkRow}>
                  <input
                    data-testid="variant-title"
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
                    aria-label={t('details.variantPrice', {
                      currency: CURRENCY,
                    })}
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
                    ×
                  </button>
                </div>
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
            ))}
            <button
              type="button"
              data-testid="variant-add"
              className={styles.secondary}
              onClick={() => {
                setVariants((current) => [
                  ...current,
                  {
                    id: createId(),
                    title: '',
                    price: '',
                    links: [],
                    notes: '',
                  },
                ]);
              }}
            >
              {t('details.addVariant')}
            </button>
          </>
        : idea.variants.map((variant) => {
            const isChosen = variant.id === idea.chosenVariant;
            return (
              <div
                key={variant.id}
                className={`${styles.variantCard} ${isChosen ? styles.chosen : ''}`}
              >
                <div className={styles.variantHeader}>
                  <strong>{variant.title}</strong>
                  <span>{formatMoney(variant.price)}</span>
                  <button
                    type="button"
                    data-testid="variant-choose"
                    data-name={variant.title}
                    data-status={isChosen ? 'chosen' : 'open'}
                    className={isChosen ? styles.active : styles.secondary}
                    aria-pressed={isChosen}
                    onClick={() => {
                      choose(variant);
                    }}
                  >
                    {isChosen ?
                      `✓ ${t('details.chosenLabel')}`
                    : t('details.choose')}
                  </button>
                </div>
                {variant.notes !== '' && <Markdown text={variant.notes} />}
                <LinkList links={variant.links} />
              </div>
            );
          })
        }
      </section>
    </Modal>
  );
};

export type IdeaDetailsDialogProps = Props;
export default IdeaDetailsDialog;
