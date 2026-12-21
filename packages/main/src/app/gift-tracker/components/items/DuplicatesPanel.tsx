import CallMergeRoundedIcon from '@mui/icons-material/CallMergeRounded';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import type { DuplicatePair, PoolItem } from '../../features/gifts';

interface Props {
  pairs: DuplicatePair[];
  onMerge: (merged: PoolItem, kept: PoolItem) => void;
  onDistinct: (pair: DuplicatePair) => void;
}

const Side: React.FC<{ pooled: PoolItem }> = ({ pooled }) => {
  const t = useTranslations('giftTracker.items');
  const { item, uses } = pooled;
  return (
    <Box sx={{ minWidth: 0 }}>
      <Text sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
        {item.title}
      </Text>
      <Text variant="body2" sx={{ color: 'text.secondary' }}>
        {[
          t('cards', { count: uses.length }),
          ...(item.variants.length > 0 ?
            [t('variants', { count: item.variants.length })]
          : []),
        ].join(' · ')}
      </Text>
    </Box>
  );
};

/**
 * Gifts whose names are alike: keep one, and the other joins it, or say they
 * are not the same, which is remembered.
 */
const DuplicatesPanel: React.FC<Props> = ({ pairs, onMerge, onDistinct }) => {
  const t = useTranslations('giftTracker.items');
  return (
    <Box
      component="section"
      aria-label={t('duplicates', { count: pairs.length })}
      data-testid="items-duplicates"
      sx={{
        border: '1px solid',
        borderColor: 'warning.main',
        borderRadius: '12px',
        p: 2,
      }}
    >
      <Text component="h3" sx={{ m: 0, fontWeight: 600 }}>
        <CallMergeRoundedIcon
          fontSize="inherit"
          sx={{ verticalAlign: 'middle', mr: 0.5 }}
        />
        {t('duplicates', { count: pairs.length })}
      </Text>
      <Text variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
        {t('duplicatesHelp')}
      </Text>
      <Stack spacing={1.5}>
        {pairs.map((pair) => (
          <Box
            key={`${pair.a.item.id}|${pair.b.item.id}`}
            data-testid="duplicate-pair"
            sx={{ bgcolor: 'background.paper', borderRadius: '8px', p: 1.5 }}
          >
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
                gap: 1.5,
              }}
            >
              <Side pooled={pair.a} />
              <Side pooled={pair.b} />
            </Box>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 1 }}>
              <Button
                size="small"
                variant="outlined"
                data-testid="duplicate-keep-a"
                onClick={() => {
                  onMerge(pair.b, pair.a);
                }}
              >
                {t('keep', { title: pair.a.item.title })}
              </Button>
              <Button
                size="small"
                variant="outlined"
                data-testid="duplicate-keep-b"
                onClick={() => {
                  onMerge(pair.a, pair.b);
                }}
              >
                {t('keep', { title: pair.b.item.title })}
              </Button>
              <Button
                size="small"
                data-testid="duplicate-distinct"
                onClick={() => {
                  onDistinct(pair);
                }}
              >
                {t('distinct')}
              </Button>
            </Stack>
          </Box>
        ))}
      </Stack>
    </Box>
  );
};

export type DuplicatesPanelProps = Props;
export default DuplicatesPanel;
