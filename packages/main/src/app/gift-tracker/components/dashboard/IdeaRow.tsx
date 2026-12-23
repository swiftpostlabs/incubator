import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import AddLinkOutlinedIcon from '@mui/icons-material/AddLinkOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import NotesOutlinedIcon from '@mui/icons-material/NotesOutlined';
import PeopleOutlineRoundedIcon from '@mui/icons-material/PeopleOutlineRounded';
import RadioButtonCheckedRoundedIcon from '@mui/icons-material/RadioButtonCheckedRounded';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import ListItemIcon from '@swiftpost/elysium/ui/base/ListItemIcon';
import ListItemText from '@swiftpost/elysium/ui/base/ListItemText';
import Menu from '@swiftpost/elysium/ui/base/Menu';
import MenuItem from '@swiftpost/elysium/ui/base/MenuItem';
import Tooltip from '@swiftpost/elysium/ui/base/Tooltip';
import { alpha } from '@swiftpost/elysium/utils/styles/color';
import {
  CATEGORIES,
  CURRENCY,
  VARIANT_TITLE_MAX,
  byLikelihood,
  createId,
  createVariant,
  getAssignees,
  getCost,
  getMainLink,
  getVariantPriceRange,
  guessCategory,
  toSafeUrl,
} from '../../features/gifts';
import type { Idea, IdeaLink, PoolItem, Variant } from '../../features/gifts';
import { giftColors } from '../../theme';
import { formatDay } from '../formatDay';
import { formatMoney } from '../formatMoney';
import InlineText from '../InlineText';
import Labels from '../Labels';
import ResearchChip from '../ResearchChip';
import Markdown from '../Markdown';
import { parsePrice } from '../parsePrice';
import StatusBadge from '../StatusBadge';
import VariantMetaLine, { parseLikelihood } from './VariantMetaLine';

/** Taps on these do their own thing rather than opening the details. */
const CONTROLS = 'a, button, input, textarea, select, label, [role="button"]';

/** A variant's links, each named by its site, to check at a glance. */
const VariantLinks: React.FC<{ links: IdeaLink[] }> = ({ links }) => {
  const safe = links.flatMap((link) => {
    const href = toSafeUrl(link.url);
    return href === null ? [] : [{ ...link, href }];
  });
  if (safe.length === 0) {
    return null;
  }
  return (
    <Box
      sx={{
        gridColumn: '2 / -1',
        display: 'flex',
        flexWrap: 'wrap',
        columnGap: 1.5,
        fontSize: '0.8rem',
      }}
    >
      {safe.map((link) => (
        <Box
          component="a"
          key={link.id}
          data-testid="variant-row-link"
          href={link.href}
          target="_blank"
          rel="noreferrer"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.25,
            minWidth: 0,
            overflowWrap: 'anywhere',
          }}
        >
          <LinkRoundedIcon fontSize="inherit" />
          {new URL(link.href).hostname.replace(/^www\./, '')}
        </Box>
      ))}
    </Box>
  );
};

interface MenuEntry {
  key: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  /** Starts an edit in the row, so it waits for the menu to close. */
  isInRow?: boolean;
  isDanger?: boolean;
}

type VariantField = 'title' | 'price' | 'link' | 'notes' | 'likely';

/** Whether the focus goes to another field of the same variant. */
const isInVariant = (element: Element | null, variantId: string) =>
  element?.closest('[data-variant-id]')?.getAttribute('data-variant-id') ===
  variantId;

/** Which text is being edited: the gift's own, or one of a variant's. */
type Editing =
  | 'title'
  | 'price'
  | 'likely'
  | 'notes'
  | 'link'
  | { variantId: string; field: VariantField }
  | null;

const isEditingVariant = (
  editing: Editing,
  variantId: string,
  field: VariantField,
) =>
  typeof editing === 'object' &&
  editing !== null &&
  editing.variantId === variantId &&
  editing.field === field;

