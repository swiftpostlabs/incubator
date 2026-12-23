import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import type { Recipient, Theme } from '../../features/gifts';
import OptionTree from '../OptionTree';
import type { OptionPick } from '../OptionTree';

/** What the prompts share from a card. */
export interface AiContext extends OptionPick {
  isAboutIncluded: boolean;
}

/** Every option and variant, and not the person's notes, which can be personal. */
export const getDefaultAiContext = (recipient: Recipient): AiContext => ({
  isAboutIncluded: false,
  ideaIds: recipient.ideas.map(({ id }) => id),
  variantIds: recipient.ideas.flatMap(({ variants }) =>
    variants.map(({ id }) => id),
  ),
});

interface Props {
  recipient: Recipient;
  themes: Theme[];
  value: AiContext;
  onChange: (value: AiContext) => void;
}

const testIdProps = (testId: string) => ({
  input: {
    'data-testid': testId,
  } as React.InputHTMLAttributes<HTMLInputElement>,
});

/**
 * A tree of checkboxes for what the prompts share: the person's notes, then
 * each option with its variants under it, and options in a theme under it as
 * on the card. A variant goes only with its option.
 */
const AiContextPicker: React.FC<Props> = ({
  recipient,
  themes,
  value,
  onChange,
}) => {
  const t = useTranslations('giftTracker.ai');
  const { ideas, notes } = recipient;
  const all = getDefaultAiContext(recipient);
  const pickedCount =
    value.ideaIds.length +
    value.variantIds.filter((id) =>
      ideas.some(
        (idea) =>
          value.ideaIds.includes(idea.id) &&
          idea.variants.some((variant) => variant.id === id),
      ),
    ).length;
  const totalCount = all.ideaIds.length + all.variantIds.length;

  if (notes === '' && ideas.length === 0) {
    return null;
  }

  return (
    <Box
      role="group"
      aria-label={t('shareLabel')}
      data-testid="ai-context"
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '8px',
        px: 1.5,
        py: 1,
        maxHeight: 280,
        overflowY: 'auto',
      }}
    >
      <Text variant="body2" sx={{ color: 'text.secondary', mb: 0.5 }}>
        {t('shareLabel')}
      </Text>
      <Stack>
        {notes !== '' && (
          <FormControlLabel
            label={t('includeAbout')}
            control={
              <Checkbox
                size="small"
                checked={value.isAboutIncluded}
                slotProps={testIdProps('ai-include-about')}
                onChange={(event) => {
                  onChange({ ...value, isAboutIncluded: event.target.checked });
                }}
              />
            }
          />
        )}
        {ideas.length > 0 && (
          <FormControlLabel
            label={t('options', { count: ideas.length })}
            control={
              <Checkbox
                size="small"
                checked={pickedCount === totalCount}
                indeterminate={pickedCount > 0 && pickedCount < totalCount}
                slotProps={testIdProps('ai-pick-all')}
                onChange={(event) => {
                  onChange(
                    event.target.checked ?
                      { ...all, isAboutIncluded: value.isAboutIncluded }
                    : { ...value, ideaIds: [], variantIds: [] },
                  );
                }}
              />
            }
          />
        )}
        <OptionTree
          ideas={ideas}
          themes={themes}
          value={value}
          testId="ai-pick"
          onChange={(pick) => {
            onChange({ ...value, ...pick });
          }}
        />
      </Stack>
    </Box>
  );
};

export type AiContextPickerProps = Props;
export default AiContextPicker;
