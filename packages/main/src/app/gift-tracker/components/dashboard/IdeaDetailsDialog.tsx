import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import RadioButtonCheckedRoundedIcon from '@mui/icons-material/RadioButtonCheckedRounded';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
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
import Slider from '@swiftpost/elysium/ui/base/Slider';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import type { SxProps } from '@swiftpost/elysium/ui/types';
import useMediaQuery from '@swiftpost/elysium/ui/useMediaQuery';
import { useTheme } from '@swiftpost/elysium/ui/useTheme';
import {
  CATEGORIES,
  CURRENCY,
  VARIANT_TITLE_MAX,
  categoryKeys,
  byLikelihood,
  countLinks,
  createId,
  createVariant,
  getAssignees,
  rejectionReasonKeys,
} from '../../features/gifts';
import type {
  CategoryKey,
  Idea,
  IdeaLink,
  RejectionReasonKey,
  Variant,
} from '../../features/gifts';
import { useGiftTracker } from '../../GiftTrackerContext';
import { LabelPicker } from '../Labels';
import DeliveryEditor from './DeliveryEditor';
import { parsePrice } from '../parsePrice';

const priceText = (price: number) => (price === 0 ? '' : String(price));

/** An empty price means none: 0. */
const isPrice = (text: string) =>
  text.trim() === '' || parsePrice(text) !== null;

interface AutoFieldProps {
  value: string;
  /** Called when an edit ends with a different, valid text. */
  onSave: (text: string) => void;
  /** Called whenever an edit ends, with the text as typed. */
  onEnd?: (text: string) => void;
  /** Text that fails this is put back to `value` instead of saved. */
  isValid?: (text: string) => boolean;
  label: string;
  testId: string;
  isMultiline?: boolean;
  inputMode?: 'decimal' | 'numeric' | 'url';
  maxLength?: number;
  placeholder?: string;
  helperText?: string;
  isDisabled?: boolean;
  isAutoFocused?: boolean;
  sx?: SxProps;
}

/**
 * A text field that saves itself when the edit ends: on leaving it, or on
 * Enter in a single line. It is keyed by its value, so a change that
 * arrives from elsewhere shows at once.
 */
const AutoField: React.FC<AutoFieldProps> = ({
  value,
  onSave,
  onEnd,
  isValid,
  label,
  testId,
  isMultiline = false,
  inputMode,
  maxLength,
  placeholder,
  helperText,
  isDisabled = false,
  isAutoFocused = false,
  sx,
}) => (
  <TextField
    key={value}
    defaultValue={value}
    label={label}
    placeholder={placeholder}
    helperText={helperText}
    disabled={isDisabled}
    autoFocus={isAutoFocused}
    // Always wrapping, so a long text shows whole; Enter still saves a
    // single-line one.
    multiline
    minRows={isMultiline ? 3 : undefined}
    size="small"
    fullWidth
    sx={sx}
    slotProps={{
      htmlInput: { 'data-testid': testId, inputMode, maxLength },
      inputLabel: { shrink: true },
    }}
    onBlur={(event) => {
      // A pasted line break is all that can put one in a single line.
      const text =
        isMultiline ?
          event.target.value
        : event.target.value.replace(/\s*\n\s*/g, ' ');
      onEnd?.(text);
      if (text === value) {
        return;
      }
      if (isValid !== undefined && !isValid(text)) {
        event.target.value = value;
        return;
      }
      onSave(text);
    }}
    onKeyDown={(event) => {
      if (event.key === 'Enter' && !isMultiline) {
        event.preventDefault();
        (event.target as HTMLElement).blur();
      }
    }}
  />
);

interface LinkListProps {
  links: IdeaLink[];
  onChange: (links: IdeaLink[]) => void;
}

