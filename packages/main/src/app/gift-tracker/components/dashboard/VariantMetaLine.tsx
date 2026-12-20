import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import type { Variant } from '../../features/gifts';
import { formatDay } from '../formatDay';
import InlineText from '../InlineText';
import ResearchChip from '../ResearchChip';
import StatusBadge from '../StatusBadge';

/** A whole number from 1 to 10, or null for anything else. */
export const parseLikelihood = (text: string): number | null => {
  const likelihood = Number(text);
  return Number.isInteger(likelihood) && likelihood >= 1 && likelihood <= 10 ?
      likelihood
    : null;
};

interface Props {
  variant: Variant;
  isEditingLikely: boolean;
  onEditingLikelyChange: (isEditing: boolean) => void;
  onChange: (changes: Partial<Variant>) => void;
}

/**
 * The small line under a variant: how likely it is to please, whether it has
 * been looked into, and what happened to it. Likelihood and the researched
 * mark are edited in place, as on the option.
 */
const VariantMetaLine: React.FC<Props> = ({
  variant,
  isEditingLikely,
  onEditingLikelyChange,
  onChange,
}) => {
  const t = useTranslations('giftTracker');
  // The number in "Likely 5/10" is the field; the words around it stay text.
  const [likelyBefore, likelyAfter] = t('idea.likely', {
    likelihood: '\u0000',
  }).split('\u0000');

  return (
    <Box
      data-testid="variant-meta"
      sx={{
        gridColumn: '2 / -1',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 1,
        rowGap: 0.25,
        mb: 0.25,
        color: 'text.secondary',
        fontSize: '0.75rem',
      }}
    >
      {variant.rejectionReason !== '' && (
        <Box
          component="span"
          data-testid="variant-rejected"
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
        >
          <StatusBadge
            reason={variant.rejectionReason}
            sx={{ ml: 0, minWidth: 18, height: 18, fontSize: '0.7rem' }}
          />
          {t(`reasons.${variant.rejectionReason}`)}
        </Box>
      )}
      {variant.qty > 1 && (
        <span data-testid="variant-qty">
          {t('idea.qtyShort', { qty: variant.qty })}
        </span>
      )}
      <span>
        {likelyBefore}
        <InlineText
          value={String(variant.likelihood)}
          isSelectedOnEdit
          onSave={(text) => {
            const likelihood = parseLikelihood(text);
            // Out of range or not a whole number: keep the old value.
            if (likelihood !== null) {
              onChange({ likelihood });
            }
          }}
          isEditing={isEditingLikely}
          onEditingChange={onEditingLikelyChange}
          label={t('idea.editVariantLikelihood', { title: variant.title })}
          testId="variant-row-likely"
          inputMode="numeric"
          maxLength={2}
          sx={{ display: 'inline-block', width: isEditingLikely ? 24 : 'auto' }}
        />
        {likelyAfter}
      </span>
      {/* 0 means not rated: nothing to show. */}
      {variant.appreciation > 0 && (
        <span>{t('idea.score', { score: variant.appreciation })}</span>
      )}
      {variant.deliveryDate !== '' && (
        <Box
          component="span"
          title={t('idea.due', { date: variant.deliveryDate })}
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}
        >
          <EventOutlinedIcon fontSize="inherit" />
          {formatDay(variant.deliveryDate)}
        </Box>
      )}
      <ResearchChip
        isResearched={variant.isResearched}
        onToggle={() => {
          onChange({ isResearched: !variant.isResearched });
        }}
        subject={variant.title}
        testId="variant-researched"
        sx={{
          height: 18,
          fontSize: '0.7rem',
          '& .MuiChip-icon': { fontSize: 14 },
        }}
      />
    </Box>
  );
};

export type VariantMetaLineProps = Props;
export default VariantMetaLine;
