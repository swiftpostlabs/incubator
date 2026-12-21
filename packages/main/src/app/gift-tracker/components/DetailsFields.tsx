import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import type { SxProps } from '@swiftpost/elysium/ui/types';
import { createId } from '../features/gifts';
import type { IdeaLink } from '../features/gifts';

/** Fields the details dialogs share: of an option, and of a saved gift. */

interface AutoFieldProps {
  value: string;
  /** Called when an edit ends with a different, valid text. */
  onSave: (text: string) => void;
  /** Called whenever an edit ends, with the text as typed. */
  onEnd?: (text: string) => void;
  /** Text that fails this is put back to `value` instead of saved. */
  isValid?: (text: string) => boolean;
  label: string;
  testId: string;
  isMultiline?: boolean;
  inputMode?: 'decimal' | 'numeric' | 'url';
  maxLength?: number;
  placeholder?: string;
  helperText?: string;
  isDisabled?: boolean;
  isAutoFocused?: boolean;
  sx?: SxProps;
}

/**
 * A text field that saves itself when the edit ends: on leaving it, or on
 * Enter in a single line. It is keyed by its value, so a change that
 * arrives from elsewhere shows at once.
 */
export const AutoField: React.FC<AutoFieldProps> = ({
  value,
  onSave,
  onEnd,
  isValid,
  label,
  testId,
  isMultiline = false,
  inputMode,
  maxLength,
  placeholder,
  helperText,
  isDisabled = false,
  isAutoFocused = false,
  sx,
}) => (
  <TextField
    key={value}
    defaultValue={value}
    label={label}
    placeholder={placeholder}
    helperText={helperText}
    disabled={isDisabled}
    autoFocus={isAutoFocused}
    // Always wrapping, so a long text shows whole; Enter still saves a
    // single-line one.
    multiline
    minRows={isMultiline ? 3 : undefined}
    size="small"
    fullWidth
    sx={sx}
    slotProps={{
      htmlInput: { 'data-testid': testId, inputMode, maxLength },
      inputLabel: { shrink: true },
    }}
    onBlur={(event) => {
      // A pasted line break is all that can put one in a single line.
      const text =
        isMultiline ?
          event.target.value
        : event.target.value.replace(/\s*\n\s*/g, ' ');
      onEnd?.(text);
      if (text === value) {
        return;
      }
      if (isValid !== undefined && !isValid(text)) {
        event.target.value = value;
        return;
      }
      onSave(text);
    }}
    onKeyDown={(event) => {
      if (event.key === 'Enter' && !isMultiline) {
        event.preventDefault();
        (event.target as HTMLElement).blur();
      }
    }}
  />
);

interface LinkListProps {
  links: IdeaLink[];
  onChange: (links: IdeaLink[]) => void;
}

/** Each link saves itself; emptying its address removes it. */
export const LinkList: React.FC<LinkListProps> = ({ links, onChange }) => {
  const t = useTranslations('giftTracker');
  const [isAdding, setIsAdding] = useState(false);

  const update = (id: string, changes: Partial<IdeaLink>) => {
    onChange(
      links.map((link) => (link.id === id ? { ...link, ...changes } : link)),
    );
  };

  const remove = (id: string) => {
    onChange(links.filter((link) => link.id !== id));
  };

  return (
    <Stack spacing={1}>
      {links.map((link) => (
        <Box
          key={link.id}
          data-testid="link-row"
          sx={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto',
            gap: 1,
            alignItems: 'center',
          }}
        >
          <AutoField
            value={link.url}
            onSave={(text) => {
              const url = text.trim();
              if (url === '') {
                remove(link.id);
              } else {
                update(link.id, { url });
              }
            }}
            label={t('details.linkUrl')}
            testId="link-url"
            inputMode="url"
          />
          <IconButton
            size="small"
            data-testid="link-remove"
            aria-label={t('details.removeLink')}
            title={t('details.removeLink')}
            onClick={() => {
              remove(link.id);
            }}
          >
            <DeleteOutlineRoundedIcon fontSize="small" />
          </IconButton>
        </Box>
      ))}
      {/* With no links yet, the field is there already; + adds more. */}
      {isAdding || links.length === 0 ?
        <AutoField
          value=""
          onSave={() => undefined}
          onEnd={(text) => {
            const url = text.trim();
            if (url !== '') {
              onChange([...links, { id: createId(), label: '', url }]);
            }
            setIsAdding(false);
          }}
          label={t('details.linkUrl')}
          testId="link-new"
          inputMode="url"
          isAutoFocused={isAdding}
        />
      : <Button
          size="small"
          data-testid="link-add"
          startIcon={<AddRoundedIcon />}
          onClick={() => {
            setIsAdding(true);
          }}
          sx={{ alignSelf: 'flex-start' }}
        >
          {t('details.addLink')}
        </Button>
      }
    </Stack>
  );
};

interface SectionProps {
  title: string;
  hint?: string;
  children: React.ReactNode;
}

export const Section: React.FC<SectionProps> = ({ title, hint, children }) => (
  <Stack component="section" spacing={1}>
    <Text variant="subtitle2" component="h3" sx={{ fontWeight: 700 }}>
      {title}
    </Text>
    {hint !== undefined && (
      <Text
        variant="body2"
        sx={{ color: 'text.secondary', mt: '0 !important' }}
      >
        {hint}
      </Text>
    )}
    {children}
  </Stack>
);