/** Each link saves itself; emptying its address removes it. */
const LinkList: React.FC<LinkListProps> = ({ links, onChange }) => {
  const t = useTranslations('giftTracker');
  const [isAdding, setIsAdding] = useState(false);

  const update = (id: string, changes: Partial<IdeaLink>) => {
    onChange(
      links.map((link) => (link.id === id ? { ...link, ...changes } : link)),
    );
  };

  const remove = (id: string) => {
    onChange(links.filter((link) => link.id !== id));
  };

  return (
    <Stack spacing={1}>
      {links.map((link) => (
        <Box
          key={link.id}
          data-testid="link-row"
          sx={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto',
            gap: 1,
            alignItems: 'center',
          }}
        >
          <AutoField
            value={link.url}
            onSave={(text) => {
              const url = text.trim();
              if (url === '') {
                remove(link.id);
              } else {
                update(link.id, { url });
              }
            }}
            label={t('details.linkUrl')}
            testId="link-url"
            inputMode="url"
          />
          <IconButton
            size="small"
            data-testid="link-remove"
            aria-label={t('details.removeLink')}
            title={t('details.removeLink')}
            onClick={() => {
              remove(link.id);
            }}
          >
            <DeleteOutlineRoundedIcon fontSize="small" />
          </IconButton>
        </Box>
      ))}
      {/* With no links yet, the field is there already; + adds more. */}
      {isAdding || links.length === 0 ?
        <AutoField
          value=""
          onSave={() => undefined}
          onEnd={(text) => {
            const url = text.trim();
            if (url !== '') {
              onChange([...links, { id: createId(), label: '', url }]);
            }
            setIsAdding(false);
          }}
          label={t('details.linkUrl')}
          testId="link-new"
          inputMode="url"
          isAutoFocused={isAdding}
        />
      : <Button
          size="small"
          data-testid="link-add"
          startIcon={<AddRoundedIcon />}
          onClick={() => {
            setIsAdding(true);
          }}
          sx={{ alignSelf: 'flex-start' }}
        >
          {t('details.addLink')}
        </Button>
      }
    </Stack>
  );
};

interface SectionProps {
  title: string;
  hint?: string;
  children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({ title, hint, children }) => (
  <Stack component="section" spacing={1}>
    <Text variant="subtitle2" component="h3" sx={{ fontWeight: 700 }}>
      {title}
    </Text>
    {hint !== undefined && (
      <Text
        variant="body2"
        sx={{ color: 'text.secondary', mt: '0 !important' }}
      >
        {hint}
      </Text>
    )}
    {children}
  </Stack>
);

interface ScoreSliderProps {
  value: number;
  min: number;
  label: string;
  valueText: string;
  testId: string;
  onSave: (value: number) => void;
}

/** Shows the value while dragging and saves once, when it is let go. */
const ScoreSlider: React.FC<ScoreSliderProps> = ({
  value,
  min,
  label,
  valueText,
  testId,
  onSave,
}) => {
  const [dragged, setDragged] = useState<number | null>(null);
  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.85rem',
          color: 'text.secondary',
        }}
      >
        <span>{label}</span>
        <span>{valueText}</span>
      </Box>
      <Slider
        data-testid={testId}
        size="small"
        min={min}
        max={10}
        step={1}
        value={dragged ?? value}
        aria-label={label}
        onChange={(_event, next) => {
          setDragged(next);
        }}
        onChangeCommitted={(_event, next) => {
          setDragged(null);
          if (next !== value) {
            onSave(next);
          }
        }}
      />
    </Box>
  );
};

type Outcome = Pick<
  Idea,
  'rejectionReason' | 'appreciation' | 'boughtDate' | 'deliveryDate'
>;

interface OutcomeFieldsProps {
  values: Outcome;
  onChange: (changes: Partial<Outcome>) => void;
  /** `details` for the option's own fields, `variant-field` for a variant's. */
  testIdPrefix: string;
}

