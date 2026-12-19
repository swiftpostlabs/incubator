import AddLinkOutlinedIcon from '@mui/icons-material/AddLinkOutlined';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import ListItemIcon from '@swiftpost/elysium/ui/base/ListItemIcon';
import ListItemText from '@swiftpost/elysium/ui/base/ListItemText';
import Menu from '@swiftpost/elysium/ui/base/Menu';
import MenuItem from '@swiftpost/elysium/ui/base/MenuItem';
import Slider from '@swiftpost/elysium/ui/base/Slider';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import TextField from '@swiftpost/elysium/ui/base/TextField ';
import {
  CATEGORIES,
  CURRENCY,
  VARIANT_TITLE_MAX,
  categoryKeys,
  createId,
  guessCategory,
} from '../../features/gifts';
import type { CategoryKey, IdeaDraft } from '../../features/gifts';
import { parsePrice } from '../parsePrice';

interface LinkEntry {
  id: string;
  text: string;
}

interface Entry {
  id: string;
  text: string;
  price: string;
  /** A variant's own links; it starts with one empty field. */
  links: LinkEntry[];
}

const newLink = (): LinkEntry => ({ id: createId(), text: '' });

const newEntry = (): Entry => ({
  id: createId(),
  text: '',
  price: '',
  links: [newLink()],
});

const toLinks = (entries: LinkEntry[]) =>
  entries
    .filter(({ text }) => text.trim() !== '')
    .map(({ id, text }) => ({ id, label: '', url: text.trim() }));

/** An empty price is no price; anything else must read as one. */
const isPriceOk = (text: string) =>
  text.trim() === '' || parsePrice(text) !== null;

interface Props {
  onSave: (draft: IdeaDraft) => void;
  onCancel: () => void;
}

/**
 * Adds a gift option with the few things known at first. Everything else
 * is in its details view, once it exists.
 */
