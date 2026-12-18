import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { createId } from '../../features/gifts';
import type { IdeaLink } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';

interface Props {
  links: IdeaLink[];
  /** A link whose address gets the cursor when the dialog opens. */
  focusId?: string;
  onChange: (links: IdeaLink[]) => void;
}

/** Adds, edits, and removes links, each with an optional name. */
const LinksEditor: React.FC<Props> = ({ links, focusId, onChange }) => {
  const t = useTranslations('giftTracker');
  const [addedId, setAddedId] = useState<string | null>(null);

  const update = (id: string, changes: Partial<IdeaLink>) => {
    onChange(
      links.map((link) => (link.id === id ? { ...link, ...changes } : link)),
    );
  };

  return (
    <div className={styles.linksEditor}>
      {links.map((link) => (
        <div key={link.id} className={styles.linkRow}>
          <input
            data-testid="link-label"
            aria-label={t('details.linkLabel')}
            placeholder={t('details.linkLabel')}
            value={link.label}
            onChange={(event) => {
              update(link.id, { label: event.target.value });
            }}
          />
          <input
            data-testid="link-url"
            data-autofocus={link.id === focusId ? true : undefined}
            // A link added here is typed into at once.
            autoFocus={link.id === addedId}
            inputMode="url"
            aria-label={t('details.linkUrl')}
            placeholder={t('details.linkUrl')}
            value={link.url}
            onChange={(event) => {
              update(link.id, { url: event.target.value });
            }}
          />
          <button
            type="button"
            data-testid="link-remove"
            className={`${styles.iconBtn} ${styles.delete}`}
            aria-label={t('details.removeLink')}
            title={t('details.removeLink')}
            onClick={() => {
              onChange(links.filter(({ id }) => id !== link.id));
            }}
          >
            <CloseRoundedIcon fontSize="inherit" />
          </button>
        </div>
      ))}
      <button
        type="button"
        data-testid="link-add"
        className={`${styles.secondary} ${styles.addEntry}`}
        onClick={() => {
          const id = createId();
          setAddedId(id);
          onChange([...links, { id, label: '', url: '' }]);
        }}
      >
        {t('details.addLink')}
      </button>
    </div>
  );
};

export type LinksEditorProps = Props;
export default LinksEditor;