/** What happened to an option or a variant: ruled out, enjoyed, bought, given. */
const OutcomeFields: React.FC<OutcomeFieldsProps> = ({
  values,
  onChange,
  testIdPrefix,
}) => {
  const t = useTranslations('giftTracker');
  return (
    <Stack spacing={2}>
      <TextField
        select
        size="small"
        label={t('form.status')}
        value={values.rejectionReason}
        onChange={(event) => {
          onChange({
            rejectionReason: event.target.value as RejectionReasonKey,
          });
        }}
        slotProps={{
          select: { native: true },
          htmlInput: { 'data-testid': `${testIdPrefix}-status` },
          inputLabel: { shrink: true },
        }}
      >
        {rejectionReasonKeys.map((key) => (
          <option key={key} value={key}>
            {t(`reasons.${key || 'active'}`)}
          </option>
        ))}
      </TextField>
      <ScoreSlider
        value={values.appreciation}
        min={0}
        label={t('form.score')}
        valueText={
          values.appreciation > 0 ?
            `${values.appreciation}/10`
          : t('notAvailable')
        }
        testId={`${testIdPrefix}-score`}
        onSave={(appreciation) => {
          onChange({ appreciation });
        }}
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 1,
        }}
      >
        {/* Bought first, then given: the order they happen in. */}
        <TextField
          type="date"
          size="small"
          label={t('form.boughtOn')}
          value={values.boughtDate}
          onChange={(event) => {
            onChange({ boughtDate: event.target.value });
          }}
          slotProps={{
            htmlInput: { 'data-testid': `${testIdPrefix}-bought-date` },
            inputLabel: { shrink: true },
          }}
        />
        <TextField
          type="date"
          size="small"
          label={t('form.givenOn')}
          value={values.deliveryDate}
          onChange={(event) => {
            onChange({ deliveryDate: event.target.value });
          }}
          slotProps={{
            htmlInput: { 'data-testid': `${testIdPrefix}-given-date` },
            inputLabel: { shrink: true },
          }}
        />
      </Box>
    </Stack>
  );
};

interface AssigneeChecksProps {
  assignees: Idea['assignees'];
  members: string[];
  onChange: (assignees: Idea['assignees']) => void;
  testId: string;
}

/** Who of a group it is for; nobody ticked means the same as everybody. */
const AssigneeChecks: React.FC<AssigneeChecksProps> = ({
  assignees,
  members,
  onChange,
  testId,
}) => {
  const ticked = getAssignees({ assignees }, members);
  const toggle = (name: string) => {
    const next =
      ticked.includes(name) ?
        ticked.filter((other) => other !== name)
      : [...ticked, name];
    onChange(
      next.length === 0 || next.length === members.length ?
        null
      : members.filter((member) => next.includes(member)),
    );
  };
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2 }}>
      {members.map((member) => (
        <FormControlLabel
          key={member}
          label={member}
          control={
            <Checkbox
              size="small"
              checked={ticked.includes(member)}
              onChange={() => {
                toggle(member);
              }}
              slotProps={{
                input: {
                  'data-testid': testId,
                  'data-name': member,
                } as object,
              }}
            />
          }
        />
      ))}
    </Box>
  );
};

interface VariantFieldsProps {
  variant: Variant;
  members: string[];
  onChange: (changes: Partial<Variant>) => void;
}

/**
 * A variant's own quantity, likelihood, category and what happened to it,
 * folded away until asked for. On the chosen variant they are the option's.
 */
