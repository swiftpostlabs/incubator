'use client';

import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import Link from '@swiftpost/elysium/ui/Link';
import {
  findDuplicates,
  getPoolItems,
  matchesItem,
} from '../../features/gifts';
import type { PoolItem } from '../../features/gifts';
import { useGiftTracker } from '../../GiftTrackerContext';
import { routes } from '../../routes';
import { formatMoney } from '../formatMoney';
import PeopleDialog from '../PeopleDialog';
import YearNavigation from '../YearNavigation';
import DuplicatesPanel from './DuplicatesPanel';
import ItemDetailsDialog from './ItemDetailsDialog';

/** The theme filter's value for items without a theme. */
const NO_THEME = '\u0000none';

interface RowProps {
  pooled: PoolItem;
  onLink: () => void;
  onOpen: () => void;
}

const ItemRow: React.FC<RowProps> = ({ pooled, onLink, onOpen }) => {
  const t = useTranslations('giftTracker.items');
  const { item, theme, uses } = pooled;
  const facts = [
    theme?.name,
    item.listPrice > 0 ? formatMoney(item.listPrice) : undefined,
    item.variants.length > 0 ?
      t('variants', { count: item.variants.length })
    : undefined,
  ].filter((fact) => fact !== undefined);
  return (
    <Box
      component="li"
      data-testid="item-row"
      data-name={item.title}
      // The whole card opens the details, except its own links and buttons.
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest('a, button')) {
          onOpen();
        }
      }}
      sx={{
        cursor: 'pointer',
        '&:hover': { bgcolor: 'action.hover' },
        listStyle: 'none',
        bgcolor: 'background.paper',
        borderRadius: '12px',
        px: 2,
        py: 1.5,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto',
        gap: 1,
        alignItems: 'start',
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Text component="h4" sx={{ m: 0 }}>
          {/* The keyboard's way to the details the card opens on a click. */}
          <Box
            component="button"
            type="button"
            onClick={onOpen}
            aria-label={t('open', { title: item.title })}
            data-testid="item-open"
            sx={{
              all: 'unset',
              cursor: 'pointer',
              fontWeight: 600,
              overflowWrap: 'anywhere',
              '&:focus-visible': { outline: 2, outlineOffset: 2 },
            }}
          >
            {item.title}
          </Box>
        </Text>
        {facts.length > 0 && (
          <Text variant="body2" sx={{ color: 'text.secondary' }}>
            {facts.join(' · ')}
          </Text>
        )}
        <Text variant="body2" data-testid="item-uses" sx={{ mt: 0.5 }}>
          {uses.length === 0 ?
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {t('unused')}
            </Box>
          : <>
              {t('usedOn')}{' '}
              {uses.map((use, index) => (
                <Box component="span" key={use.ideaId}>
                  {index > 0 && ', '}
                  <Link
                    href={`${routes.dashboard}?gift=${encodeURIComponent(use.ideaId)}`}
                    data-testid="item-use"
                  >
                    {t('use', { name: use.name, year: use.year })}
                  </Link>
                  {use.isSelected && (
                    <CheckRoundedIcon
                      fontSize="inherit"
                      aria-label={t('ticked')}
                      sx={{ verticalAlign: 'middle', color: 'success.light' }}
                    />
                  )}
                </Box>
              ))}
            </>
          }
        </Text>
      </Box>
      <Button
        size="small"
        startIcon={<AddRoundedIcon />}
        onClick={onLink}
        data-testid="item-link"
      >
        {t('link')}
      </Button>
    </Box>
  );
};

/**
 * Every gift saved, on any card of any year: find one, see where it is used,
 * and put it on a card of the year shown, which the year bar picks.
 */
const ItemsView: React.FC = () => {
  const t = useTranslations('giftTracker.items');
  const { data, selectedYear, actions, notify, runUndoable } = useGiftTracker();
  const [query, setQuery] = useState('');
  const [themeId, setThemeId] = useState('');
  const [linking, setLinking] = useState<PoolItem | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const pooled = getPoolItems(data);
  const duplicates = findDuplicates(data);
  const shown = pooled.filter(
    (entry) =>
      matchesItem(entry, query) &&
      (themeId === '' ||
        (themeId === NO_THEME ?
          entry.theme === undefined
        : entry.item.themeId === themeId)),
  );
  // Looked up live, so the dialog shows each edit as it is saved.
  const opened = pooled.find(({ item }) => item.id === openId);
  const themes = [...data.themes].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Stack spacing={2} sx={{ py: 2 }}>
      <YearNavigation canImport={false} />
      <Box>
        <Text component="h2" variant="h5" sx={{ m: 0 }}>
          {t('title')}
        </Text>
        <Text variant="body2" sx={{ color: 'text.secondary' }}>
          {t('help')}
        </Text>
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) 200px' },
          gap: 1,
        }}
      >
        <TextField
          size="small"
          type="search"
          label={t('search')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
          slotProps={{ htmlInput: { 'data-testid': 'items-search' } }}
        />
        <TextField
          select
          size="small"
          label={t('theme')}
          value={themeId}
          onChange={(event) => {
            setThemeId(event.target.value);
          }}
          slotProps={{
            select: { native: true },
            htmlInput: { 'data-testid': 'items-theme' },
            inputLabel: { shrink: true },
          }}
        >
          <option value="">{t('allThemes')}</option>
          <option value={NO_THEME}>{t('noTheme')}</option>
          {themes.map((theme) => (
            <option key={theme.id} value={theme.id}>
              {theme.name}
            </option>
          ))}
        </TextField>
      </Box>
      {duplicates.length > 0 && (
        <DuplicatesPanel
          pairs={duplicates}
          onMerge={(merged, kept) => {
            runUndoable(
              t('merged', { from: merged.item.title, into: kept.item.title }),
              () => {
                actions.mergeItem(merged.item.id, kept.item.id);
              },
            );
          }}
          onDistinct={({ a, b }) => {
            runUndoable(t('markedDistinct'), () => {
              actions.markDistinct(a.item.id, b.item.id);
            });
          }}
        />
      )}
      <Text variant="body2" data-testid="items-count">
        {shown.length === pooled.length ?
          t('count', { count: pooled.length })
        : t('countFiltered', { shown: shown.length, total: pooled.length })}
      </Text>
      {pooled.length === 0 ?
        <Text sx={{ color: 'text.secondary' }}>{t('empty')}</Text>
      : <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
          {shown.map((entry) => (
            <ItemRow
              key={entry.item.id}
              pooled={entry}
              onLink={() => {
                setLinking(entry);
              }}
              onOpen={() => {
                setOpenId(entry.item.id);
              }}
            />
          ))}
        </Stack>
      }
      {opened !== undefined && (
        <ItemDetailsDialog
          pooled={opened}
          onClose={() => {
            setOpenId(null);
          }}
        />
      )}
      {linking !== null && (
        <PeopleDialog
          title={t('linkTitle', {
            title: linking.item.title,
            year: selectedYear,
          })}
          // A card lists a gift once.
          people={data.recipients.filter(
            ({ id, year }) =>
              year === selectedYear &&
              !linking.uses.some((use) => use.recipientId === id),
          )}
          emptyMessage={t('noCards', { year: selectedYear })}
          confirmLabel={t('linkConfirm')}
          onConfirm={(recipientIds) => {
            actions.linkItem(linking.item.id, recipientIds);
            notify(
              t('linked', {
                title: linking.item.title,
                count: recipientIds.length,
              }),
            );
            setLinking(null);
          }}
          onClose={() => {
            setLinking(null);
          }}
        />
      )}
    </Stack>
  );
};

export default ItemsView;
