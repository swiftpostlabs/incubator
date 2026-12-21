import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import Dialog from '@swiftpost/elysium/ui/base/Dialog';
import DialogContent from '@swiftpost/elysium/ui/base/DialogContent';
import DialogTitle from '@swiftpost/elysium/ui/base/DialogTitle';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import Link from '@swiftpost/elysium/ui/Link';
import useMediaQuery from '@swiftpost/elysium/ui/useMediaQuery';
import { useTheme } from '@swiftpost/elysium/ui/useTheme';
import { CATEGORIES, categoryKeys, createId } from '../../features/gifts';
import type {
  CategoryKey,
  Item,
  ItemVariant,
  PoolItem,
} from '../../features/gifts';
import { useGiftTracker } from '../../GiftTrackerContext';
import { routes } from '../../routes';
import { DeliveryAddForm } from '../dashboard/DeliveryEditor';
import { AutoField, LinkList, Section } from '../DetailsFields';
import { formatMoney } from '../formatMoney';

/** The theme picker's entry that asks for a new theme's name. */
const NEW_THEME = '\u0000new';

interface Props {
  pooled: PoolItem;
  onClose: () => void;
}

/**
 * A saved gift's own details, each field saving itself: what every card that
 * has it shows. What a card adds for its person (price, status, picks) stays
 * on the card, which the list at the end opens.
 */
