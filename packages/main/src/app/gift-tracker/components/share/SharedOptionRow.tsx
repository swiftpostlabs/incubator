import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Text from '@swiftpost/elysium/ui/base/Text';
import { CATEGORIES, getCost, toSafeUrl } from '../../features/gifts';
import type { Idea } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import Labels from '../Labels';
import Markdown from '../Markdown';

interface Props {
  idea: Idea;
}

/** An option of a shared card, to read: everything the link says about it. */
const SharedOptionRow: React.FC<Props> = ({ idea }) => {
  const t = useTranslations('giftTracker');
  const chosen = idea.variants.find(({ id }) => id === idea.chosenVariant);
  // From someone else's link, so only addresses that are safe to open.
  const urls = [...(chosen?.links ?? []), ...idea.links].flatMap(
    ({ url }) => toSafeUrl(url) ?? [],
  );
  const others = idea.variants.filter((variant) => variant !== chosen);
  return (
    <Box
      component="li"
      data-testid="share-option"
      data-name={idea.title}
      sx={{
        listStyle: 'none',
        bgcolor: 'background.paper',
        borderRadius: '12px',
        px: 2,
        py: 1.5,
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr) auto',
        gap: 1,
        alignItems: 'start',
      }}
    >
      <Box
        component="span"
        role="img"
        aria-label={t(`categories.${idea.category}`)}
      >
        {CATEGORIES[idea.category].icon}
      </Box>
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <Text component="h4" sx={{ m: 0, fontWeight: 600 }}>
          {idea.title}
          {idea.selected && (
            <CheckRoundedIcon
              fontSize="inherit"
              aria-label={t('share.ticked')}
              data-testid="share-ticked"
              sx={{ ml: 0.5, verticalAlign: 'middle', color: 'success.light' }}
            />
          )}
        </Text>
        {chosen && (
          <Text variant="body2" sx={{ color: 'text.secondary' }}>
            {chosen.title}
          </Text>
        )}
        <Labels labels={idea.labels} />
        {others.length > 0 && (
          <Text variant="body2" sx={{ color: 'text.secondary' }}>
            {t('share.variants', {
              names: others.map(({ title }) => title).join(', '),
            })}
          </Text>
        )}
        {idea.notes !== '' && <Markdown text={idea.notes} />}
        {idea.personNotes !== '' && <Markdown text={idea.personNotes} />}
        {urls.map((url) => (
          <Text key={url} variant="body2">
            <Box
              component="a"
              href={url}
              target="_blank"
              rel="noreferrer"
              data-testid="share-option-link"
              sx={{ color: 'primary.light' }}
            >
              {new URL(url).hostname}
            </Box>
          </Text>
        ))}
      </Box>
      <Text variant="body2" sx={{ whiteSpace: 'nowrap' }}>
        {idea.price > 0 ? formatMoney(getCost(idea)) : ''}
      </Text>
    </Box>
  );
};

export type SharedOptionRowProps = Props;
export default SharedOptionRow;
