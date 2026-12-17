import { useTranslations } from 'next-intl';
import { createId } from '../../features/gifts';
import type { IdeaLink } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';

interface Props {
  links: IdeaLink[];
  onChange: (links: IdeaLink[]) => void;
}

/** Adds, edits, and removes links, each with an optional name. */
const LinksEditor: React.FC<Props> = ({ links, onChange }) => {
  const t = useTranslations('giftTracker');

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
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        data-testid="link-add"
        className={styles.secondary}
        onClick={() => {
          onChange([...links, { id: createId(), label: '', url: '' }]);
        }}
      >
        {t('details.addLink')}
      </button>
    </div>
  );
};

export type LinksEditorProps = Props;
export default LinksEditor;
