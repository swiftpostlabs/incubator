import { CURRENCY } from '../features/gifts';

/** Money always shows cents: "€12.50", "€13.00". */
export const formatMoney = (amount: number): string =>
  `${CURRENCY}${amount.toFixed(2)}`;
