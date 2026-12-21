import Box from '@swiftpost/elysium/ui/base/Box';
import InputBase from '@swiftpost/elysium/ui/base/InputBase';
import type { SxProps } from '@swiftpost/elysium/ui/types';
import { spreadSx } from '@swiftpost/elysium/utils/styles/sxProps';

interface Props {
  value: string;
  /** Called only when the text changed. */
  onSave: (value: string) => void;
  /** Called after every edit ends, with the text it ended with. */
  onClose?: (value: string, nextFocus: Element | null) => void;
  /** Called on every keystroke, with the text so far. */
  onInput?: (text: string) => void;
  isEditing: boolean;
  onEditingChange: (isEditing: boolean) => void;
  /** Names the field for screen readers, both shown and while editing. */
  label: string;
  /** For the field while editing; the text shown gets `-text`. */
  testId: string;
  isMultiline?: boolean;
  inputMode?: 'text' | 'decimal' | 'numeric' | 'url';
  maxLength?: number;
  /** Shows the text on one line, cut with "…"; the edit shows it whole. */
  isClamped?: boolean;
  /** Starts the edit with the text selected, so typing replaces it. */
  isSelectedOnEdit?: boolean;
  placeholder?: string;
  /** What to show instead of the plain value, such as rendered Markdown. */
  children?: React.ReactNode;
  sx?: SxProps;
}

/**
 * Text that turns into a field when tapped, like a task in a to-do list.
 * Enter or leaving the field saves; Escape puts the text back. In a
 * multi-line field Enter starts a new line, so Ctrl or Cmd + Enter saves.
 */
const InlineText: React.FC<Props> = ({
  value,
  onSave,
  onClose,
  onInput,
  isEditing,
  onEditingChange,
  label,
  testId,
  isMultiline = false,
  inputMode = 'text',
  isSelectedOnEdit = false,
  maxLength,
  isClamped = false,
  placeholder,
  children,
  sx,
}) => {
  const finish = (text: string, nextFocus: Element | null) => {
    // A single-line text still wraps while edited, so a pasted line break
    // is all that can put one in it.
    const trimmed = (
      isMultiline ? text : text.replace(/\s*\n\s*/g, ' ')).trim();
    if (trimmed !== value) {
      onSave(trimmed);
    }
    onEditingChange(false);
    onClose?.(trimmed, nextFocus);
  };

  if (isEditing) {
    return (
      <InputBase
        autoFocus
        fullWidth
        // Always a wrapping field, so a long title keeps its lines while edited.
        multiline
        defaultValue={value}
        placeholder={placeholder}
        onFocus={(event) => {
          const { length } = event.target.value;
          if (isSelectedOnEdit) {
            event.target.select();
            return;
          }
          // The cursor goes to the end, ready to add to the text.
          event.target.setSelectionRange(length, length);
        }}
        onChange={(event) => {
          onInput?.(event.target.value);
        }}
        onBlur={(event) => {
          finish(event.target.value, event.relatedTarget);
        }}
        onKeyDown={(event) => {
          const target = event.target as HTMLInputElement;
          if (event.key === 'Escape') {
            event.preventDefault();
            target.value = value;
            onEditingChange(false);
            onClose?.(value, null);
            return;
          }
          if (
            event.key === 'Enter' &&
            (!isMultiline || event.ctrlKey || event.metaKey)
          ) {
            event.preventDefault();
            target.blur();
          }
        }}
        slotProps={{
          input: {
            'aria-label': label,
            'data-testid': testId,
            inputMode,
            maxLength,
          } as React.InputHTMLAttributes<HTMLInputElement>,
        }}
        sx={[
          // The filled style of the form fields: a tint and an underline.
          // The gift theme sets these variables; see cssVariables in theme.ts.
          {
            font: 'inherit',
            color: 'inherit',
            px: 0.5,
            mx: -0.5,
            borderRadius: '4px 4px 0 0',
            bgcolor: 'var(--gift-palette-FilledInput-bg)',
            boxShadow: 'inset 0 -2px 0 var(--gift-palette-primary-light)',
            '& .MuiInputBase-input': { p: 0 },
          },
          ...spreadSx(sx),
        ]}
      />
    );
  }

  return (
    <Box
      component="span"
      role="button"
      tabIndex={0}
      aria-label={label}
      data-testid={`${testId}-text`}
      title={isClamped ? value : undefined}
      onClick={(event) => {
        // A link in the text opens, rather than starting an edit.
        if ((event.target as HTMLElement).closest('a') === null) {
          onEditingChange(true);
        }
      }}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && event.key === 'Enter') {
          event.preventDefault();
          onEditingChange(true);
        }
      }}
      sx={[
        {
          cursor: 'text',
          borderRadius: '4px',
          overflowWrap: 'anywhere',
          '&:hover': { bgcolor: 'action.hover' },
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.light',
          },
        },
        isClamped && {
          display: 'block',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        },
        ...spreadSx(sx),
      ]}
    >
      {children ?? (value === '' ? placeholder : value)}
    </Box>
  );
};

export type InlineTextProps = Props;
export default InlineText;
