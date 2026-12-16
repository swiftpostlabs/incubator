/** "24 Dec", in the browser's regional format rather than the site language. */
export const formatDay = (date: string): string =>
  new Date(`${date}T00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
