import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import type { Recipient, SharePick } from '../../features/gifts';

type Picked = Pick<SharePick, 'cardIds' | 'ideaIds'>;

/** Whole cards, with every option. */
export const pickCards = (cards: Recipient[]): Picked => ({
  cardIds: cards.map(({ id }) => id),
  ideaIds: cards.flatMap(({ ideas }) => ideas.map(({ id }) => id)),
});

interface Props {
  /** The person's cards, one a year. */
  cards: Recipient[];
  value: Picked;
  onChange: (value: Picked) => void;
}

const inputProps = (testId: string, name?: string) => ({
  input: {
    'data-testid': testId,
    'data-name': name,
  } as React.InputHTMLAttributes<HTMLInputElement>,
});

/**
 * A tree of checkboxes for what goes into a link: the person whole, a year's
 * card, or single options. A card goes along with any of its options.
 */
const SharePicker: React.FC<Props> = ({ cards, value, onChange }) => {
  const t = useTranslations('giftTracker.share');
  const all = pickCards(cards);
  const count = value.cardIds.length + value.ideaIds.length;
  const isAll = count === all.cardIds.length + all.ideaIds.length;

  const without = (card: Recipient): Picked => ({
    cardIds: value.cardIds.filter((id) => id !== card.id),
    ideaIds: value.ideaIds.filter(
      (id) => !card.ideas.some((idea) => idea.id === id),
    ),
  });

  const setIdeas = (card: Recipient, ideaIds: string[], isCardIn: boolean) => {
    const rest = without(card);
    onChange({
      cardIds: isCardIn ? [...rest.cardIds, card.id] : rest.cardIds,
      ideaIds: [...rest.ideaIds, ...ideaIds],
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
      }}
    >
      {cards.length > 1 && (
        <FormControlLabel
          label={t('pickAll', { count: cards.length })}
          control={
            <Checkbox
              size="small"
              checked={isAll}
              indeterminate={count > 0 && !isAll}
              slotProps={inputProps('share-pick-all')}
              onChange={() => {
                onChange(isAll ? { cardIds: [], ideaIds: [] } : all);
              }}
            />
          }
        />
      )}
      {cards.map((card) => {
        const picked = card.ideas
          .map(({ id }) => id)
          .filter((id) => value.ideaIds.includes(id));
        const isIn = value.cardIds.includes(card.id);
        const isWhole = isIn && picked.length === card.ideas.length;
        return (
          <Box key={card.id} sx={{ pl: cards.length > 1 ? 3 : 0 }}>
            <FormControlLabel
              label={t('pickCard', {
                year: String(card.year),
                count: card.ideas.length,
              })}
              control={
                <Checkbox
                  size="small"
                  checked={isWhole}
                  indeterminate={isIn && !isWhole}
                  slotProps={inputProps('share-pick-card', String(card.year))}
                  onChange={() => {
                    setIdeas(
                      card,
                      isWhole ? [] : card.ideas.map(({ id }) => id),
                      !isWhole,
                    );
                  }}
                />
              }
            />
            {card.ideas.map((idea) => (
              <Box key={idea.id} sx={{ pl: 3 }}>
                <FormControlLabel
                  label={idea.title}
                  sx={{ overflowWrap: 'anywhere' }}
                  control={
                    <Checkbox
                      size="small"
                      checked={picked.includes(idea.id)}
                      slotProps={inputProps('share-pick-idea', idea.title)}
                      onChange={(event) => {
                        const ideaIds =
                          event.target.checked ?
                            [...picked, idea.id]
                          : picked.filter((id) => id !== idea.id);
                        setIdeas(card, ideaIds, ideaIds.length > 0);
                      }}
                    />
                  }
                />
              </Box>
            ))}
          </Box>
        );
      })}
    </Box>
  );
};

export type SharePickerProps = Props;
export default SharePicker;
