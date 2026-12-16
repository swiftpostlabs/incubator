import { SavedFileSchema, SyncError } from '../types.ts';
import type {
  MergeAnswers,
  SyncBase,
  SyncConflict,
  SyncSide,
} from '../types.ts';
import type { DriveClient } from './driveClient.ts';
import { mergeData } from './mergeData.ts';

export interface SyncFormat<TData> {
  fileName: string;
  /** Raise it when older versions of the app would lose or misread data. */
  version: number;
  parse: (stored: unknown) => TData | null;
  /** True when there is nothing to lose by replacing the data. */
  isEmpty: (data: TData) => boolean;
  merge?: MergeRules<TData>;
}

export interface MergeRules<TData> {
  /** Fields that only make sense together, so a merge never mixes them. */
  linked?: string[][];
  /** Fields that are one choice, even when they hold a list. */
  whole?: string[];
  /**
   * Changes the copies before a merge, for example to give what both sides added
   * separately the same id. `finish` turns the result into the page's data.
   */
  prepare?: (copies: MergeCopies<TData>) => {
    base: unknown;
    local: unknown;
    remote: unknown;
    finish: (merged: unknown) => unknown;
  };
}

export interface MergeCopies<TData> {
  /** null when the two sides never agreed on a copy. */
  base: TData | null;
  local: TData;
  remote: TData;
}

interface Options<TData> {
  drive: DriveClient;
  format: SyncFormat<TData>;
  /** Read after the download, so changes made meanwhile count. */
  getLocal: () => TData;
  base: SyncBase | null;
  /** Answers to single conflicts. */
  answers?: MergeAnswers;
  /** The whole copy the user chose, and the Drive copy the question was about. */
  keep?: { side: SyncSide; savedAt: string };
  /** The user agreed to delete the data in Drive as well. */
  mayEmptyDrive?: () => boolean;
}

export type SyncResult<TData> =
  | { kind: 'unchanged' | 'uploaded'; base: SyncBase }
  /** `merged`: holds changes that Drive does not have yet, so sync again. */
  | { kind: 'downloaded' | 'merged'; base: SyncBase; data: TData }
  | ({ kind: 'conflict' } & SyncConflict);

/** The same data always gives the same text, whatever its key order was. */
export const toComparableText = <TData>(
  data: TData,
  parse: SyncFormat<TData>['parse'],
): string => JSON.stringify(parse(data) ?? data);

/** An older page may have written the text, before fields were added. */
const readBaseText = <TData>(
  text: string,
  parse: SyncFormat<TData>['parse'],
): TData | null => {
  try {
    return parse(JSON.parse(text));
  } catch {
    return null;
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
 * they last agreed on: if one side changed it wins, and if both did their changes
 * are merged. What cannot be merged is reported as a conflict, and then nothing
 * changes. A file it cannot read is never overwritten, and one with data is never
 * emptied without asking: the data here may be lost rather than deleted.
 */
export const syncOnce = async <TData>({
  drive,
  format,
  getLocal,
  base,
  answers,
  keep,
  mayEmptyDrive = () => false,
}: Options<TData>): Promise<SyncResult<TData>> => {
  const fileId = await drive.findFile(format.fileName);
  const remote =
    fileId === null ? null : (
      readSavedFile(await drive.readFile(fileId), format)
    );

  // Parsed like the other copies, since they are compared as text.
  const stored = getLocal();
  const local = format.parse(stored) ?? stored;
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
    reason: wouldEmptyDrive ? 'emptyDevice' : 'otherFile',
    items: [],
  };
  if (keep !== undefined) {
    if (keep.side === 'remote') {
      return download;
    }
    // Another device saved since the question was asked: ask again.
    return keep.savedAt === remote.savedAt ? upload() : conflict;
  }
  // Another file means another account, so the old copy says nothing here.
  const isOtherFile = base !== null && base.fileId !== fileId;
  const agreedData =
    isOtherFile || base === null || base.text === null ?
      null
    : readBaseText(base.text, format.parse);
  const baseText = agreedData && toComparableText(agreedData, format.parse);
  if (baseText === null) {
    if (format.isEmpty(local)) {
      return download;
    }
  } else if (localText === baseText) {
    return download;
  } else if (remoteText === baseText && (!wouldEmptyDrive || mayEmptyDrive())) {
    return upload();
  }
  if (isOtherFile || wouldEmptyDrive) {
    return conflict;
  }

  const copies = { base: agreedData, local, remote: remote.data };
  const { linked, whole, prepare } = format.merge ?? {};
  const prepared = prepare?.(copies);
  const { data, conflicts } = mergeData({
    ...(prepared ?? copies),
    linked,
    whole,
    answers,
  });
  if (conflicts.length > 0) {
    return {
      kind: 'conflict',
      savedAt: remote.savedAt,
      reason: 'sameItems',
      items: conflicts,
    };
  }
  const merged = format.parse(prepared ? prepared.finish(data) : data);
  return merged === null ? conflict : (
      { kind: 'merged', base: agreed, data: merged }
    );
};
