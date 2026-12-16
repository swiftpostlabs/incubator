type CsvCell = string | number;

/**
 * A leading = + - @ makes spreadsheets run text as a formula, so such text is
 * prefixed with an apostrophe.
 */
const toCsvCell = (cell: CsvCell): string => {
  if (typeof cell === 'number') {
    return String(cell);
  }
  const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return `"${safe.replaceAll('"', '""')}"`;
};

export const toCsv = (rows: CsvCell[][]): string =>
  rows.map((row) => row.map(toCsvCell).join(',')).join('\r\n');

const download = (content: string, type: string, fileName: string): void => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Revoking in the same tick can cancel the download in some browsers.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
};

export const downloadJson = (value: unknown, fileName: string): void => {
  download(JSON.stringify(value, null, 2), 'application/json', fileName);
};

/** Makes Excel read accents and € as UTF-8. */
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

export const downloadCsv = (rows: CsvCell[][], fileName: string): void => {
  download(BYTE_ORDER_MARK + toCsv(rows), 'text/csv;charset=utf-8', fileName);
};

/** Returns null when the file is not JSON or `parse` rejects it. */
export const readJsonFile = async <TValue>(
  file: File,
  parse: (value: unknown) => TValue | null,
): Promise<TValue | null> => {
  try {
    return parse(JSON.parse(await file.text()));
  } catch {
    return null;
  }
};