const VariantFields: React.FC<VariantFieldsProps> = ({
  variant,
  members,
  onChange,
}) => {
  const t = useTranslations('giftTracker');
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Stack spacing={2}>
      <Button
        size="small"
        color="inherit"
        data-testid="variant-more"
        aria-expanded={isOpen}
        startIcon={
          isOpen ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />
        }
        onClick={() => {
          setIsOpen(!isOpen);
        }}
        sx={{ alignSelf: 'flex-start', color: 'text.secondary' }}
      >
        {t(isOpen ? 'details.variantLess' : 'details.variantMore')}
      </Button>
      {isOpen && (
        <Stack spacing={2} data-testid="variant-fields">
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)',
              gap: 1,
            }}
          >
            <AutoField
              value={String(variant.qty)}
              onSave={(text) => {
                onChange({ qty: parseInt(text, 10) });
              }}
              isValid={(text) => parseInt(text, 10) >= 1}
              label={t('form.qty')}
              testId="variant-field-qty"
              inputMode="numeric"
            />
            <TextField
              select
              size="small"
              label={t('form.category')}
              value={variant.category}
              onChange={(event) => {
                onChange({ category: event.target.value as CategoryKey });
              }}
              slotProps={{
                select: { native: true },
                htmlInput: { 'data-testid': 'variant-field-category' },
                inputLabel: { shrink: true },
              }}
            >
              {categoryKeys.map((key) => (
                <option key={key} value={key}>
                  {CATEGORIES[key].icon} {t(`categories.${key}`)}
                </option>
              ))}
            </TextField>
          </Box>
          <ScoreSlider
            value={variant.likelihood}
            min={1}
            label={t('form.likelihood')}
            valueText={`${variant.likelihood}/10`}
            testId="variant-field-likelihood"
            onSave={(likelihood) => {
              onChange({ likelihood });
            }}
          />
          <OutcomeFields
            values={variant}
            onChange={onChange}
            testIdPrefix="variant-field"
          />
          {members.length > 1 && (
            <AssigneeChecks
              assignees={variant.assignees}
              members={members}
              onChange={(assignees) => {
                onChange({ assignees });
              }}
              testId="variant-field-assignee"
            />
          )}
        </Stack>
      )}
    </Stack>
  );
};

/** The picker's entry that asks for a new theme's name. */
const NEW_THEME = '\u0000new';

interface Props {
  recipientId: string;
  idea: Idea;
  members: string[];
  onClose: () => void;
}

/**
 * Everything about one gift, each field saving itself. Mount it to open it;
 * it shows the live idea, so edits made elsewhere appear at once.
 */
