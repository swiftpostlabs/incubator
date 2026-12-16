import { CURRENCY } from '../features/gifts';

/** "€12.50", or "€13" with 0 digits. */
export const formatMoney = (amount: number, digits = 2): string =>
  `${CURRENCY}${amount.toFixed(digits)}`;
