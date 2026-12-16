import { SavedFileSchema, SyncError } from '../types.ts';
import type { SyncBase, SyncConflict, SyncSide } from '../types.ts';
import type { DriveClient } from './driveClient.ts';

export interface SyncFormat<TData> {
  fileName: string;
  /** Raise it when older versions of the app would lose or misread data. */
  version: number;
  parse: (stored: unknown) => TData | null;
  /** True when there is nothing to lose by replacing the data. */
  isEmpty: (data: TData) => boolean;
}

interface Options<TData> {
  drive: DriveClient;
  format: SyncFormat<TData>;
  /** Read after the download, so changes made meanwhile count. */
  getLocal: () => TData;
  base: SyncBase | null;
  /** The user's answer to a conflict, and the Drive copy it was about. */
  keep?: { side: SyncSide; savedAt: string };
  /** The user agreed to delete the data in Drive as well. */
  mayEmptyDrive?: () => boolean;
}

export type SyncResult<TData> =
  | { kind: 'unchanged' | 'uploaded'; base: SyncBase }
  | { kind: 'downloaded'; base: SyncBase; data: TData }
  | ({ kind: 'conflict' } & SyncConflict);

/** The same data always gives the same text, whatever its key order was. */
export const toComparableText = <TData>(
  data: TData,
  parse: SyncFormat<TData>['parse'],
): string => JSON.stringify(parse(data) ?? data);

/** An older page may have written the text, before fields were added. */
const upgradeText = <TData>(
  text: string,
  parse: SyncFormat<TData>['parse'],
): string => {
  try {
    return toComparableText(JSON.parse(text) as TData, parse);
  } catch {
    return text;
  }
};

const readSavedFile = <TData>(text: string, format: SyncFormat<TData>) => {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new SyncError('unreadable', 'The Drive file is not JSON.');
  }
  const file = SavedFileSchema.safeParse(json);
  if (!file.success) {
    throw new SyncError('unreadable', 'The Drive file has another format.');
  }
  if (file.data.version > format.version) {
    throw new SyncError('newerVersion', 'A newer app wrote the Drive file.');
  }
  const data = format.parse(file.data.data);
  if (data === null) {
    throw new SyncError('unreadable', 'The data in the Drive file is invalid.');
  }
  return { data, savedAt: file.data.savedAt };
};

/**
 * Brings this device and Drive to the same data. Compares both with the copy
 * they last agreed on: if one side changed it wins, and if both did it reports
 * a conflict and changes nothing. A file it cannot read is never overwritten, and
 * one with data is never emptied without asking: the data here may be lost rather
 * than deleted.
 */
export const syncOnce = async <TData>({
  drive,
  format,
  getLocal,
  base,
  keep,
  mayEmptyDrive = () => false,
}: Options<TData>): Promise<SyncResult<TData>> => {
  const fileId = await drive.findFile(format.fileName);
  const remote =
    fileId === null ? null : (
      readSavedFile(await drive.readFile(fileId), format)
    );

  const local = getLocal();
  const localText = toComparableText(local, format.parse);

  const upload = async (): Promise<SyncResult<TData>> => {
    const content = JSON.stringify({
      version: format.version,
      savedAt: new Date().toISOString(),
      data: JSON.parse(localText) as unknown,
    });
    const id = await drive.writeFile(format.fileName, content, fileId);
    return { kind: 'uploaded', base: { fileId: id, text: localText } };
  };

  if (fileId === null || remote === null) {
    return upload();
  }

  const remoteText = toComparableText(remote.data, format.parse);
  const agreed: SyncBase = { fileId, text: remoteText };
  if (remoteText === localText) {
    return { kind: 'unchanged', base: agreed };
  }

  const download: SyncResult<TData> = {
    kind: 'downloaded',
    base: agreed,
    data: remote.data,
  };
  const wouldEmptyDrive = format.isEmpty(local) && !format.isEmpty(remote.data);
  const conflict: SyncResult<TData> = {
    kind: 'conflict',
    savedAt: remote.savedAt,
    reason: wouldEmptyDrive ? 'emptyDevice' : 'bothChanged',
  };
  if (keep !== undefined) {
    if (keep.side === 'remote') {
      return download;
    }
    // Another device saved since the question was asked: ask again.
    return keep.savedAt === remote.savedAt ? upload() : conflict;
  }
  // Another file means another account, so the old copy says nothing here.
  const baseText =
    base?.fileId === fileId && base.text !== null ?
      upgradeText(base.text, format.parse)
    : null;
  if (baseText === null) {
    if (format.isEmpty(local)) {
      return download;
    }
  } else if (localText === baseText) {
    return download;
  } else if (remoteText === baseText && (!wouldEmptyDrive || mayEmptyDrive())) {
    return upload();
  }
  return conflict;
};
