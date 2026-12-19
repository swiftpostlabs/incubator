import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Dialog from '@swiftpost/elysium/ui/base/Dialog';
import DialogContent from '@swiftpost/elysium/ui/base/DialogContent';
import DialogTitle from '@swiftpost/elysium/ui/base/DialogTitle';
import Divider from '@swiftpost/elysium/ui/base/Divider';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import { CURRENCY, buildAiPrompt, parseAiOptions } from '../../features/gifts';
import type { IdeaDraft, Recipient } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import { useGiftTracker } from '../../GiftTrackerContext';

const promptKinds = ['data', 'compare', 'format'] as const;
type PromptKind = (typeof promptKinds)[number];

interface Props {
  recipient: Recipient;
  onAdd: (drafts: IdeaDraft[]) => void;
  onClose: () => void;
}

/**
 * Prompts to copy into any AI chat, and a field for its answer: the options
 * found in it are listed, and added only when asked.
 */
const AiPromptsDialog: React.FC<Props> = ({ recipient, onAdd, onClose }) => {
  const t = useTranslations('giftTracker.ai');
  const tRoot = useTranslations('giftTracker');
  const { notify, runUndoable } = useGiftTracker();
  const [answer, setAnswer] = useState('');
  // null until the answer is read; then what it held, maybe nothing.
  const [found, setFound] = useState<IdeaDraft[] | null>(null);
  const { name, targetBudget } = recipient;

  const getPrompt = (kind: PromptKind) => {
    const labels = { format: t('formatLabel'), data: t('dataLabel') };
    const budget = targetBudget > 0 ? formatMoney(targetBudget) : 'none';
    const intro = {
      data: t('promptData', { name }),
      compare: t('promptCompare', { name, budget }),
      format: t('promptFormat', { name }),
    }[kind];
    // The format prompt is for new information, so it leaves the card out.
    return buildAiPrompt(
      intro,
      labels,
      kind === 'format' ? undefined : recipient,
    );
  };

  const copy = (kind: PromptKind) => {
    navigator.clipboard.writeText(getPrompt(kind)).then(
      () => {
        notify(t('copied'));
      },
      () => {
        notify(t('copyFailed'));
      },
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{ paper: { 'data-testid': 'ai-dialog' } as object }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', pr: 1 }}>
        <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
          {t('title', { name })}
        </Box>
        <IconButton
          data-testid="ai-close"
          aria-label={tRoot('close')}
          title={tRoot('close')}
          onClick={onClose}
        >
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Text variant="body2" sx={{ color: 'text.secondary' }}>
            {t('help')}
          </Text>
          {promptKinds.map((kind) => (
            <Stack
              key={kind}
              direction="row"
              spacing={1.5}
              sx={{ alignItems: 'center' }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Text sx={{ fontWeight: 600 }}>{t(kind)}</Text>
                <Text variant="body2" sx={{ color: 'text.secondary' }}>
                  {t(`${kind}Text`)}
                </Text>
              </Box>
              <Button
                variant="outlined"
                size="small"
                data-testid={`ai-copy-${kind}`}
                startIcon={<ContentCopyRoundedIcon />}
                aria-label={`${t('copy')}: ${t(kind)}`}
                onClick={() => {
                  copy(kind);
                }}
                sx={{ flexShrink: 0 }}
              >
                {t('copy')}
              </Button>
            </Stack>
          ))}
          <Divider />
          <TextField
            label={t('paste')}
            multiline
            minRows={3}
            maxRows={10}
            value={answer}
            onChange={(event) => {
              setAnswer(event.target.value);
              setFound(null);
            }}
            slotProps={{ htmlInput: { 'data-testid': 'ai-answer' } }}
          />
          {found === null ?
            <Button
              variant="outlined"
              data-testid="ai-read"
              disabled={answer.trim() === ''}
              onClick={() => {
                setFound(parseAiOptions(answer));
              }}
              sx={{ alignSelf: 'flex-start' }}
            >
              {t('check')}
            </Button>
          : found.length === 0 ?
            <Text
              role="alert"
              data-testid="ai-none"
              variant="body2"
              sx={{ color: 'error.light' }}
            >
              {t('none')}
            </Text>
          : <Stack spacing={1} data-testid="ai-found">
              <Text sx={{ fontWeight: 600 }}>
                {t('found', { count: found.length })}
              </Text>
              <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                {found.map((draft, index) => (
                  <li key={index}>
                    {draft.title}
                    {' · '}
                    {draft.price > 0 ?
                      formatMoney(draft.price)
                    : tRoot('idea.noPrice', { currency: CURRENCY })}
                  </li>
                ))}
              </Box>
              <Button
                variant="contained"
                data-testid="ai-add"
                onClick={() => {
                  // Several options at once: one tap takes them all back.
                  runUndoable(t('added', { count: found.length }), () => {
                    onAdd(found);
                  });
                  onClose();
                }}
                sx={{ alignSelf: 'flex-start' }}
              >
                {t('add', { count: found.length })}
              </Button>
            </Stack>
          }
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export type AiPromptsDialogProps = Props;
export default AiPromptsDialog;
