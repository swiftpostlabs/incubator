import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CallMergeRoundedIcon from '@mui/icons-material/CallMergeRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import ListItemIcon from '@swiftpost/elysium/ui/base/ListItemIcon';
import ListItemText from '@swiftpost/elysium/ui/base/ListItemText';
import Menu from '@swiftpost/elysium/ui/base/Menu';
import MenuItem from '@swiftpost/elysium/ui/base/MenuItem';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import type { Theme } from '../../features/gifts';
import { formatMoney } from '../formatMoney';

interface Props {
  theme: Theme;
  count: number;
  /** What the ticked options of this theme cost. */
  spent: number;
  isOpen: boolean;
  onToggleOpen: () => void;
  onAdd: () => void;
  onRename: () => void;
  /** Joins this theme to another; left out when there is no other. */
  onMerge?: () => void;
  children: React.ReactNode;
}

/**
 * Options of one theme under one heading. Collapsed, the heading still says
 * how many there are and what the ticked ones cost.
 */
const ThemeGroup: React.FC<Props> = ({
  theme,
  count,
  spent,
  isOpen,
  onToggleOpen,
  onAdd,
  onRename,
  onMerge,
  children,
}) => {
  const t = useTranslations('giftTracker');
  const menuButton = useRef<HTMLButtonElement>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const pick = (action: () => void) => () => {
    setIsMenuOpen(false);
    action();
  };
  const summary =
    spent > 0 ?
      t('theme.summarySpent', { count, amount: formatMoney(spent) })
    : t('theme.summary', { count });

  return (
    <Box
      component="section"
      aria-label={theme.name}
      data-testid="theme-group"
      sx={{
        borderLeft: 3,
        borderColor: 'divider',
        pl: 1,
        my: 0.5,
      }}
    >
      <Stack direction="row" alignItems="center" gap={0.5} sx={{ minWidth: 0 }}>
        <Button
          color="inherit"
          onClick={onToggleOpen}
          aria-expanded={isOpen}
          data-testid="theme-toggle"
          sx={{
            flex: 1,
            minWidth: 0,
            minHeight: 40,
            justifyContent: 'flex-start',
            gap: 0.5,
            px: 0.5,
            textTransform: 'none',
            textAlign: 'left',
          }}
        >
          {isOpen ?
            <ExpandLessRoundedIcon fontSize="small" />
          : <ExpandMoreRoundedIcon fontSize="small" />}
          {/* The summary goes under the name, so a narrow card keeps the name readable. */}
          <Box sx={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <Text
              component="h4"
              data-testid="theme-name"
              sx={{
                m: 0,
                fontWeight: 600,
                fontSize: '0.9rem',
                lineHeight: 1.3,
                overflowWrap: 'anywhere',
              }}
            >
              {theme.name}
            </Text>
            <Text
              component="span"
              data-testid="theme-summary"
              sx={{
                fontSize: '0.8rem',
                lineHeight: 1.3,
                color: 'text.secondary',
              }}
            >
              {summary}
            </Text>
          </Box>
        </Button>
        <IconButton
          size="small"
          onClick={onAdd}
          aria-label={t('theme.add', { name: theme.name })}
          title={t('theme.add', { name: theme.name })}
          data-testid="theme-add"
        >
          <AddRoundedIcon fontSize="small" />
        </IconButton>
        <IconButton
          ref={menuButton}
          size="small"
          onClick={() => {
            setIsMenuOpen(true);
          }}
          aria-label={t('theme.menu', { name: theme.name })}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          title={t('theme.menu', { name: theme.name })}
          data-testid="theme-menu"
        >
          <MoreVertRoundedIcon fontSize="small" />
        </IconButton>
        <Menu
          anchorEl={menuButton.current}
          open={isMenuOpen}
          onClose={() => {
            setIsMenuOpen(false);
          }}
        >
          <MenuItem onClick={pick(onRename)} data-testid="theme-rename">
            <ListItemIcon>
              <EditOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('theme.renameItem')}</ListItemText>
          </MenuItem>
          {onMerge && (
            <MenuItem onClick={pick(onMerge)} data-testid="theme-merge">
              <ListItemIcon>
                <CallMergeRoundedIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>{t('theme.mergeItem')}</ListItemText>
            </MenuItem>
          )}
        </Menu>
      </Stack>
      {isOpen && children}
    </Box>
  );
};

export type ThemeGroupProps = Props;
export default ThemeGroup;
