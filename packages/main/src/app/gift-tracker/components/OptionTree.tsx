import Box from '@swiftpost/elysium/ui/base/Box';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import { groupByTheme } from '../features/gifts';
import type { Idea, Theme } from '../features/gifts';

/** Options and variants ticked. A variant counts only with its option. */
export interface OptionPick {
  ideaIds: string[];
  variantIds: string[];
}

interface Props {
  ideas: Idea[];
  themes: Theme[];
  value: OptionPick;
  onChange: (value: OptionPick) => void;
  /** Starts every checkbox's test id. */
  testId: string;
  /** Keeps an option's chosen variant ticked with it. */
  isChosenKept?: boolean;
}

const toggle = (list: string[], ids: string[], isOn: boolean) =>
  isOn ?
    [...new Set([...list, ...ids])]
  : list.filter((id) => !ids.includes(id));

const inputProps = (testId: string, name: string) => ({
  input: {
    'data-testid': testId,
    'data-name': name,
  } as React.InputHTMLAttributes<HTMLInputElement>,
});

/**
 * Checkboxes for a card's options: each with its variants under it, and
 * options in a theme under it as on the card.
 */
const OptionTree: React.FC<Props> = ({
  ideas,
  themes,
  value,
  onChange,
  testId,
  isChosenKept = false,
}) => {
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
              slotProps={inputProps(`${testId}-${idea.id}`, idea.title)}
              onChange={(event) => {
                onChange({
                  ...value,
                  ideaIds: toggle(
                    value.ideaIds,
                    [idea.id],
                    event.target.checked,
                  ),
                });
              }}
            />
          }
        />
        {idea.variants.map((variant) => {
          const isKept = isChosenKept && variant.id === idea.chosenVariant;
          return (
            <Box key={variant.id} sx={{ pl: 3 }}>
              <FormControlLabel
                label={variant.title}
                control={
                  <Checkbox
                    size="small"
                    // Without its option a variant is not shared.
                    checked={
                      isPicked &&
                      (isKept || value.variantIds.includes(variant.id))
                    }
                    disabled={isPicked && isKept}
                    slotProps={inputProps(
                      `${testId}-${variant.id}`,
                      variant.title,
                    )}
                    onChange={(event) => {
                      const isOn = event.target.checked;
                      // Picking a variant of a left-out option brings the
                      // option along with just that variant.
                      const siblings =
                        isOn && !isPicked ?
                          idea.variants.map(({ id }) => id)
                        : [];
                      onChange({
                        ideaIds: toggle(value.ideaIds, [idea.id], true),
                        variantIds: toggle(
                          toggle(value.variantIds, siblings, false),
                          [variant.id],
                          isOn,
                        ),
                      });
                    }}
                  />
                }
              />
            </Box>
          );
        })}
      </Box>
    );
  };

  return groupByTheme(ideas, themes).map(({ theme, ideas: inGroup }) => {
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
              slotProps={inputProps(`${testId}-theme-${theme.id}`, theme.name)}
              onChange={(event) => {
                const isOn = event.target.checked;
                const variantIds = inGroup.flatMap(({ variants }) =>
                  variants.map(({ id }) => id),
                );
                onChange({
                  ideaIds: toggle(value.ideaIds, ids, isOn),
                  // A theme picked whole brings every variant along.
                  variantIds:
                    isOn ?
                      toggle(value.variantIds, variantIds, true)
                    : value.variantIds,
                });
              }}
            />
          }
        />
        {inGroup.map(renderIdea)}
      </Box>
    );
  });
};

export type OptionTreeProps = Props;
export default OptionTree;