const ItemDetailsDialog: React.FC<Props> = ({ pooled, onClose }) => {
  const t = useTranslations('giftTracker');
  const { actions, data, ask, runUndoable } = useGiftTracker();
  const [isAddingVariant, setIsAddingVariant] = useState(false);
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const { item, uses } = pooled;

  const update = (changes: Partial<Omit<Item, 'id'>>) => {
    actions.updateItem(item.id, changes);
  };

  const updateVariant = (variantId: string, changes: Partial<ItemVariant>) => {
    update({
      variants: item.variants.map((variant) =>
        variant.id === variantId ? { ...variant, ...changes } : variant,
      ),
    });
  };

  /** Cards that chose this variant: they go back to the gift itself. */
  const countChosen = (variantId: string) =>
    data.recipients.filter(({ ideas }) =>
      ideas.some(
        (idea) => idea.itemId === item.id && idea.chosenVariant === variantId,
      ),
    ).length;

  const addVariant = (text: string) => {
    const title = text.trim();
    if (title === '') {
      return;
    }
    update({
      variants: [
        ...item.variants,
        {
          id: createId(),
          title,
          listPrice: 0,
          category: item.category,
          isResearched: false,
          links: [],
          notes: '',
          deliveries: [],
        },
      ],
    });
  };

  /**
   * Cards that chose it keep the price they show, without a variant chosen;
   * Undo brings it back with each card's pick.
   */
  const removeVariant = (variantId: string, title: string) => {
    runUndoable(t('items.details.variantRemoved', { title }), () => {
      update({
        variants: item.variants.filter(({ id }) => id !== variantId),
      });
    });
  };

  const close = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    onClose();
  };

  return (
    <Dialog
      open
      onClose={close}
      fullScreen={isPhone}
      fullWidth
      maxWidth="sm"
      slotProps={{ paper: { 'data-testid': 'item-details' } as object }}
    >
      <DialogTitle
        sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1 }}
      >
        <Box
          component="span"
          role="img"
          aria-label={t(`categories.${item.category}`)}
        >
          {CATEGORIES[item.category].icon}
        </Box>
        <Box
          component="span"
          sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
        >
          {item.title}
        </Box>
        <IconButton
          data-testid="item-details-close"
          aria-label={t('close')}
          title={t('close')}
          onClick={close}
        >
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={2}>
          <Text
            variant="body2"
            color="text.secondary"
            data-testid="item-details-shared"
          >
            {uses.length === 0 ?
              t('items.details.unused')
            : t('items.details.shared', { count: uses.length })}
          </Text>
          <AutoField
            value={item.title}
            onSave={(text) => {
              update({ title: text.trim() });
            }}
            isValid={(text) => text.trim() !== ''}
            label={t('form.name')}
            testId="item-details-title"
          />
          <TextField
            select
            size="small"
            label={t('form.category')}
            value={item.category}
            onChange={(event) => {
              update({ category: event.target.value as CategoryKey });
            }}
            slotProps={{
              select: { native: true },
              htmlInput: { 'data-testid': 'item-details-category' },
              inputLabel: { shrink: true },
            }}
          >
            {categoryKeys.map((key) => (
              <option key={key} value={key}>
                {CATEGORIES[key].icon} {t(`categories.${key}`)}
              </option>
            ))}
          </TextField>
          <TextField
            select
            label={t('details.theme')}
            helperText={t('details.themeHint')}
            value={item.themeId}
            onChange={(event) => {
              const { value } = event.target;
              if (value !== NEW_THEME) {
                update({ themeId: value });
                return;
              }
              void (async () => {
                const name = await ask({
                  message: t('details.newThemePrompt'),
                  input: { label: t('theme.nameLabel') },
                });
                if (name) {
                  actions.setItemTheme(item.id, name);
                }
              })();
            }}
            slotProps={{
              select: { native: true },
              htmlInput: { 'data-testid': 'item-details-theme' },
              inputLabel: { shrink: true },
            }}
          >
            <option value="">{t('details.noTheme')}</option>
            {[...data.themes]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            <option value={NEW_THEME}>{t('details.newTheme')}</option>
          </TextField>
          <FormControlLabel
            control={
              <Checkbox
                checked={item.isResearched}
                onChange={() => {
                  update({ isResearched: !item.isResearched });
                }}
                slotProps={{
                  input: {
                    'data-testid': 'item-details-researched',
                  } as React.InputHTMLAttributes<HTMLInputElement>,
                }}
              />
            }
            label={t('items.details.researched')}
          />
          <AutoField
            value={item.notes}
            onSave={(notes) => {
              update({ notes: notes.trim() });
            }}
            label={t('details.itemNotes')}
            helperText={t('details.notesHint')}
            testId="item-details-notes"
            isMultiline
          />
          <Section title={t('details.links')}>
            <LinkList
              links={item.links}
              onChange={(links) => {
                update({ links });
              }}
            />
          </Section>
          <Section
            title={t('delivery.title')}
            hint={t('items.details.deliveriesHint')}
          >
            {item.deliveries.map((delivery) => (
              <Box
                key={delivery.id}
                data-testid="item-delivery"
                data-name={delivery.label}
                sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}
              >
                <Text
                  variant="body2"
                  sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
                >
                  {delivery.label} ·{' '}
                  {delivery.amount > 0 ?
                    formatMoney(delivery.amount)
                  : t('delivery.free')}
                </Text>
                <IconButton
                  size="small"
                  aria-label={t('delivery.remove', { label: delivery.label })}
                  data-testid="item-delivery-remove"
                  onClick={() => {
                    // Cards that picked it keep the cost, as on a card.
                    update({
                      deliveries: item.deliveries.filter(
                        ({ id }) => id !== delivery.id,
                      ),
                    });
                  }}
                >
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </Box>
            ))}
            <DeliveryAddForm
              onAdd={(label, amount) => {
                update({
                  deliveries: [
                    ...item.deliveries,
                    { id: createId(), label: label.trim(), amount },
                  ],
                });
              }}
            />
          </Section>
          <Section
            title={t('details.variants')}
            hint={t('items.details.variantsHint')}
          >
            {item.variants.map((variant) => {
              const chosenOn = countChosen(variant.id);
              return (
                <Stack
                  key={variant.id}
                  spacing={1}
                  data-testid="item-variant"
                  data-name={variant.title}
                  sx={{
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2,
                    p: 1.5,
                  }}
                >
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) auto',
                      gap: 1,
                      alignItems: 'center',
                    }}
                  >
                    <AutoField
                      value={variant.title}
                      onSave={(text) => {
                        updateVariant(variant.id, { title: text.trim() });
                      }}
                      isValid={(text) => text.trim() !== ''}
                      label={t('details.variantTitle')}
                      testId="item-variant-title"
                    />
                    <IconButton
                      size="small"
                      data-testid="item-variant-remove"
                      aria-label={t('details.removeVariant')}
                      title={t('details.removeVariant')}
                      onClick={() => {
                        removeVariant(variant.id, variant.title);
                      }}
                    >
                      <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                  </Box>
                  {chosenOn > 0 && (
                    <Text
                      variant="caption"
                      color="text.secondary"
                      data-testid="item-variant-chosen"
                    >
                      {t('items.details.variantChosen', { count: chosenOn })}
                    </Text>
                  )}
                  <AutoField
                    value={variant.notes}
                    onSave={(notes) => {
                      updateVariant(variant.id, { notes: notes.trim() });
                    }}
                    label={t('items.details.variantNotes')}
                    testId="item-variant-notes"
                    isMultiline
                  />
                </Stack>
              );
            })}
            {isAddingVariant ?
              <AutoField
                value=""
                onSave={() => undefined}
                onEnd={(text) => {
                  addVariant(text);
                  setIsAddingVariant(false);
                }}
                label={t('details.variantTitle')}
                testId="item-variant-new"
                isAutoFocused
              />
            : <Button
                size="small"
                data-testid="item-variant-add"
                startIcon={<AddRoundedIcon />}
                onClick={() => {
                  setIsAddingVariant(true);
                }}
                sx={{ alignSelf: 'flex-start' }}
              >
                {t('details.addVariant')}
              </Button>
            }
          </Section>
          {uses.length > 0 && (
            <Section title={t('items.details.uses')}>
              <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.5 }}>
                {uses.map((use) => (
                  <li key={use.ideaId}>
                    <Link
                      href={`${routes.dashboard}?gift=${encodeURIComponent(use.ideaId)}`}
                      data-testid="item-details-use"
                    >
                      {t('items.use', { name: use.name, year: use.year })}
                    </Link>
                    {use.isSelected && (
                      <CheckRoundedIcon
                        fontSize="inherit"
                        aria-label={t('items.ticked')}
                        sx={{ verticalAlign: 'middle', color: 'success.light' }}
                      />
                    )}
                  </li>
                ))}
              </Stack>
            </Section>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export type ItemDetailsDialogProps = Props;
export default ItemDetailsDialog;
