import Dialog from '@swiftpost/elysium/ui/base/Dialog';
import DialogActions from '@swiftpost/elysium/ui/base/DialogActions';
import DialogContent from '@swiftpost/elysium/ui/base/DialogContent';
import DialogContentText from '@swiftpost/elysium/ui/base/DialogContentText';
import DialogTitle from '@swiftpost/elysium/ui/base/DialogTitle';

interface Props {
  title: string;
  description?: string;
  /** The buttons, in one row at the bottom. */
  actions?: React.ReactNode;
  onClose: () => void;
  children?: React.ReactNode;
}

/** An MUI dialog with a title, text, content and buttons. Mount it to open it. */
const Modal: React.FC<Props> = ({
  title,
  description,
  actions,
  onClose,
  children,
}) => (
  <Dialog
    open
    onClose={onClose}
    fullWidth
    maxWidth="sm"
    // Locking the scroll removes the scrollbar and shifts the page.
    disableScrollLock
  >
    <DialogTitle>{title}</DialogTitle>
    {(description !== undefined || children !== undefined) && (
      <DialogContent>
        {description !== undefined && (
          <DialogContentText sx={{ mb: children === undefined ? 0 : 2 }}>
            {description}
          </DialogContentText>
        )}
        {children}
      </DialogContent>
    )}
    {actions !== undefined && (
      <DialogActions disableSpacing sx={{ flexWrap: 'wrap', gap: 1 }}>
        {actions}
      </DialogActions>
    )}
  </Dialog>
);

export type ModalProps = Props;
export default Modal;
