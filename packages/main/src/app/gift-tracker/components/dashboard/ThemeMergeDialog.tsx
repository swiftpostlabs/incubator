import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@swiftpost/elysium/ui/base/Button';
import Dialog from '@swiftpost/elysium/ui/base/Dialog';
import DialogActions from '@swiftpost/elysium/ui/base/DialogActions';
import DialogContent from '@swiftpost/elysium/ui/base/DialogContent';
import DialogTitle from '@swiftpost/elysium/ui/base/DialogTitle';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import type { Theme } from '../../features/gifts';

interface Props {
  theme: Theme;
  /** The themes it can join: every other one. */
  others: Theme[];
  onMerge: (intoId: string, name: string) => void;
  onClose: () => void;
}

/** Joins a theme to another, on every card, under the name chosen. */
const ThemeMergeDialog: React.FC<Props> = ({
  theme,
  others,
  onMerge,
  onClose,
}) => {
  const t = useTranslations('giftTracker');
  const sorted = [...others].sort((a, b) => a.name.localeCompare(b.name));
  const [intoId, setIntoId] = useState(sorted[0]?.id ?? '');
  const into = sorted.find(({ id }) => id === intoId);
  const [name, setName] = useState(into?.name ?? '');
  const trimmed = name.trim();

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t('theme.mergeTitle', { name: theme.name })}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Text variant="body2" color="text.secondary">
            {t('theme.mergeHelp')}
          </Text>
          <TextField
            select
            label={t('theme.mergeInto')}
            value={intoId}
            onChange={(event) => {
              const next = sorted.find(({ id }) => id === event.target.value);
              setIntoId(event.target.value);
              setName(next?.name ?? '');
            }}
            slotProps={{
              select: { native: true },
              htmlInput: { 'data-testid': 'theme-merge-into' },
              inputLabel: { shrink: true },
            }}
          >
            {sorted.map((other) => (
              <option key={other.id} value={other.id}>
                {other.name}
              </option>
            ))}
          </TextField>
          <TextField
            label={t('theme.mergeName')}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
            helperText={t('theme.mergeNameHint', { name: theme.name })}
            slotProps={{ htmlInput: { 'data-testid': 'theme-merge-name' } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} data-testid="theme-merge-cancel">
          {t('theme.cancel')}
        </Button>
        <Button
          variant="contained"
          disabled={into === undefined || trimmed === ''}
          onClick={() => {
            onMerge(intoId, trimmed);
          }}
          data-testid="theme-merge-confirm"
        >
          {t('theme.merge')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export type ThemeMergeDialogProps = Props;
export default ThemeMergeDialog;