const IdeaForm: React.FC<Props> = ({ onSave, onCancel }) => {
  const t = useTranslations('giftTracker');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('1');
  const [likelihood, setLikelihood] = useState(5);
  // Guessed from the name until it is picked by hand.
  const [pickedCategory, setPickedCategory] = useState<CategoryKey | null>(
    null,
  );
  const [notes, setNotes] = useState('');
  const [links, setLinks] = useState<Entry[]>([]);
  const [variants, setVariants] = useState<Entry[]>([]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
  // Closing the menu gives the focus back to its button, so the new field
  // appears only once it has closed, to keep the cursor.
  const pendingKind = useRef<'link' | 'variant' | null>(null);
  const category = pickedCategory ?? guessCategory(title);
  const isValid =
    title.trim() !== '' &&
    isPriceOk(price) &&
    variants.every((variant) => isPriceOk(variant.price));

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValid) {
      return;
    }
    onSave({
      title: title.trim(),
      price: parsePrice(price) ?? 0,
      qty: Math.max(1, parseInt(qty, 10) || 1),
      links: toLinks(links),
      notes: notes.trim(),
      variants: variants
        .filter(({ text }) => text.trim() !== '')
        .map(({ id, text, price: variantPrice, links: variantLinks }) => ({
          id,
          title: text.trim(),
          price: parsePrice(variantPrice) ?? 0,
          links: toLinks(variantLinks),
          notes: '',
        })),
      chosenVariant: '',
      appreciation: 0,
      likelihood,
      category,
      rejectionReason: '',
      boughtDate: '',
      deliveryDate: '',
      assignees: null,
    });
  };

  const add = (kind: 'link' | 'variant') => {
    const entry = newEntry();
    setFocusId(entry.id);
    if (kind === 'link') {
      setLinks((current) => [...current, entry]);
    } else {
      setVariants((current) => [...current, entry]);
    }
  };

  const change = (
    setList: React.Dispatch<React.SetStateAction<Entry[]>>,
    id: string,
    changes: Partial<Entry>,
  ) => {
    setList((current) =>
      current.map((entry) =>
        entry.id === id ? { ...entry, ...changes } : entry,
      ),
    );
  };

  const remove = (
    setList: React.Dispatch<React.SetStateAction<Entry[]>>,
    id: string,
  ) => {
    setList((current) => current.filter((entry) => entry.id !== id));
  };

  const changeVariantLinks = (
    variantId: string,
    update: (current: LinkEntry[]) => LinkEntry[],
  ) => {
    setVariants((current) =>
      current.map((variant) =>
        variant.id === variantId ?
          { ...variant, links: update(variant.links) }
        : variant,
      ),
    );
  };

  /** The same item at another shop: a copy with an empty link to fill in. */
  const duplicate = (variant: Entry) => {
    const link = newLink();
    setFocusId(link.id);
    setVariants((current) => {
      const index = current.indexOf(variant);
      return [
        ...current.slice(0, index + 1),
        { ...variant, id: createId(), links: [link] },
        ...current.slice(index + 1),
      ];
    });
  };

  const removeButton = (onClick: () => void, label: string) => (
    <IconButton size="small" aria-label={label} title={label} onClick={onClick}>
      <DeleteOutlineRoundedIcon fontSize="small" />
    </IconButton>
  );

  return (
    <Stack
      component="form"
      data-testid="idea-form"
      spacing={1.5}
      onSubmit={handleSubmit}
      sx={{
        p: 1.5,
        borderRadius: '8px',
        border: '1px solid',
        borderColor: 'primary.main',
        bgcolor: 'background.default',
      }}
    >
      <TextField
        size="small"
        fullWidth
        required
        autoFocus
        label={t('form.name')}
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
        }}
        slotProps={{ htmlInput: { 'data-testid': 'idea-name' } }}
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)',
          gap: 1,
        }}
      >
        <TextField
          size="small"
          label={t('form.unitPrice', { currency: CURRENCY })}
          placeholder={t('notAvailable')}
          value={price}
          error={!isPriceOk(price)}
          onChange={(event) => {
            setPrice(event.target.value);
          }}
          slotProps={{
            htmlInput: { 'data-testid': 'idea-price', inputMode: 'decimal' },
            inputLabel: { shrink: true },
          }}
        />
        <TextField
          size="small"
          type="number"
          label={t('form.qty')}
          value={qty}
          onChange={(event) => {
            setQty(event.target.value);
          }}
          slotProps={{
            htmlInput: {
              'data-testid': 'idea-qty',
              min: 1,
              inputMode: 'numeric',
            },
          }}
        />
      </Box>
      <Box sx={{ px: 0.5 }}>
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.85rem',
            color: 'text.secondary',
          }}
        >
          <span>{t('form.likelihood')}</span>
          <span>{likelihood}/10</span>
        </Box>
        <Slider
          data-testid="idea-likelihood"
          size="small"
          min={1}
          max={10}
          step={1}
          value={likelihood}
          aria-label={t('form.likelihood')}
          onChange={(_event, value) => {
            setLikelihood(value);
          }}
        />
      </Box>
      <TextField
        select
        size="small"
        label={t('form.category')}
        value={category}
        onChange={(event) => {
          setPickedCategory(event.target.value as CategoryKey);
        }}
        slotProps={{
          select: { native: true },
          htmlInput: { 'data-testid': 'idea-category' },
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
        size="small"
        fullWidth
        multiline
        minRows={2}
        label={t('form.notes')}
        value={notes}
        onChange={(event) => {
          setNotes(event.target.value);
        }}
        slotProps={{ htmlInput: { 'data-testid': 'idea-notes' } }}
      />

      {links.map((link) => (
        <Box
          key={link.id}
          sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}
        >
          <TextField
            size="small"
            fullWidth
            autoFocus={link.id === focusId}
            label={t('form.url')}
            value={link.text}
            onChange={(event) => {
              change(setLinks, link.id, { text: event.target.value });
            }}
            slotProps={{
              htmlInput: { 'data-testid': 'idea-link', inputMode: 'url' },
            }}
          />
          {removeButton(() => {
            remove(setLinks, link.id);
          }, t('details.removeLink'))}
        </Box>
      ))}

      {variants.map((variant) => (
        <Stack
          key={variant.id}
          data-testid="idea-variant"
          spacing={1}
          sx={{ pl: 1, borderLeft: '2px solid', borderColor: 'divider' }}
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) auto',
              gap: 0.5,
              alignItems: 'center',
            }}
          >
            <TextField
              size="small"
              autoFocus={variant.id === focusId}
              label={t('details.variantTitle')}
              value={variant.text}
              onChange={(event) => {
                change(setVariants, variant.id, { text: event.target.value });
              }}
              slotProps={{
                htmlInput: {
                  'data-testid': 'idea-variant-title',
                  maxLength: VARIANT_TITLE_MAX,
                },
                inputLabel: { shrink: true },
              }}
            />
            <TextField
              size="small"
              label={t('details.variantPrice', { currency: CURRENCY })}
              placeholder={t('notAvailable')}
              value={variant.price}
              error={!isPriceOk(variant.price)}
              onChange={(event) => {
                change(setVariants, variant.id, { price: event.target.value });
              }}
              slotProps={{
                htmlInput: {
                  'data-testid': 'idea-variant-price',
                  inputMode: 'decimal',
                },
                inputLabel: { shrink: true },
              }}
            />
            {removeButton(() => {
              remove(setVariants, variant.id);
            }, t('details.removeVariant'))}
          </Box>
          {variant.links.map((link) => (
            <Box
              key={link.id}
              sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}
            >
              <TextField
                size="small"
                fullWidth
                autoFocus={link.id === focusId}
                label={t('form.url')}
                value={link.text}
                onChange={(event) => {
                  const { value } = event.target;
                  changeVariantLinks(variant.id, (current) =>
                    current.map((other) =>
                      other.id === link.id ? { ...other, text: value } : other,
                    ),
                  );
                }}
                slotProps={{
                  htmlInput: {
                    'data-testid': 'idea-variant-link',
                    inputMode: 'url',
                  },
                }}
              />
              {removeButton(() => {
                changeVariantLinks(variant.id, (current) =>
                  current.filter((other) => other.id !== link.id),
                );
              }, t('details.removeLink'))}
            </Box>
          ))}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <Button
              size="small"
              data-testid="idea-variant-add-link"
              startIcon={<AddLinkOutlinedIcon />}
              onClick={() => {
                const link = newLink();
                setFocusId(link.id);
                changeVariantLinks(variant.id, (current) => [...current, link]);
              }}
            >
              {t('details.addLink')}
            </Button>
            <Button
              size="small"
              color="inherit"
              data-testid="idea-variant-duplicate"
              startIcon={<ContentCopyOutlinedIcon />}
              onClick={() => {
                duplicate(variant);
              }}
              sx={{ color: 'text.secondary' }}
            >
              {t('details.duplicateVariant')}
            </Button>
          </Box>
        </Stack>
      ))}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <IconButton
          data-testid="idea-form-more"
          aria-label={t('form.more')}
          title={t('form.more')}
          aria-haspopup="menu"
          onClick={(event) => {
            setMoreAnchor(event.currentTarget);
          }}
          sx={{ border: '1px dashed', borderColor: 'divider' }}
        >
          <AddRoundedIcon fontSize="small" />
        </IconButton>
        <Menu
          disableScrollLock
          anchorEl={moreAnchor}
          open={moreAnchor !== null}
          onClose={() => {
            setMoreAnchor(null);
          }}
          slotProps={{
            transition: {
              onExited: () => {
                const kind = pendingKind.current;
                pendingKind.current = null;
                if (kind !== null) {
                  add(kind);
                }
              },
            },
          }}
        >
          <MenuItem
            data-testid="idea-form-add-link"
            onClick={() => {
              pendingKind.current = 'link';
              setMoreAnchor(null);
            }}
          >
            <ListItemIcon>
              <AddLinkOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('idea.addLink')}</ListItemText>
          </MenuItem>
          <MenuItem
            data-testid="idea-form-add-variant"
            onClick={() => {
              pendingKind.current = 'variant';
              setMoreAnchor(null);
            }}
          >
            <ListItemIcon>
              <LayersOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('idea.addVariant')}</ListItemText>
          </MenuItem>
        </Menu>
        <Box sx={{ flex: 1 }} />
        <Button size="small" onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          size="small"
          variant="contained"
          data-testid="idea-save"
          disabled={!isValid}
        >
          {t('save')}
        </Button>
      </Box>
    </Stack>
  );
};

export type IdeaFormProps = Props;
export default IdeaForm;
