export const CURRENCY = '€';

export const DEFAULT_YEAR_BUDGET = 500;

export const categoryKeys = [
  'NONE',
  'TECH',
  'GAMES',
  'BEAUTY',
  'HOME',
  'TOOLS',
  'BOOKS',
  'CLOTHING',
  'TOYS',
  'EXPERIENCE',
  'OTHER',
] as const;

export type CategoryKey = (typeof categoryKeys)[number];

export const CATEGORIES: Record<CategoryKey, { icon: string; color: string }> =
  {
    NONE: { icon: '⚪', color: '#64748b' },
    TECH: { icon: '🖥️', color: '#3b82f6' },
    GAMES: { icon: '🎮', color: '#8b5cf6' },
    BEAUTY: { icon: '💄', color: '#ec4899' },
    HOME: { icon: '🏠', color: '#10b981' },
    TOOLS: { icon: '🛠️', color: '#f59e0b' },
    BOOKS: { icon: '📚', color: '#f97316' },
    CLOTHING: { icon: '👕', color: '#6366f1' },
    TOYS: { icon: '🧸', color: '#eab308' },
    EXPERIENCE: { icon: '🎫', color: '#14b8a6' },
    OTHER: { icon: '📦', color: '#94a3b8' },
  };

/** '' means the idea is still active. */
export const rejectionReasonKeys = [
  '',
  'hasIt',
  'expensive',
  'disliked',
  'badReviews',
  'outOfStock',
  'other',
] as const;

export type RejectionReasonKey = (typeof rejectionReasonKeys)[number];
export type RejectedReasonKey = Exclude<RejectionReasonKey, ''>;

export const REJECTION_REASONS: Record<
  RejectedReasonKey,
  { icon: string; color: string }
> = {
  hasIt: { icon: '🏠', color: '#3b82f6' },
  expensive: { icon: CURRENCY, color: '#e11d48' },
  disliked: { icon: '👎', color: '#8b5cf6' },
  badReviews: { icon: '⭐', color: '#52525b' },
  outOfStock: { icon: '🚫', color: '#f59e0b' },
  other: { icon: '…', color: '#10b981' },
};

export const rejectedReasonKeys = rejectionReasonKeys.filter(
  (key): key is RejectedReasonKey => key !== '',
);
