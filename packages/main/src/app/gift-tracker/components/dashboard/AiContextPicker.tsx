import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import { groupByTheme } from '../../features/gifts';
import type { Idea, Recipient, Theme } from '../../features/gifts';

/** What the prompts share from a card. */
export interface AiContext {
  isAboutIncluded: boolean;
  ideaIds: string[];
  variantIds: string[];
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

const toggle = (list: string[], id: string, isOn: boolean) =>
  isOn ? [...new Set([...list, id])] : list.filter((other) => other !== id);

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

  const renderIdea = (idea: Idea) => {
    const isPicked = value.ideaIds.includes(idea.id);
    return (
      <Box key={idea.id} sx={{ pl: 3 }}>
        <FormControlLabel
          label={idea.title}
          control={
            <Checkbox
              size="small"
              checked={isPicked}
              slotProps={testIdProps(`ai-pick-${idea.id}`)}
              onChange={(event) => {
                onChange({
                  ...value,
                  ideaIds: toggle(value.ideaIds, idea.id, event.target.checked),
                });
              }}
            />
          }
        />
        {idea.variants.map((variant) => (
          <Box key={variant.id} sx={{ pl: 3 }}>
            <FormControlLabel
              label={variant.title}
              control={
                <Checkbox
                  size="small"
                  // Without its option a variant is not shared.
                  checked={isPicked && value.variantIds.includes(variant.id)}
                  slotProps={testIdProps(`ai-pick-${variant.id}`)}
                  onChange={(event) => {
                    const isOn = event.target.checked;
                    if (isOn && !isPicked) {
                      // Picking a variant of a left-out option brings the
                      // option along with just that variant.
                      const siblings = idea.variants.map(({ id }) => id);
                      onChange({
                        ...value,
                        ideaIds: toggle(value.ideaIds, idea.id, true),
                        variantIds: [
                          ...value.variantIds.filter(
                            (id) => !siblings.includes(id),
                          ),
                          variant.id,
                        ],
                      });
                      return;
                    }
                    onChange({
                      ...value,
                      variantIds: toggle(value.variantIds, variant.id, isOn),
                    });
                  }}
                />
              }
            />
          </Box>
        ))}
      </Box>
    );
  };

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
        {groupByTheme(ideas, themes).map(({ theme, ideas: inGroup }) => {
          if (theme === null) {
            return inGroup.map(renderIdea);
          }
          const ids = inGroup.map(({ id }) => id);
          const picked = ids.filter((id) => value.ideaIds.includes(id)).length;
          return (
            <Box key={theme.id} sx={{ pl: 3 }}>
              <FormControlLabel
                label={theme.name}
                control={
                  <Checkbox
                    size="small"
                    checked={picked === ids.length}
                    indeterminate={picked > 0 && picked < ids.length}
                    slotProps={testIdProps(`ai-pick-theme-${theme.id}`)}
                    onChange={(event) => {
                      const isOn = event.target.checked;
                      const variantIds = inGroup.flatMap(({ variants }) =>
                        variants.map(({ id }) => id),
                      );
                      onChange({
                        ...value,
                        ideaIds:
                          isOn ?
                            [...new Set([...value.ideaIds, ...ids])]
                          : value.ideaIds.filter((id) => !ids.includes(id)),
                        // A theme picked whole brings every variant along.
                        variantIds:
                          isOn ?
                            [...new Set([...value.variantIds, ...variantIds])]
                          : value.variantIds,
                      });
                    }}
                  />
                }
              />
              {inGroup.map(renderIdea)}
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
};

export type AiContextPickerProps = Props;
export default AiContextPicker;
