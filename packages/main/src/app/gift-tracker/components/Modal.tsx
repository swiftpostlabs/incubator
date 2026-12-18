import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useEffect, useId, useRef } from 'react';
import { useTranslations } from 'next-intl';
import styles from '../GiftTracker.module.css';

interface Props {
  title: string;
  description?: string;
  /** The buttons, in one row at the bottom. */
  actions?: React.ReactNode;
  /** Opens at the side of the screen, with a close button at the top. */
  isSidebar?: boolean;
  onClose: () => void;
  children?: React.ReactNode;
}

/**
 * Mount it to open it. Escape and a click outside close it. Opening focuses the
 * first control, or one marked with `data-autofocus`.
 */
const Modal: React.FC<Props> = ({
  title,
  description,
  actions,
  isSidebar = false,
  onClose,
  children,
}) => {
  const t = useTranslations('giftTracker');
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => {
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={`${styles.modal} ${isSidebar ? styles.sidebar : ''}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The dialog itself is only hit outside its content: the backdrop.
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={styles.modalContent}>
        <div id={titleId} className={styles.modalTitle}>
          {title}
        </div>
        {isSidebar && (
          <button
            type="button"
            className={styles.sidebarClose}
            aria-label={t('close')}
            onClick={onClose}
          >
            <CloseRoundedIcon fontSize="inherit" />
          </button>
        )}
        {description !== undefined && (
          <p className={styles.modalDescription}>{description}</p>
        )}
        {children}
        {actions !== undefined && (
          <div className={styles.modalActions}>{actions}</div>
        )}
      </div>
    </dialog>
  );
};

export type ModalProps = Props;
export default Modal;
