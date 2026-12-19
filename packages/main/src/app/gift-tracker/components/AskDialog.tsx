import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@swiftpost/elysium/ui/base/Button';
import Dialog from '@swiftpost/elysium/ui/base/Dialog';
import DialogActions from '@swiftpost/elysium/ui/base/DialogActions';
import DialogContent from '@swiftpost/elysium/ui/base/DialogContent';
import DialogContentText from '@swiftpost/elysium/ui/base/DialogContentText';
import DialogTitle from '@swiftpost/elysium/ui/base/DialogTitle';
import TextField from '@swiftpost/elysium/ui/base/TextField';

export interface AskOptions {
  message: string;
  title?: string;
  /** The confirming button's words; "OK" when left out. */
  confirmLabel?: string;
  /** For what cannot be taken back lightly, such as deleting. */
  isDanger?: boolean;
  /** Without it, only "Cancel" and the confirm button: a yes or no. */
  input?: {
    label: string;
    defaultValue?: string;
    inputMode?: 'text' | 'numeric' | 'url';
    /** An error to show, or null when the text can be used. */
    validate?: (text: string) => string | null;
  };
  /** Only one button: a message to read, not a question. */
  isNotice?: boolean;
}

interface Request {
  options: AskOptions;
  /** The text typed, '' for a confirmed question, null when cancelled. */
  resolve: (answer: string | null) => void;
}

interface DialogProps {
  options: AskOptions;
  onAnswer: (answer: string | null) => void;
}

const AskDialogView: React.FC<DialogProps> = ({ options, onAnswer }) => {
  const t = useTranslations('giftTracker');
  const { message, title, confirmLabel, isDanger, input, isNotice } = options;
  const [text, setText] = useState(input?.defaultValue ?? '');
  const [error, setError] = useState<string | null>(null);

  const confirm = () => {
    if (input === undefined) {
      onAnswer('');
      return;
    }
    const trimmed = text.trim();
    const problem = input.validate?.(trimmed) ?? null;
    if (problem !== null) {
      setError(problem);
      return;
    }
    onAnswer(trimmed);
  };

  return (
    <Dialog
      open
      onClose={() => {
        onAnswer(null);
      }}
      fullWidth
      maxWidth="xs"
      // Locking the scroll removes the scrollbar and shifts the page.
      disableScrollLock
      slotProps={{ paper: { 'data-testid': 'ask-dialog' } as object }}
    >
      {title !== undefined && <DialogTitle>{title}</DialogTitle>}
      <DialogContent>
        <DialogContentText
          data-testid="ask-message"
          sx={{ whiteSpace: 'pre-line' }}
        >
          {message}
        </DialogContentText>
        {input !== undefined && (
          <TextField
            autoFocus
            fullWidth
            label={input.label}
            value={text}
            error={error !== null}
            helperText={error ?? undefined}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
            onFocus={(event) => {
              event.target.select();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                confirm();
              }
            }}
            slotProps={{
              htmlInput: {
                'data-testid': 'ask-input',
                inputMode: input.inputMode ?? 'text',
              },
            }}
            sx={{ mt: 2 }}
          />
        )}
      </DialogContent>
      <DialogActions>
        {!isNotice && (
          <Button
            data-testid="ask-cancel"
            onClick={() => {
              onAnswer(null);
            }}
          >
            {t('cancel')}
          </Button>
        )}
        <Button
          data-testid="ask-confirm"
          variant="contained"
          color={isDanger ? 'error' : 'primary'}
          // A question without typing is answered from the keyboard too.
          autoFocus={input === undefined}
          onClick={confirm}
        >
          {confirmLabel ?? t('ok')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/**
 * MUI dialogs in place of the browser's confirm, prompt and alert: `ask`
 * opens one and resolves with the answer. Render `dialog` once, in the shell.
 */
export const useAskDialog = () => {
  const [request, setRequest] = useState<Request | null>(null);

  const ask = useCallback(
    (options: AskOptions) =>
      new Promise<string | null>((resolve) => {
        setRequest({ options, resolve });
      }),
    [],
  );

  const dialog =
    request === null ? null : (
      <AskDialogView
        options={request.options}
        onAnswer={(answer) => {
          setRequest(null);
          request.resolve(answer);
        }}
      />
    );

  return { ask, dialog };
};
