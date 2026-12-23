import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import type { Recipient, Theme } from '../../features/gifts';
import OptionTree from '../OptionTree';
import type { OptionPick } from '../OptionTree';

export interface CardPick extends OptionPick {
  cardIds: string[];
}

/** Whole cards, with every option and variant. */
export const pickCards = (cards: Recipient[]): CardPick => {
  const ideas = cards.flatMap((card) => card.ideas);
  return {
    cardIds: cards.map(({ id }) => id),
    ideaIds: ideas.map(({ id }) => id),
    variantIds: ideas.flatMap(({ variants }) => variants.map(({ id }) => id)),
  };
};

interface Props {
  /** The person's cards, one a year. */
  cards: Recipient[];
  themes: Theme[];
  value: CardPick;
  onChange: (value: CardPick) => void;
}

const inputProps = (testId: string, name?: string) => ({
  input: {
    'data-testid': testId,
    'data-name': name,
  } as React.InputHTMLAttributes<HTMLInputElement>,
});

/**
 * A tree of checkboxes for what is shared: the person whole, a year's card, or
 * single options and variants. A card goes along with any of its options.
 */
const SharePicker: React.FC<Props> = ({ cards, themes, value, onChange }) => {
  const t = useTranslations('giftTracker.share');

  const isIn = (card: Recipient) => value.cardIds.includes(card.id);
  const isWhole = (card: Recipient) =>
    isIn(card) &&
    card.ideas.every(
      (idea) =>
        value.ideaIds.includes(idea.id) &&
        idea.variants.every(
          ({ id }) =>
            id === idea.chosenVariant || value.variantIds.includes(id),
        ),
    );
  const isAll = cards.every(isWhole);

  /** Ticks these cards whole, or takes them out. */
  const setCards = (changed: Recipient[], isOn: boolean) => {
    const whole = pickCards(changed);
    const apply = (list: string[], ids: string[]) => [
      ...list.filter((id) => !ids.includes(id)),
      ...(isOn ? ids : []),
    ];
    onChange({
      cardIds: apply(value.cardIds, whole.cardIds),
      ideaIds: apply(value.ideaIds, whole.ideaIds),
      // Left ticked, so an option ticked again comes with all of them.
      variantIds: [...new Set([...value.variantIds, ...whole.variantIds])],
    });
  };

  return (
    <Box
      role="group"
      aria-label={t('pickLabel')}
      data-testid="share-picker"
      sx={{
        border: 1,
        borderColor: 'divider',
        borderRadius: '8px',
        px: 1.5,
        py: 1,
        maxHeight: 280,
        overflowY: 'auto',
        overflowWrap: 'anywhere',
      }}
    >
      {cards.length > 1 && (
        <FormControlLabel
          label={t('pickAll', { count: cards.length })}
          control={
            <Checkbox
              size="small"
              checked={isAll}
              indeterminate={!isAll && value.cardIds.length > 0}
              slotProps={inputProps('share-pick-all')}
              onChange={() => {
                setCards(cards, !isAll);
              }}
            />
          }
        />
      )}
      {cards.map((card) => (
        <Box key={card.id} sx={{ pl: cards.length > 1 ? 3 : 0 }}>
          <FormControlLabel
            label={t('pickCard', {
              year: String(card.year),
              count: card.ideas.length,
            })}
            control={
              <Checkbox
                size="small"
                checked={isWhole(card)}
                indeterminate={isIn(card) && !isWhole(card)}
                slotProps={inputProps('share-pick-card', String(card.year))}
                onChange={() => {
                  setCards([card], !isWhole(card));
                }}
              />
            }
          />
          <OptionTree
            ideas={card.ideas}
            themes={themes}
            value={value}
            testId="share-option-pick"
            isChosenKept
            onChange={(pick) => {
              const others = value.cardIds.filter((id) => id !== card.id);
              const hasAny = card.ideas.some(({ id }) =>
                pick.ideaIds.includes(id),
              );
              onChange({
                ...pick,
                cardIds: hasAny ? [...others, card.id] : others,
              });
            }}
          />
        </Box>
      ))}
    </Box>
  );
};

export type SharePickerProps = Props;
export default SharePicker;
