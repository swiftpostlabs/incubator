import { toSafeUrl } from '../../features/gifts';
import type { IdeaLink } from '../../features/gifts';
import styles from '../../GiftTracker.module.css';

interface Props {
  links: IdeaLink[];
}

/** The name of a link, or else the site it points to. */
const getLinkText = ({ label }: IdeaLink, safeUrl: string): string =>
  label.trim() || new URL(safeUrl).hostname.replace(/^www\./, '');

/** Opens each link in a new tab; addresses that are not http(s) are left out. */
const LinkList: React.FC<Props> = ({ links }) => {
  const safe = links.flatMap((link) => {
    const url = toSafeUrl(link.url);
    return url === null ? [] : [{ link, url }];
  });
  if (safe.length === 0) {
    return null;
  }
  return (
    <ul className={styles.linkList}>
      {safe.map(({ link, url }) => (
        <li key={link.id}>
          <a href={url} target="_blank" rel="noreferrer">
            🔗 {getLinkText(link, url)}
          </a>
        </li>
      ))}
    </ul>
  );
};

export type LinkListProps = Props;
export default LinkList;
