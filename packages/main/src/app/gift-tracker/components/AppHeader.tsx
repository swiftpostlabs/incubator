import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import { useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Menu from '@swiftpost/elysium/ui/base/Menu';
import MenuItem from '@swiftpost/elysium/ui/base/MenuItem';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Link from '@swiftpost/elysium/ui/Link';
import { routes } from '../routes';
import type { RouteKey } from '../routes';
import SettingsSidebar from './SettingsSidebar';

// Phones have room for three pages and a More menu; wider screens show all.
const mainKeys: RouteKey[] = ['dashboard', 'received', 'stats'];
const moreKeys: RouteKey[] = ['history', 'hallOfFame', 'analytics'];

const onPhone = { xs: 'flex', sm: 'none' } as const;
const fromTablet = { xs: 'none', sm: 'flex' } as const;

/** A page link drawn as a tab: a line under the current one. */
const tabSx = (isCurrent: boolean) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 0.5,
  px: 1.5,
  minHeight: 44,
  whiteSpace: 'nowrap',
  fontSize: '0.9rem',
  fontWeight: 600,
  textDecoration: 'none',
  color: isCurrent ? 'text.primary' : 'text.secondary',
  borderBottom: '2px solid',
  borderColor: isCurrent ? 'primary.light' : 'transparent',
});

interface Props {
  driveControl?: React.ReactNode;
  /** The title leads to the current year's dashboard. */
  onHome: () => void;
  onExportCsv: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  onReset: () => void;
}

/** The app bar: title, Drive and settings, then the pages. */
const AppHeader: React.FC<Props> = ({
  driveControl,
  onHome,
  onExportCsv,
  onBackup,
  onRestore,
  onReset,
}) => {
  const t = useTranslations('giftTracker');
  const router = useRouter();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  // The path ends in a slash once exported, but not always in development.
  const path = usePathname().replace(/\/$/, '');
  const currentKey = (Object.keys(routes) as RouteKey[]).find(
    (key) => routes[key] === path,
  );
  const isInMore = currentKey !== undefined && moreKeys.includes(currentKey);

  const renderLink = (key: RouteKey, display?: object) => (
    <Link
      key={key}
      data-testid={`nav-${key}`}
      href={routes[key]}
      aria-current={key === currentKey ? 'page' : undefined}
      sx={{ ...tabSx(key === currentKey), ...(display && { display }) }}
    >
      {t(`nav.${key}`)}
    </Link>
  );

  return (
    <Box
      component="header"
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        mb: 2.5,
        bgcolor: 'rgba(15, 23, 42, 0.95)',
        backdropFilter: 'blur(8px)',
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack direction="row" alignItems="center" gap={1} sx={{ pt: 1.5 }}>
        <Box component="h1" sx={{ m: 0, flex: 1, fontSize: '1.35rem' }}>
          <Box component="span" onClick={onHome}>
            <Link
              data-testid="app-home"
              href={routes.dashboard}
              inheritStyle
              sx={{ textDecoration: 'none', color: 'text.primary' }}
            >
              🎁 {t('heading')}
            </Link>
          </Box>
        </Box>
        {driveControl}
        <Button
          data-testid="settings-open"
          color="inherit"
          aria-label={t('settings.title')}
          onClick={() => {
            setIsSettingsOpen(true);
          }}
          sx={{ minWidth: 0, gap: 1, color: 'text.secondary' }}
        >
          <MenuRoundedIcon sx={{ display: onPhone }} />
          <SettingsOutlinedIcon fontSize="small" sx={{ display: fromTablet }} />
          <Box component="span" sx={{ display: fromTablet }}>
            {t('settings.title')}
          </Box>
        </Button>
      </Stack>
      <Stack
        component="nav"
        aria-label={t('nav.label')}
        direction="row"
        sx={{ overflowX: 'auto', mx: -1.5 }}
      >
        {mainKeys.map((key) => renderLink(key))}
        {moreKeys.map((key) => renderLink(key, fromTablet))}
        <Box
          component="button"
          type="button"
          ref={moreButton}
          data-testid="nav-more"
          aria-haspopup="menu"
          aria-expanded={isMoreOpen}
          aria-current={isInMore ? 'page' : undefined}
          onClick={() => {
            setIsMoreOpen(true);
          }}
          sx={{
            ...tabSx(isInMore),
            ...{
              display: onPhone,
              // Reset the page's button look: this is a tab.
              bgcolor: 'transparent',
              border: 0,
              borderBottom: '2px solid',
              borderRadius: 0,
              cursor: 'pointer',
              font: 'inherit',
              fontSize: '0.9rem',
              fontWeight: 600,
            },
          }}
        >
          {isInMore ? t(`nav.${currentKey}`) : t('nav.more')}
          <ExpandMoreRoundedIcon fontSize="small" />
        </Box>
        <Menu
          anchorEl={moreButton.current}
          open={isMoreOpen}
          // Locking the scroll removes the scrollbar and shifts the page.
          disableScrollLock
          onClose={() => {
            setIsMoreOpen(false);
          }}
        >
          {moreKeys.map((key) => (
            <MenuItem
              key={key}
              data-testid={`nav-more-${key}`}
              selected={key === currentKey}
              onClick={() => {
                setIsMoreOpen(false);
                router.push(routes[key]);
              }}
            >
              {t(`nav.${key}`)}
            </MenuItem>
          ))}
        </Menu>
      </Stack>
      {isSettingsOpen && (
        <SettingsSidebar
          onExportCsv={onExportCsv}
          onBackup={onBackup}
          onRestore={onRestore}
          onReset={onReset}
          onClose={() => {
            setIsSettingsOpen(false);
          }}
        />
      )}
    </Box>
  );
};

export type AppHeaderProps = Props;
export default AppHeader;
