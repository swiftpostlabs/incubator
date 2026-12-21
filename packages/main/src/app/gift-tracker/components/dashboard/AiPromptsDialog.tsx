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
import {
  CURRENCY,
  buildAiPrompt,
  countLinks,
  planAiChanges,
  sharedAiFields,
} from '../../features/gifts';
import type { AiPlan, Recipient, ReplacedNotes } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import { useGiftTracker } from '../../GiftTrackerContext';
import AiContextPicker, { getDefaultAiContext } from './AiContextPicker';

const promptKinds = ['data', 'compare', 'format'] as const;

/** Notes an answer rewrites: the old text struck through, then the new. */
const NotesChange: React.FC<ReplacedNotes> = ({
  title,
  before,
  after,
  isPersonal = false,
}) => {
  const t = useTranslations('giftTracker.ai');
  return (
    <Box
      data-testid="ai-notes-change"
      sx={{ mt: 0.5, fontSize: '0.8rem', whiteSpace: 'pre-wrap' }}
    >
      <Box sx={{ fontWeight: 600 }}>
        {t(isPersonal ? 'personNotesOf' : 'notesOf', { title })}
      </Box>
      <Box component="del" sx={{ display: 'block', color: 'text.secondary' }}>
        {before}
      </Box>
      <Box component="ins" sx={{ display: 'block', textDecoration: 'none' }}>
        {after}
      </Box>
    </Box>
  );
};
type PromptKind = (typeof promptKinds)[number];

interface Props {
  recipient: Recipient;
  onApply: (plan: AiPlan) => void;
  onClose: () => void;
}

/**
 * Prompts to copy into any AI chat, and a field for its answer. The prompts
 * never carry the person's name, and their notes only when ticked. What the
 * answer would add or update is listed, and applied only when asked.
 */
const AiPromptsDialog: React.FC<Props> = ({ recipient, onApply, onClose }) => {
  const t = useTranslations('giftTracker.ai');
  const tRoot = useTranslations('giftTracker');
  const { data, notify, runUndoable } = useGiftTracker();
  const linkCounts = countLinks(data);
  const ideasById = new Map(recipient.ideas.map((idea) => [idea.id, idea]));
  const [answer, setAnswer] = useState('');
  // null until the answer is read; then what it would change, maybe nothing.
  const [plan, setPlan] = useState<AiPlan | null>(null);
  const [context, setContext] = useState(() => getDefaultAiContext(recipient));
  const { name, targetBudget } = recipient;

  const getPrompt = (kind: PromptKind) => {
    const labels = { format: t('formatLabel'), data: t('dataLabel') };
    const budget = targetBudget > 0 ? formatMoney(targetBudget) : 'none';
    const intro = {
      data: t('promptData'),
      compare: t('promptCompare', { budget }),
      format: t('promptFormat'),
    }[kind];
    // The format prompt is for new information, so it leaves the card out.
    return buildAiPrompt(
      intro,
      labels,
      kind === 'format' ? undefined : recipient,
      { ...context, themes: data.themes },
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
          {/* It changes what the buttons below copy, so it comes first. */}
          <AiContextPicker
            recipient={recipient}
            themes={data.themes}
            value={context}
            onChange={setContext}
          />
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
              setPlan(null);
            }}
            slotProps={{ htmlInput: { 'data-testid': 'ai-answer' } }}
          />
          {plan === null ?
            <Button
              variant="outlined"
              data-testid="ai-read"
              disabled={answer.trim() === ''}
              onClick={() => {
                setPlan(planAiChanges(recipient, answer, data.themes));
              }}
              sx={{ alignSelf: 'flex-start' }}
            >
              {t('check')}
            </Button>
          : plan.foundCount === 0 ?
            <Text
              role="alert"
              data-testid="ai-none"
              variant="body2"
              sx={{ color: 'error.light' }}
            >
              {t('none')}
            </Text>
          : (
            plan.added.length === 0 &&
            plan.updated.length === 0 &&
            plan.about === null &&
            plan.themes.length === 0
          ) ?
            <Text data-testid="ai-no-changes" variant="body2">
              {t('noChanges')}
            </Text>
          : <Stack spacing={1} data-testid="ai-found">
              {plan.updated.length > 0 && (
                <>
                  <Text sx={{ fontWeight: 600 }}>
                    {t('updateCount', { count: plan.updated.length })}
                  </Text>
                  <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                    {plan.updated.map((update) => {
                      const itemId = ideasById.get(update.ideaId)?.itemId ?? '';
                      const otherCards = (linkCounts.get(itemId) ?? 1) - 1;
                      const isShared =
                        otherCards > 0 &&
                        update.fields.some((field) =>
                          sharedAiFields.includes(field),
                        );
                      return (
                        <li key={update.ideaId} data-testid="ai-update">
                          {update.title}
                          {update.changes.title !== undefined &&
                            ` → ${update.changes.title}`}
                          {' · '}
                          {t('updates', {
                            fields: update.fields
                              .map((field) => t(`fields.${field}`))
                              .join(', '),
                          })}
                          {isShared && (
                            <Box
                              component="span"
                              data-testid="ai-update-shared"
                              sx={{ display: 'block', color: 'warning.light' }}
                            >
                              {t('sharedChange', { count: otherCards })}
                            </Box>
                          )}
                          {update.replacedNotes.map((notes, index) => (
                            <NotesChange key={index} {...notes} />
                          ))}
                        </li>
                      );
                    })}
                  </Box>
                </>
              )}
              {plan.themes.length > 0 && (
                <Text data-testid="ai-new-themes" variant="body2">
                  {t('newThemes', {
                    names: plan.themes.map(({ name }) => name).join(', '),
                  })}
                </Text>
              )}
              {plan.about !== null && (
                <Box data-testid="ai-about">
                  <Text sx={{ fontWeight: 600 }}>{t('aboutAdded')}</Text>
                  <Text
                    variant="body2"
                    sx={{ whiteSpace: 'pre-wrap', color: 'text.secondary' }}
                  >
                    {plan.about.slice(recipient.notes.trimEnd().length).trim()}
                  </Text>
                </Box>
              )}
              {plan.added.length > 0 && (
                <>
                  <Text sx={{ fontWeight: 600 }}>
                    {t('newCount', { count: plan.added.length })}
                  </Text>
                  <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                    {plan.added.map((draft, index) => (
                      <li key={index} data-testid="ai-new">
                        {draft.title}
                        {' · '}
                        {draft.price > 0 ?
                          formatMoney(draft.price)
                        : tRoot('idea.noPrice', { currency: CURRENCY })}
                      </li>
                    ))}
                  </Box>
                </>
              )}
              <Button
                variant="contained"
                data-testid="ai-apply"
                onClick={() => {
                  // Several changes at once: one tap takes them all back.
                  runUndoable(t('applied'), () => {
                    onApply(plan);
                  });
                  onClose();
                }}
                sx={{ alignSelf: 'flex-start' }}
              >
                {t('apply')}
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