interface Props {
  idea: Idea;
  members: string[];
  targetBudget: number;
  onToggle: () => void;
  onChange: (changes: Partial<Idea>) => void;
  /** Opens every detail of the gift, each one editable. */
  onOpenDetails: () => void;
  onDelete: () => void;
  onCopy: () => void;
  /** Opens the dialog for a link that carries this gift. */
  onShare: () => void;
  /** Makes a theme of the option, its variants options in it. */
  onMakeTheme: () => void;
  /** Other cards the gift is on: its own fields change there too. */
  otherCards?: number;
  /** Just added: the name is being typed, and leaving it empty takes it away. */
  isNew?: boolean;
  /** Called once the new option's first name edit ends. */
  onNewDone?: (title: string) => void;
  /** Saved gifts a new option's name so far may mean. */
  getSuggestions?: (text: string) => PoolItem[];
  /** The new option becomes this saved gift. */
  onPickItem?: (itemId: string) => void;
}

/**
 * One gift option, read like a subtask: the checkbox picks it, a tap on a
 * text edits that text in place, and its variants are subtasks of their own.
 */
const IdeaRow: React.FC<Props> = ({
  idea,
  members,
  targetBudget,
  onToggle,
  onChange,
  onOpenDetails,
  onDelete,
  onCopy,
  onShare,
  onMakeTheme,
  otherCards = 0,
  isNew = false,
  onNewDone,
  getSuggestions,
  onPickItem,
}) => {
  const t = useTranslations('giftTracker');
  const [editing, setEditing] = useState<Editing>(isNew ? 'title' : null);
  // The name typed so far, for suggestions while a new option is named.
  const [typed, setTyped] = useState('');
  // A picked gift replaces the option: the name field, closing as it goes,
  // must not save the name typed so far over the gift's own.
  const isPicked = useRef(false);
  useEffect(() => {
    isPicked.current = false;
  }, [idea.itemId]);
  const pickItem = (itemId: string) => {
    isPicked.current = true;
    setEditing(null);
    onPickItem?.(itemId);
  };
  const suggestions =
    isNew && editing === 'title' ? (getSuggestions?.(typed) ?? []) : [];
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  // An edit in the row waits for the menu to close: closing gives the focus
  // back to the menu button, which would end an edit started any sooner.
  const pendingAction = useRef<(() => void) | null>(null);
  // A tap that ends an edit is not a tap to open the details: the edit has
  // already ended by the time the click arrives, so this is read on press.
  const wasEditing = useRef(false);
  // A variant just added from the + gets a link field once it has a name.
  const newVariantId = useRef<string | null>(null);
  const assignees = getAssignees(idea, members);
  const isForEveryone = assignees.length === members.length;
  const cost = getCost(idea);
  const url = getMainLink(idea);
  const hasChosen = idea.variants.some(({ id }) => id === idea.chosenVariant);
  const isOverBudget = targetBudget > 0 && cost > targetBudget;

  const updateVariant = (variantId: string, changes: Partial<Variant>) => {
    onChange({
      variants: idea.variants.map((variant) =>
        variant.id === variantId ? { ...variant, ...changes } : variant,
      ),
    });
  };

  const removeVariant = (variantId: string) => {
    onChange({
      variants: idea.variants.filter(({ id }) => id !== variantId),
      chosenVariant: idea.chosenVariant === variantId ? '' : idea.chosenVariant,
    });
  };

  /**
   * When the focus leaves a variant still without a name: one with nothing
   * in it goes, one with a price or a link stays to be named.
   */
  const leaveVariant = (
    variant: Variant,
    nextFocus: Element | null,
    typed: { hasPrice?: boolean; hasLink?: boolean },
  ) => {
    if (isInVariant(nextFocus, variant.id)) {
      return;
    }
    if (newVariantId.current === variant.id) {
      newVariantId.current = null;
    }
    const isEmpty =
      variant.title === '' &&
      !(typed.hasPrice ?? variant.price > 0) &&
      !(typed.hasLink ?? false) &&
      variant.links.length === 0;
    if (isEmpty) {
      removeVariant(variant.id);
    }
  };

  const closeMenus = () => {
    setMenuAnchor(null);
  };

  const menuItems: MenuEntry[] = [
    {
      key: 'details',
      label: t('idea.details'),
      icon: <DescriptionOutlinedIcon fontSize="small" />,
      onClick: onOpenDetails,
    },
    {
      key: 'copy',
      label: t('idea.copy'),
      icon: <ContentCopyOutlinedIcon fontSize="small" />,
      onClick: onCopy,
    },
    {
      key: 'share',
      label: t('share.menu'),
      icon: <LinkRoundedIcon fontSize="small" />,
      onClick: onShare,
    },
    // Only variants can become options of their own.
    ...(idea.variants.length > 0 ?
      [
        {
          key: 'make-theme',
          label: t('theme.make'),
          icon: <AccountTreeOutlinedIcon fontSize="small" />,
          onClick: onMakeTheme,
        },
      ]
    : []),
    {
      key: 'delete',
      label: t('idea.delete'),
      icon: <DeleteOutlineRoundedIcon fontSize="small" />,
      onClick: onDelete,
      isDanger: true,
    },
  ];

  // Each opens one field in the row, without leaving the list.
  const addItems = [
    {
      key: 'add-link',
      label: t('idea.addLink'),
      icon: <AddLinkOutlinedIcon fontSize="small" />,
      onClick: () => {
        setEditing('link');
      },
    },
    {
      key: 'add-note',
      label: t('idea.addNote'),
      icon: <NotesOutlinedIcon fontSize="small" />,
      onClick: () => {
        setEditing('notes');
      },
    },
    {
      key: 'add-variant',
      label: t('idea.addVariant'),
      icon: <LayersOutlinedIcon fontSize="small" />,
      onClick: () => {
        const variant = createVariant(idea);
        onChange({ variants: [...idea.variants, variant] });
        newVariantId.current = variant.id;
        setEditing({ variantId: variant.id, field: 'title' });
      },
    },
  ];

  const renderMenu = (
    anchor: HTMLElement | null,
    items: MenuEntry[],
    testId: string,
  ) => (
    <Menu
      data-testid={testId}
      // Hiding the page's scrollbar while open would widen the page.
      disableScrollLock
      anchorEl={anchor}
      open={anchor !== null}
      onClose={closeMenus}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      slotProps={{
        transition: {
          onExited: () => {
            const action = pendingAction.current;
            pendingAction.current = null;
            action?.();
          },
        },
      }}
    >
      {items.map(({ key, label, icon, onClick, isInRow, isDanger }) => (
        <MenuItem
          key={key}
          data-testid={`idea-${key}`}
          onClick={() => {
            closeMenus();
            if (isInRow) {
              pendingAction.current = onClick;
            } else {
              onClick();
            }
          }}
          sx={isDanger ? { color: 'error.main' } : undefined}
        >
          <ListItemIcon sx={isDanger ? { color: 'inherit' } : undefined}>
            {icon}
          </ListItemIcon>
          <ListItemText>{label}</ListItemText>
        </MenuItem>
      ))}
    </Menu>
  );

  // With a chosen variant, the price is the variant's: edit it there.
  const noPrice = t('idea.noPrice', { currency: CURRENCY });
  const range = getVariantPriceRange(idea);
  // Without a price of its own, the variants' prices give an idea of it.
  const rangeText =
    range === null ? noPrice
    : range.min === range.max ? formatMoney(range.min)
    : `${formatMoney(range.min)}–${formatMoney(range.max)}`;
  const priceText =
    idea.price === 0 ?
      rangeText
      // The goods only: delivery shows on its own.
    : formatMoney(hasChosen ? idea.price : idea.price * idea.qty);
  // The number in "Likely 5/10" is the field; the words around it stay text.
  const [likelyBefore, likelyAfter] = t('idea.likely', {
    likelihood: '\u0000',
  }).split('\u0000');
  const metaItems: React.ReactNode[] = [
    <span key="price">
      {idea.qty > 1 && idea.price > 0 && `${idea.qty} × `}
      {hasChosen ?
        priceText
      : <InlineText
          value={idea.price === 0 ? '' : String(idea.price)}
          isSelectedOnEdit
          onSave={(text) => {
            // An emptied price is no price.
            const price = text === '' ? 0 : parsePrice(text);
            if (price !== null) {
              onChange({ price });
            }
          }}
          isEditing={editing === 'price'}
          onEditingChange={(isEditing) => {
            setEditing(isEditing ? 'price' : null);
          }}
          label={t('idea.editPrice', { title: idea.title })}
          testId="idea-row-price"
          inputMode="decimal"
          sx={{
            display: 'inline-block',
            width: editing === 'price' ? 64 : 'auto',
          }}
        >
          {idea.qty > 1 && idea.price > 0 ? formatMoney(idea.price) : priceText}
        </InlineText>
      }
    </span>,
    <span key="likely">
      {likelyBefore}
      <InlineText
        value={String(idea.likelihood)}
        isSelectedOnEdit
        onSave={(text) => {
          const likelihood = parseLikelihood(text);
          // Out of range or not a whole number: keep the old value.
          if (likelihood !== null) {
            onChange({ likelihood });
          }
        }}
        isEditing={editing === 'likely'}
        onEditingChange={(isEditing) => {
          setEditing(isEditing ? 'likely' : null);
        }}
        label={t('idea.editLikelihood', { title: idea.title })}
        testId="idea-row-likely"
        inputMode="numeric"
        maxLength={2}
        sx={{
          display: 'inline-block',
          width: editing === 'likely' ? 28 : 'auto',
        }}
      />
      {likelyAfter}
    </span>,
  ];
  if (idea.deliveryCost > 0) {
    const deliveryText = t('delivery.cost', {
      amount: formatMoney(idea.deliveryCost),
    });
    metaItems.push(
      <Box
        component="span"
        key="delivery"
        data-testid="idea-delivery"
        title={deliveryText}
        aria-label={deliveryText}
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}
      >
        +<LocalShippingOutlinedIcon fontSize="inherit" />
        {formatMoney(idea.deliveryCost)}
      </Box>,
    );
  }
  // 0 means not rated: nothing to show.
  if (idea.appreciation > 0) {
    metaItems.push(
      <span key="score">{t('idea.score', { score: idea.appreciation })}</span>,
    );
  }
  if (idea.deliveryDate !== '') {
    metaItems.push(
      <Box
        component="span"
        key="date"
        title={t('idea.due', { date: idea.deliveryDate })}
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}
      >
        <EventOutlinedIcon fontSize="inherit" />
        {formatDay(idea.deliveryDate)}
      </Box>,
    );
  }
  if (idea.labels.length > 0) {
    metaItems.push(<Labels key="labels" labels={idea.labels} />);
  }
  if (otherCards > 0) {
    const sharedText = t('idea.shared', { count: otherCards });
    metaItems.push(
      <Box
        component="span"
        key="shared"
        data-testid="idea-shared"
        title={sharedText}
        aria-label={sharedText}
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}
      >
        <PeopleAltOutlinedIcon fontSize="inherit" />
        {otherCards + 1}
      </Box>,
    );
  }
  metaItems.push(
    <ResearchChip
      key="researched"
      isResearched={idea.isResearched}
      onToggle={() => {
        onChange({ isResearched: !idea.isResearched });
      }}
      subject={idea.title}
      testId="idea-researched"
    />,
  );

  return (
    <Box
      data-testid="idea-row"
      data-name={idea.title}
      data-status={idea.selected ? 'selected' : 'open'}
      onPointerDownCapture={() => {
        wasEditing.current = editing !== null;
      }}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        // Clicks in the menus arrive here too, through React's tree.
        if (
          event.currentTarget.contains(target) &&
          target.closest(CONTROLS) === null &&
          !wasEditing.current
        ) {
          onOpenDetails();
        }
      }}
      sx={(theme) => ({
        position: 'relative',
        cursor: 'pointer',
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr) auto',
        alignItems: 'start',
        columnGap: 0.5,
        py: 0.75,
        pl: 0.25,
        pr: 0.25,
        borderRadius: '6px',
        border: '1px solid',
        borderColor: idea.selected ? 'success.main' : 'transparent',
        bgcolor:
          idea.selected ?
            alpha(theme.palette.success.main, 0.05)
          : 'rgba(0, 0, 0, 0.2)',
        opacity: idea.rejectionReason === '' ? 1 : 0.75,
        overflow: 'hidden',
        '& a': { color: 'success.main' },
      })}
    >
      <Checkbox
        size="small"
        checked={idea.selected}
        onChange={onToggle}
        color="success"
        slotProps={{
          input: { 'aria-label': t('idea.select', { title: idea.title }) },
        }}
        sx={{ mt: -0.5 }}
      />

      <Box sx={{ minWidth: 0 }}>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            columnGap: 0.75,
            fontWeight: 600,
            lineHeight: 1.35,
          }}
        >
          <Box
            component="span"
            role="img"
            aria-label={t(`categories.${idea.category}`)}
            title={t(`categories.${idea.category}`)}
            sx={{ fontWeight: 400 }}
          >
            {CATEGORIES[idea.category].icon}
          </Box>
          <InlineText
            value={idea.title}
            onSave={(title) => {
              if (title !== '' && !isPicked.current) {
                // A new option's category is guessed from its first name.
                onChange(
                  isNew && idea.category === 'NONE' ?
                    { title, category: guessCategory(title) }
                  : { title },
                );
              }
            }}
            isEditing={editing === 'title'}
            onEditingChange={(isEditing) => {
              setEditing(isEditing ? 'title' : null);
            }}
            onClose={(title) => {
              if (isNew && !isPicked.current) {
                onNewDone?.(title);
              }
            }}
            onInput={setTyped}
            placeholder={t('idea.namePlaceholder')}
            label={t('idea.editTitle', { title: idea.title })}
            testId="idea-row-title"
            sx={{ flex: '1 1 0', minWidth: '40%' }}
          />
          {idea.rejectionReason !== '' && (
            <StatusBadge reason={idea.rejectionReason} />
          )}
        </Box>

        {suggestions.length > 0 && (
          <Box
            role="group"
            aria-label={t('idea.suggestions')}
            data-testid="idea-suggestions"
            sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}
          >
            {suggestions.map(({ item, uses }) => (
              <Button
                key={item.id}
                size="small"
                variant="outlined"
                startIcon={<Inventory2OutlinedIcon />}
                data-testid="idea-suggestion"
                data-name={item.title}
                title={t('idea.suggestionHint', { count: uses.length })}
                // Before the name field loses focus, which would save the
                // name typed so far.
                onPointerDown={(event) => {
                  event.preventDefault();
                  pickItem(item.id);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    pickItem(item.id);
                  }
                }}
                sx={{ textTransform: 'none', maxWidth: '100%' }}
              >
                <Box
                  component="span"
                  sx={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.title}
                </Box>
              </Button>
            ))}
          </Box>
        )}

        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            columnGap: 1,
            rowGap: 0.25,
            mt: 0.25,
            color: 'text.secondary',
            fontSize: '0.8rem',
          }}
        >
          {metaItems}
          {url !== null && (
            <Box
              component="a"
              href={url}
              target="_blank"
              rel="noreferrer"
              aria-label={t('idea.openLink', { title: idea.title })}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.25,
                fontSize: '1rem',
              }}
            >
              <LinkRoundedIcon fontSize="inherit" />
              {idea.links.length > 1 && (
                <Box component="span" sx={{ fontSize: '0.75rem' }}>
                  {idea.links.length}
                </Box>
              )}
            </Box>
          )}
          {members.length > 1 &&
            (isForEveryone ?
              <Box
                component="span"
                role="img"
                aria-label={t('idea.forEveryone')}
                title={t('idea.forEveryone')}
                sx={{ display: 'inline-flex', color: giftColors.shared }}
              >
                <PeopleOutlineRoundedIcon fontSize="inherit" />
              </Box>
            : <Box component="span" sx={{ color: giftColors.individual }}>
                {assignees.join(', ')}
              </Box>)}
          {isOverBudget && (
            <Box
              component="span"
              role="img"
              aria-label={t('idea.overBudget')}
              title={t('idea.overBudget')}
              sx={{ display: 'inline-flex', color: 'warning.main' }}
            >
              <WarningAmberRoundedIcon fontSize="inherit" />
            </Box>
          )}
        </Box>

        {editing === 'link' && (
          <InlineText
            value=""
            onSave={() => undefined}
            onClose={(text) => {
              if (text !== '') {
                onChange({
                  links: [
                    ...idea.links,
                    { id: createId(), label: '', url: text },
                  ],
                });
              }
            }}
            isEditing
            onEditingChange={(isEditing) => {
              setEditing(isEditing ? 'link' : null);
            }}
            label={t('idea.addLink')}
            testId="idea-row-link"
            placeholder={t('idea.linkPlaceholder')}
            sx={{ display: 'block', mt: 0.5, fontSize: '0.85rem' }}
          />
        )}

        {(idea.notes !== '' || editing === 'notes') && (
          <InlineText
            value={idea.notes}
            onSave={(notes) => {
              onChange({ notes });
            }}
            isEditing={editing === 'notes'}
            onEditingChange={(isEditing) => {
              setEditing(isEditing ? 'notes' : null);
            }}
            label={t('idea.editNotes', { title: idea.title })}
            testId="idea-row-notes"
            isMultiline
            placeholder={t('idea.notesPlaceholder')}
            sx={{
              display: 'block',
              mt: 0.5,
              color: 'text.secondary',
              fontSize: '0.85rem',
            }}
          >
            <Markdown text={idea.notes} isPreview />
          </InlineText>
        )}

        {idea.variants.length > 0 && (
          <Box
            component="ul"
            role="list"
            sx={{ listStyle: 'none', m: 0, mt: 0.5, p: 0 }}
          >
            {byLikelihood(idea.variants).map((variant) => {
              const isChosen = variant.id === idea.chosenVariant;
              return (
                <Box
                  component="li"
                  key={variant.id}
                  data-testid="variant-row"
                  data-variant-id={variant.id}
                  data-name={variant.title}
                  data-status={isChosen ? 'chosen' : 'open'}
                  data-rejected={variant.rejectionReason !== ''}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                    alignItems: 'center',
                    columnGap: 0.5,
                    fontSize: '0.85rem',
                    color: isChosen ? 'text.primary' : 'text.secondary',
                    // Ruled out, like a rejected option, but still readable.
                    opacity: variant.rejectionReason === '' ? 1 : 0.75,
                  }}
                >
                  <Checkbox
                    size="small"
                    checked={isChosen}
                    color="success"
                    icon={<RadioButtonUncheckedRoundedIcon fontSize="small" />}
                    checkedIcon={
                      <RadioButtonCheckedRoundedIcon fontSize="small" />
                    }
                    onChange={() => {
                      onChange({ chosenVariant: isChosen ? '' : variant.id });
                    }}
                    slotProps={{
                      input: {
                        'aria-label': t('idea.chooseVariant', {
                          title: variant.title,
                        }),
                      },
                    }}
                    sx={{ p: 0.5, ml: -0.5 }}
                  />
                  <InlineText
                    value={variant.title}
                    isSelectedOnEdit
                    onSave={(title) => {
                      if (title !== '') {
                        updateVariant(variant.id, { title });
                      }
                    }}
                    onClose={(title, nextFocus) => {
                      const isNew = newVariantId.current === variant.id;
                      // Moving to its own price or link keeps it as it is.
                      if (isInVariant(nextFocus, variant.id)) {
                        return;
                      }
                      newVariantId.current = null;
                      // Emptying a variant's name removes it.
                      if (title === '') {
                        removeVariant(variant.id);
                      } else if (isNew) {
                        setEditing({ variantId: variant.id, field: 'link' });
                      }
                    }}
                    maxLength={VARIANT_TITLE_MAX}
                    isClamped
                    isEditing={isEditingVariant(editing, variant.id, 'title')}
                    onEditingChange={(isEditing) => {
                      if (isEditing) {
                        setEditing({ variantId: variant.id, field: 'title' });
                      } else {
                        setEditing(null);
                      }
                    }}
                    label={t('idea.editVariant', { title: variant.title })}
                    testId="variant-row-title"
                    placeholder={t('idea.variantPlaceholder')}
                  />
                  <InlineText
                    value={variant.price === 0 ? '' : String(variant.price)}
                    isSelectedOnEdit
                    onSave={(text) => {
                      // An emptied price is no price.
                      const price = text === '' ? 0 : parsePrice(text);
                      if (price !== null) {
                        updateVariant(variant.id, { price });
                      }
                    }}
                    onClose={(text, nextFocus) => {
                      leaveVariant(variant, nextFocus, {
                        hasPrice: text !== '',
                      });
                    }}
                    isEditing={isEditingVariant(editing, variant.id, 'price')}
                    onEditingChange={(isEditing) => {
                      if (isEditing) {
                        setEditing({ variantId: variant.id, field: 'price' });
                      } else {
                        setEditing(null);
                      }
                    }}
                    label={t('idea.editVariantPrice', {
                      title: variant.title,
                    })}
                    testId="variant-row-price"
                    inputMode="decimal"
                    sx={{ minWidth: 48, textAlign: 'right' }}
                  >
                    {variant.price === 0 ? noPrice : formatMoney(variant.price)}
                  </InlineText>
                  <VariantLinks links={variant.links} />
                  <VariantMetaLine
                    variant={variant}
                    isEditingLikely={isEditingVariant(
                      editing,
                      variant.id,
                      'likely',
                    )}
                    onEditingLikelyChange={(isEditing) => {
                      setEditing(
                        isEditing ?
                          { variantId: variant.id, field: 'likely' }
                        : null,
                      );
                    }}
                    onChange={(changes) => {
                      updateVariant(variant.id, changes);
                    }}
                  />
                  {/* A variant being added shows its link field from the start. */}
                  {(isEditingVariant(editing, variant.id, 'link') ||
                    newVariantId.current === variant.id) && (
                    <InlineText
                      value=""
                      onSave={() => undefined}
                      onClose={(url, nextFocus) => {
                        if (url !== '') {
                          updateVariant(variant.id, {
                            links: [
                              ...variant.links,
                              { id: createId(), label: '', url },
                            ],
                          });
                        }
                        leaveVariant(variant, nextFocus, {
                          hasLink: url !== '',
                        });
                      }}
                      isEditing={isEditingVariant(editing, variant.id, 'link')}
                      onEditingChange={(isEditing) => {
                        setEditing(
                          isEditing ?
                            { variantId: variant.id, field: 'link' }
                          : null,
                        );
                      }}
                      label={t('idea.addLink')}
                      testId="variant-row-link-new"
                      inputMode="url"
                      placeholder={t('idea.linkPlaceholder')}
                      sx={{ gridColumn: '2 / -1', fontSize: '0.8rem' }}
                    />
                  )}
                  {/* Added in the details; shown and edited here once there. */}
                  {(variant.notes !== '' ||
                    isEditingVariant(editing, variant.id, 'notes')) && (
                    <InlineText
                      value={variant.notes}
                      onSave={(notes) => {
                        updateVariant(variant.id, { notes });
                      }}
                      isEditing={isEditingVariant(editing, variant.id, 'notes')}
                      onEditingChange={(isEditing) => {
                        setEditing(
                          isEditing ?
                            { variantId: variant.id, field: 'notes' }
                          : null,
                        );
                      }}
                      label={t('idea.editVariantNotes', {
                        title: variant.title,
                      })}
                      testId="variant-row-notes"
                      isMultiline
                      sx={{
                        gridColumn: '2 / -1',
                        display: 'block',
                        fontSize: '0.8rem',
                        color: 'text.secondary',
                      }}
                    >
                      <Markdown text={variant.notes} isPreview />
                    </InlineText>
                  )}
                </Box>
              );
            })}
          </Box>
        )}
      </Box>

      <Box
        sx={{
          alignSelf: 'stretch',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          alignItems: 'center',
          mt: -0.25,
          mb: -0.5,
        }}
      >
        <IconButton
          size="small"
          data-testid="idea-menu"
          aria-label={t('idea.menu', { title: idea.title })}
          aria-haspopup="menu"
          aria-expanded={menuAnchor !== null}
          onClick={(event) => {
            setMenuAnchor(event.currentTarget);
          }}
          sx={{ color: 'text.secondary' }}
        >
          <MoreVertRoundedIcon fontSize="small" />
        </IconButton>
      </Box>
      {renderMenu(menuAnchor, menuItems, 'idea-menu-list')}

      {/* Link on the left, note in the middle, variant on the right. */}
      <Box
        sx={{
          gridColumn: '2 / -1',
          display: 'flex',
          justifyContent: 'space-between',
          mt: 0.25,
          mb: -0.5,
          ml: -0.75,
        }}
      >
        {addItems.map(({ key, label, icon, onClick }) => (
          <Tooltip key={key} title={label}>
            <IconButton
              size="small"
              data-testid={`idea-${key}`}
              aria-label={`${label}: ${idea.title}`}
              onClick={onClick}
              sx={{ color: 'text.secondary' }}
            >
              {icon}
            </IconButton>
          </Tooltip>
        ))}
      </Box>

      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: 2,
          width: `${idea.likelihood * 10}%`,
          bgcolor: giftColors.likelihood,
          opacity: 0.6,
        }}
      />
    </Box>
  );
};

export type IdeaRowProps = Props;
export default IdeaRow;
