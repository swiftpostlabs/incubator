/** A price as typed, with a comma or a point; null when it is not one. */
export const parsePrice = (text: string): number | null => {
  const trimmed = text.trim();
  const price = Number(trimmed.replace(',', '.'));
  return trimmed !== '' && Number.isFinite(price) && price >= 0 ? price : null;
};