const IdeaDetailsDialog: React.FC<Props> = ({
  recipientId,
  idea,
  members,
  onClose,
}) => {
  const t = useTranslations('giftTracker');
  const { actions, data, ask } = useGiftTracker();
  const theme = useTheme();
  // Other cards showing the same item see its shared fields change too.
  const otherCards = (countLinks(data).get(idea.itemId) ?? 1) - 1;
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const [isAddingVariant, setIsAddingVariant] = useState(false);
  const chosen = idea.variants.find(({ id }) => id === idea.chosenVariant);

  const update = (changes: Partial<Idea>) => {
    actions.updateIdea(recipientId, idea.id, changes);
  };

  const updateVariant = (variantId: string, changes: Partial<Variant>) => {
    update({
      variants: idea.variants.map((variant) =>
        variant.id === variantId ? { ...variant, ...changes } : variant,
      ),
    });
  };

  const removeVariant = (variantId: string) => {
    update({
      variants: idea.variants.filter(({ id }) => id !== variantId),
      chosenVariant: idea.chosenVariant === variantId ? '' : idea.chosenVariant,
    });
  };

  /**
   * The same item at another shop: a copy right after it, without the
   * links, since the shop's link is what differs.
   */
  const duplicateVariant = (variant: Variant) => {
    const index = idea.variants.indexOf(variant);
    update({
      variants: [
        ...idea.variants.slice(0, index + 1),
        // A similar item: what happened to this one is not copied.
        createVariant(variant, {
          title: variant.title,
          price: variant.price,
          notes: variant.notes,
        }),
        ...idea.variants.slice(index + 1),
      ],
    });
  };

  // The field being typed in saves when it loses the focus, so it must lose
  // it before the dialog goes.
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
      slotProps={{ paper: { 'data-testid': 'details-dialog' } as object }}
    >
      <DialogTitle
        sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1 }}
      >
        <Box
          component="span"
          role="img"
          aria-label={t(`categories.${idea.category}`)}
        >
          {CATEGORIES[idea.category].icon}
        </Box>
        <Box
          component="span"
          sx={{
            flex: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {idea.title}
        </Box>
        <IconButton
          data-testid="details-close"
          aria-label={t('close')}
          title={t('close')}
          onClick={close}
        >
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {/* The add form's order first, then what only the details hold. */}
        <Stack spacing={2}>
          {otherCards > 0 && (
            <Text
              variant="body2"
              color="text.secondary"
              data-testid="details-shared"
            >
              {t('details.sharedWith', { count: otherCards })}
            </Text>
          )}
          <AutoField
            value={idea.title}
            onSave={(text) => {
              update({ title: text.trim() });
            }}
            isValid={(text) => text.trim() !== ''}
            label={t('form.name')}
            testId="details-title"
          />
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)',
              gap: 1,
            }}
          >
            <AutoField
              value={priceText(idea.price)}
              onSave={(text) => {
                update({ price: parsePrice(text) ?? 0 });
              }}
              isValid={isPrice}
              label={t('form.unitPrice', { currency: CURRENCY })}
              testId="details-price"
              placeholder={t('notAvailable')}
              inputMode="decimal"
              isDisabled={chosen !== undefined}
              helperText={
                chosen === undefined ? undefined : (
                  t('details.priceFromVariant', { title: chosen.title })
                )
              }
            />
            <AutoField
              value={String(idea.qty)}
              onSave={(text) => {
                update({ qty: parseInt(text, 10) });
              }}
              isValid={(text) => parseInt(text, 10) >= 1}
              label={t('form.qty')}
              testId="details-qty"
              inputMode="numeric"
            />
          </Box>
          <DeliveryEditor idea={idea} onChange={update} />
          <ScoreSlider
            value={idea.likelihood}
            min={1}
            label={t('form.likelihood')}
            valueText={`${idea.likelihood}/10`}
            testId="details-likelihood"
            onSave={(likelihood) => {
              update({ likelihood });
            }}
          />
          <TextField
            select
            size="small"
            label={t('form.category')}
            value={idea.category}
            onChange={(event) => {
              update({ category: event.target.value as CategoryKey });
            }}
            slotProps={{
              select: { native: true },
              htmlInput: { 'data-testid': 'details-category' },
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
            value={idea.themeId}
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
                  actions.setIdeaTheme(recipientId, idea.id, name);
                }
              })();
            }}
            slotProps={{
              select: { native: true },
              htmlInput: { 'data-testid': 'details-theme' },
              inputLabel: { shrink: true },
            }}
          >
            <option value="">{t('details.noTheme')}</option>
            {[...data.themes]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.name}
                </option>
              ))}
            <option value={NEW_THEME}>{t('details.newTheme')}</option>
          </TextField>
          <Box>
            <Text variant="body2" sx={{ color: 'text.secondary', mb: 0.75 }}>
              {t('labels.title')}
            </Text>
            <LabelPicker
              labels={idea.labels}
              onChange={(labels) => {
                update({ labels });
              }}
            />
          </Box>
          <AutoField
            value={idea.notes}
            onSave={(notes) => {
              update({ notes: notes.trim() });
            }}
            label={t('details.itemNotes')}
            helperText={t('details.notesHint')}
            testId="details-notes"
            isMultiline
          />
          <AutoField
            value={idea.personNotes}
            onSave={(personNotes) => {
              update({ personNotes: personNotes.trim() });
            }}
            label={t('details.personNotes')}
            helperText={t('details.personNotesHint')}
            testId="details-person-notes"
            isMultiline
          />
          <Section title={t('details.links')}>
            <LinkList
              links={idea.links}
              onChange={(links) => {
                update({ links });
              }}
            />
          </Section>
          <Section
            title={t('details.variants')}
            hint={t('details.variantsHelp')}
          >
            {byLikelihood(idea.variants).map((variant) => {
              const isChosen = variant.id === idea.chosenVariant;
              return (
                <Stack
                  key={variant.id}
                  data-testid="variant-card"
                  data-name={variant.title}
                  data-status={isChosen ? 'chosen' : 'open'}
                  spacing={1.5}
                  // Grouped by a line at its side, as in the add form.
                  sx={{
                    pl: 1,
                    borderLeft: '2px solid',
                    borderColor: isChosen ? 'success.main' : 'divider',
                  }}
                >
                  <Box
                    sx={{
                      display: 'grid',
                      // The name gets the whole line; the price goes below it.
                      gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                      gap: 1,
                      alignItems: 'center',
                    }}
                  >
                    <Checkbox
                      checked={isChosen}
                      color="success"
                      icon={<RadioButtonUncheckedRoundedIcon />}
                      checkedIcon={<RadioButtonCheckedRoundedIcon />}
                      onChange={() => {
                        update({ chosenVariant: isChosen ? '' : variant.id });
                      }}
                      slotProps={{
                        input: {
                          'data-testid': 'variant-choose',
                          'aria-label': t('idea.chooseVariant', {
                            title: variant.title,
                          }),
                        } as object,
                      }}
                      sx={{ p: 0.5 }}
                    />
                    <AutoField
                      value={variant.title}
                      onSave={(text) => {
                        const title = text.trim();
                        if (title === '') {
                          removeVariant(variant.id);
                        } else {
                          updateVariant(variant.id, { title });
                        }
                      }}
                      label={t('details.variantTitle')}
                      testId="variant-title"
                      maxLength={VARIANT_TITLE_MAX}
                    />
                    <AutoField
                      value={priceText(variant.price)}
                      onSave={(text) => {
                        updateVariant(variant.id, {
                          price: parsePrice(text) ?? 0,
                        });
                      }}
                      isValid={isPrice}
                      label={t('details.variantPrice', { currency: CURRENCY })}
                      testId="variant-price"
                      placeholder={t('notAvailable')}
                      inputMode="decimal"
                      sx={{ gridColumn: 2, gridRow: 2, maxWidth: 160 }}
                    />
                    <IconButton
                      size="small"
                      data-testid="variant-remove"
                      aria-label={t('details.removeVariant')}
                      title={t('details.removeVariant')}
                      sx={{ gridColumn: 3, gridRow: 1 }}
                      onClick={() => {
                        removeVariant(variant.id);
                      }}
                    >
                      <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                  </Box>
                  <AutoField
                    value={variant.notes}
                    onSave={(notes) => {
                      updateVariant(variant.id, { notes: notes.trim() });
                    }}
                    label={t('details.notes')}
                    testId="variant-notes"
                    isMultiline
                  />
                  <LinkList
                    links={variant.links}
                    onChange={(links) => {
                      updateVariant(variant.id, { links });
                    }}
                  />
                  <VariantFields
                    variant={variant}
                    members={members}
                    onChange={(changes) => {
                      updateVariant(variant.id, changes);
                    }}
                  />
                  <Button
                    size="small"
                    color="inherit"
                    data-testid="variant-duplicate"
                    startIcon={<ContentCopyOutlinedIcon />}
                    onClick={() => {
                      duplicateVariant(variant);
                    }}
                    sx={{ alignSelf: 'flex-start', color: 'text.secondary' }}
                  >
                    {t('details.duplicateVariant')}
                  </Button>
                </Stack>
              );
            })}
            {/* The first variant's field is there already; + adds more. */}
            {isAddingVariant || idea.variants.length === 0 ?
              <AutoField
                value=""
                onSave={() => undefined}
                onEnd={(text) => {
                  const title = text.trim();
                  if (title !== '') {
                    update({
                      variants: [
                        ...idea.variants,
                        createVariant(idea, { title }),
                      ],
                    });
                  }
                  setIsAddingVariant(false);
                }}
                label={t('details.variantTitle')}
                testId="variant-new"
                maxLength={VARIANT_TITLE_MAX}
                isAutoFocused={isAddingVariant}
              />
            : <Button
                size="small"
                data-testid="variant-add"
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
          <Section title={t('details.more')}>
            <OutcomeFields
              values={idea}
              onChange={update}
              testIdPrefix="details"
            />
          </Section>
          {members.length > 1 && (
            <Section title={t('form.forWhom')}>
              <AssigneeChecks
                assignees={idea.assignees}
                members={members}
                onChange={(assignees) => {
                  update({ assignees });
                }}
                testId="details-assignee"
              />
            </Section>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export type IdeaDetailsDialogProps = Props;
export default IdeaDetailsDialog;
