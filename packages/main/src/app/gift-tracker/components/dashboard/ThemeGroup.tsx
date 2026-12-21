import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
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
  children,
}) => {
  const t = useTranslations('giftTracker');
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
          <Text
            component="h4"
            data-testid="theme-name"
            sx={{
              m: 0,
              fontWeight: 600,
              fontSize: '0.9rem',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {theme.name}
          </Text>
          <Text
            component="span"
            data-testid="theme-summary"
            sx={{
              fontSize: '0.8rem',
              color: 'text.secondary',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {summary}
          </Text>
        </Button>
        <IconButton
          size="small"
          onClick={onRename}
          aria-label={t('theme.rename', { name: theme.name })}
          title={t('theme.rename', { name: theme.name })}
          data-testid="theme-rename"
        >
          <EditOutlinedIcon fontSize="small" />
        </IconButton>
        <IconButton
          size="small"
          onClick={onAdd}
          aria-label={t('theme.add', { name: theme.name })}
          title={t('theme.add', { name: theme.name })}
          data-testid="theme-add"
        >
          <AddRoundedIcon fontSize="small" />
        </IconButton>
      </Stack>
      {isOpen && children}
    </Box>
  );
};

export type ThemeGroupProps = Props;
export default ThemeGroup;
