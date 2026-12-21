export const CURRENCY = '€';

/** A variant names a brand, model, or shop: short enough for one line. */
export const VARIANT_TITLE_MAX = 40;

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

/**
 * Marks for an option among the others, set by the user or an AI. A fixed
 * set, so an AI's answer and the card agree on what each means.
 */
export const labelKeys = [
  'recommended',
  'bestValue',
  'safeBet',
  'premium',
  'original',
] as const;

export type LabelKey = (typeof labelKeys)[number];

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

// Each reason's icon is in StatusBadge, beside the markup that draws it.
export const REJECTION_REASONS: Record<RejectedReasonKey, { color: string }> = {
  hasIt: { color: '#3b82f6' },
  expensive: { color: '#e11d48' },
  disliked: { color: '#8b5cf6' },
  badReviews: { color: '#52525b' },
  outOfStock: { color: '#f59e0b' },
  other: { color: '#10b981' },
};

export const rejectedReasonKeys = rejectionReasonKeys.filter(
  (key): key is RejectedReasonKey => key !== '',
);
