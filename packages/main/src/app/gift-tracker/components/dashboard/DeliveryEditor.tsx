import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import Radio from '@swiftpost/elysium/ui/base/Radio';
import RadioGroup from '@swiftpost/elysium/ui/base/RadioGroup';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import {
  addDelivery,
  getDeliveries,
  pickDelivery,
  removeDelivery,
} from '../../features/gifts';
import type { Idea } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import { parsePrice } from '../parsePrice';

/** The value of the choice that picks no listed delivery. */
const NONE = '';
/** The value of the choice that keeps a cost whose way is off the list. */
const KEPT = '\u0000kept';

interface Props {
  idea: Idea;
  onChange: (changes: Partial<Idea>) => void;
}

const testIdProps = (testId: string, name?: string) => ({
  input: {
    'data-testid': testId,
    'data-name': name,
  } as React.InputHTMLAttributes<HTMLInputElement>,
});

interface AddFormProps {
  onAdd: (label: string, amount: number) => void;
}

/** Names a way to get a gift and its cost; an empty cost is free. */
export const DeliveryAddForm: React.FC<AddFormProps> = ({ onAdd }) => {
  const t = useTranslations('giftTracker.delivery');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const parsedAmount = amount.trim() === '' ? 0 : parsePrice(amount);
  const canAdd = label.trim() !== '' && parsedAmount !== null;

  const add = () => {
    if (!canAdd) {
      return;
    }
    onAdd(label, parsedAmount);
    setLabel('');
    setAmount('');
  };

  return (
    <Box
      component="form"
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
      sx={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 96px auto',
        gap: 1,
        alignItems: 'start',
        mt: 0.5,
      }}
    >
      <TextField
        size="small"
        label={t('label')}
        placeholder={t('labelPlaceholder')}
        value={label}
        onChange={(event) => {
          setLabel(event.target.value);
        }}
        slotProps={{ htmlInput: { 'data-testid': 'delivery-label' } }}
      />
      <TextField
        size="small"
        label={t('amount')}
        value={amount}
        error={parsedAmount === null}
        onChange={(event) => {
          setAmount(event.target.value);
        }}
        slotProps={{
          htmlInput: {
            'data-testid': 'delivery-amount',
            inputMode: 'decimal',
          },
        }}
      />
      <Button
        type="submit"
        size="small"
        startIcon={<AddRoundedIcon />}
        disabled={!canAdd}
        data-testid="delivery-add"
        sx={{ mt: 0.5 }}
      >
        {t('add')}
      </Button>
    </Box>
  );
};

/**
 * Ways to get the gift, such as shipping or pickup, and which one this card
 * picks. The list is the gift's, for every card; the pick and its cost are
 * this card's, and the cost counts once on top of the price.
 */
const DeliveryEditor: React.FC<Props> = ({ idea, onChange }) => {
  const t = useTranslations('giftTracker.delivery');
  const deliveries = getDeliveries(idea);
  const isPicked = deliveries.some(({ id }) => id === idea.deliveryId);
  // A cost kept from a way since taken off the list, until None clears it.
  const isKept = !isPicked && idea.deliveryCost > 0;

  const add = (label: string, amount: number) => {
    const changes = addDelivery(idea, label, amount);
    // The first way listed is the one used, until another is picked.
    const added = [
      ...(changes.deliveries ?? []),
      ...(changes.variants ?? []).flatMap((variant) => variant.deliveries),
    ].at(-1);
    onChange(
      deliveries.length === 0 && added && !isPicked ?
        { ...changes, deliveryId: added.id, deliveryCost: added.amount }
      : changes,
    );
  };

  return (
    <Box data-testid="details-delivery">
      <Text variant="body2" sx={{ color: 'text.secondary' }}>
        {t('title')}
      </Text>
      <Text variant="caption" sx={{ color: 'text.secondary' }}>
        {t('hint')}
      </Text>
      <RadioGroup
        value={
          isPicked ? idea.deliveryId
          : isKept ?
            KEPT
          : NONE
        }
        onChange={(event) => {
          if (event.target.value !== KEPT) {
            onChange(pickDelivery(idea, event.target.value));
          }
        }}
      >
        <FormControlLabel
          value={NONE}
          control={
            <Radio size="small" slotProps={testIdProps('delivery-none')} />
          }
          label={t('none')}
        />
        {isKept && (
          <FormControlLabel
            value={KEPT}
            control={
              <Radio size="small" slotProps={testIdProps('delivery-kept')} />
            }
            label={t('kept', { amount: formatMoney(idea.deliveryCost) })}
          />
        )}
        {deliveries.map((delivery) => (
          <Box
            key={delivery.id}
            sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}
          >
            <FormControlLabel
              value={delivery.id}
              control={
                <Radio
                  size="small"
                  slotProps={testIdProps('delivery-pick', delivery.label)}
                />
              }
              label={`${delivery.label} · ${
                delivery.amount > 0 ? formatMoney(delivery.amount) : t('free')
              }`}
              sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
            />
            <IconButton
              size="small"
              aria-label={t('remove', { label: delivery.label })}
              data-testid="delivery-remove"
              onClick={() => {
                onChange(removeDelivery(idea, delivery.id));
              }}
            >
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          </Box>
        ))}
      </RadioGroup>
      <DeliveryAddForm onAdd={add} />
    </Box>
  );
};

export type DeliveryEditorProps = Props;
export default DeliveryEditor;
