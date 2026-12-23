import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Chip from '@swiftpost/elysium/ui/base/Chip';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import ListItemIcon from '@swiftpost/elysium/ui/base/ListItemIcon';
import ListItemText from '@swiftpost/elysium/ui/base/ListItemText';
import Menu from '@swiftpost/elysium/ui/base/Menu';
import MenuItem from '@swiftpost/elysium/ui/base/MenuItem';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import { importYear } from '../features/gifts';
import { useGiftTracker } from '../GiftTrackerContext';
import { sharePath } from '../routes';

interface Props {
  /** Whether to offer copying the people of the year before. */
  canImport?: boolean;
}

/** Picks the year the page shows, and adds, fills, or deletes one. */
const YearNavigation: React.FC<Props> = ({ canImport = true }) => {
  const t = useTranslations('giftTracker.year');
  const tShare = useTranslations('giftTracker.share');
  const router = useRouter();
  const {
    data,
    years,
    selectedYear,
    currentYear,
    setSelectedYear,
    actions,
    runUndoable,
    ask,
    confirm,
  } = useGiftTracker();
  // Oldest first, so the entry before is the year before.
  const previousYear = years[years.indexOf(selectedYear) - 1];
  const menuButton = useRef<HTMLButtonElement>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const canImportPrevious = canImport && previousYear !== undefined;

  const handleAdd = async () => {
    const example = String(Math.max(...years) + 1);
    const answer = await ask({
      message: t('prompt', { example }),
      confirmLabel: t('add'),
      input: {
        label: t('yearLabel'),
        defaultValue: example,
        inputMode: 'numeric',
        validate: (text) => (/^\d{4}$/.test(text) ? null : t('invalid')),
      },
    });
    if (answer === null) {
      return;
    }
    actions.addYear(Number(answer));
    setSelectedYear(Number(answer));
  };

  const handleImport = async (from: number) => {
    if (
      await confirm(t('confirmImport', { year: String(from) }), {
        confirmLabel: t('import', { year: String(from) }),
      })
    ) {
      const { count } = importYear(data, from, selectedYear);
      runUndoable(t('imported', { count }), () => {
        actions.importYear(from, selectedYear);
      });
    }
  };

  const handleDelete = async () => {
    const year = String(selectedYear);
    if (
      await confirm(t('confirmDelete', { year }), {
        confirmLabel: t('delete', { year }),
        isDanger: true,
      })
    ) {
      runUndoable(t('deleted', { year }), () => {
        actions.removeYear(selectedYear);
        setSelectedYear(currentYear);
      });
    }
  };

  return (
    <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 3 }}>
      <Stack
        direction="row"
        alignItems="center"
        gap={1.25}
        role="group"
        aria-label={t('label')}
        sx={{
          flex: 1,
          minWidth: 0,
          overflowX: 'auto',
          // Swipe or scroll to reach more years; no bar under a single row.
          scrollbarWidth: 'none',
          py: 0.5,
        }}
      >
        {years.map((year) => {
          const isSelected = year === selectedYear;
          return (
            <Chip
              key={year}
              label={year}
              color={isSelected ? 'primary' : 'default'}
              variant={isSelected ? 'filled' : 'outlined'}
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedYear(year);
              }}
            />
          );
        })}
      </Stack>
      <IconButton
        data-testid="year-add"
        aria-label={t('addLabel')}
        title={t('addLabel')}
        onClick={() => {
          void handleAdd();
        }}
      >
        <AddRoundedIcon />
      </IconButton>
      <IconButton
        ref={menuButton}
        data-testid="year-menu"
        aria-label={t('menu', { year: String(selectedYear) })}
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        onClick={() => {
          setIsMenuOpen(true);
        }}
      >
        <MoreVertRoundedIcon />
      </IconButton>
      <Menu
        anchorEl={menuButton.current}
        open={isMenuOpen}
        // Locking the scroll removes the scrollbar and shifts the page.
        disableScrollLock
        onClose={() => {
          setIsMenuOpen(false);
        }}
      >
        {canImportPrevious && (
          <MenuItem
            data-testid="year-import"
            title={t('importHint', { year: String(previousYear) })}
            onClick={() => {
              setIsMenuOpen(false);
              void handleImport(previousYear);
            }}
          >
            <ListItemIcon>
              <FileDownloadOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>
              {t('import', { year: String(previousYear) })}
            </ListItemText>
          </MenuItem>
        )}
        <MenuItem
          data-testid="year-open-shared"
          onClick={() => {
            setIsMenuOpen(false);
            router.push(sharePath);
          }}
        >
          <ListItemIcon>
            <FolderOpenOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{tShare('open')}</ListItemText>
        </MenuItem>
        <MenuItem
          data-testid="year-delete"
          sx={{ color: 'error.main' }}
          onClick={() => {
            setIsMenuOpen(false);
            void handleDelete();
          }}
        >
          <ListItemIcon sx={{ color: 'inherit' }}>
            <DeleteOutlineRoundedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>
            {t('delete', { year: String(selectedYear) })}
          </ListItemText>
        </MenuItem>
      </Menu>
    </Stack>
  );
};

export type YearNavigationProps = Props;
export default YearNavigation;
