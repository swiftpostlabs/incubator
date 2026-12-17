import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styles from '../GiftTracker.module.css';

interface Props {
  text: string;
  /** Shows only the first lines, as a preview. */
  isPreview?: boolean;
}

/**
 * Notes typed here or synced from another device. Raw HTML is shown as text and
 * unsafe link addresses are dropped, so a note cannot run code in the page.
 */
const Markdown: React.FC<Props> = ({ text, isPreview = false }) => (
  <div
    className={`${styles.markdown} ${isPreview ? styles.markdownPreview : ''}`}
  >
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        // A link whose address was unsafe and dropped stays plain text.
        a: ({ href, children }) =>
          href === undefined || href === '' ?
            <span>{children}</span>
          : <a
              href={href}
              target="_blank"
              rel="noreferrer"
              // In a gift row, a click on the link must not also pick the gift.
              onClick={(event) => {
                event.stopPropagation();
              }}
            >
              {children}
            </a>,
      }}
    >
      {text}
    </ReactMarkdown>
  </div>
);

export type MarkdownProps = Props;
export default Markdown;
