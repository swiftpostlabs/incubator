import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import type { Recipient } from '../features/gifts';

interface Props {
  people: Recipient[];
  selected: string[];
  emptyMessage: string;
  onToggle: (recipientId: string) => void;
}

/** Ticks people from the current list. */
const PeopleChecklist: React.FC<Props> = ({
  people,
  selected,
  emptyMessage,
  onToggle,
}) => {
  if (people.length === 0) {
    return <Text sx={{ color: 'text.secondary' }}>{emptyMessage}</Text>;
  }
  return (
    <Stack sx={{ maxHeight: '50vh', overflowY: 'auto' }}>
      {people.map((recipient) => (
        <FormControlLabel
          key={recipient.id}
          label={recipient.name}
          control={
            <Checkbox
              checked={selected.includes(recipient.id)}
              onChange={() => {
                onToggle(recipient.id);
              }}
              slotProps={{
                input: {
                  'data-testid': 'people-option',
                } as React.InputHTMLAttributes<HTMLInputElement>,
              }}
            />
          }
          sx={{ mr: 0, overflowWrap: 'anywhere' }}
        />
      ))}
    </Stack>
  );
};

export const toggleId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];

export type PeopleChecklistProps = Props;
export default PeopleChecklist;
