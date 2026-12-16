import { z } from 'zod';
import { SyncError } from '../types.ts';

const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

const FileListSchema = z.object({
  files: z.array(z.object({ id: z.string() })),
});
const FileSchema = z.object({ id: z.string() });

export interface DriveClient {
  findFile: (name: string) => Promise<string | null>;
  readFile: (fileId: string) => Promise<string>;
  /** Creates the file when `fileId` is null. Returns its id. */
  writeFile: (
    name: string,
    content: string,
    fileId: string | null,
  ) => Promise<string>;
}

/** Reads and writes the app's own hidden Drive folder, and nothing else. */
export const createDriveClient = (accessToken: string): DriveClient => {
  const request = async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${accessToken}`);
    const response = await fetch(url, { ...init, headers, cache: 'no-store' });
    if (response.status === 401) {
      throw new SyncError('expired', 'The Google session has expired.');
    }
    if (!response.ok) {
      throw new SyncError(
        'request',
        `Google Drive answered ${response.status}.`,
      );
    }
    return response;
  };

  return {
    findFile: async (name) => {
      const params = new URLSearchParams({
        spaces: 'appDataFolder',
        q: `name = '${name.replace(/['\\]/g, '\\$&')}' and trashed = false`,
        // Two devices can each create the file; all must then pick the same.
        orderBy: 'createdTime',
        fields: 'files(id)',
      });
      const response = await request(`${FILES_URL}?${params.toString()}`);
      const { files } = FileListSchema.parse(await response.json());
      return files[0]?.id ?? null;
    },

    readFile: async (fileId) => {
      const response = await request(
        `${FILES_URL}/${encodeURIComponent(fileId)}?alt=media`,
      );
      return response.text();
    },

    writeFile: async (name, content, fileId) => {
      if (fileId !== null) {
        await request(
          `${UPLOAD_URL}/${encodeURIComponent(fileId)}?uploadType=media`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: content,
          },
        );
        return fileId;
      }
      const boundary = `boundary-${crypto.randomUUID()}`;
      const body = [
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        JSON.stringify({ name, parents: ['appDataFolder'] }),
        `--${boundary}`,
        'Content-Type: application/json',
        '',
        content,
        `--${boundary}--`,
      ].join('\r\n');
      const response = await request(
        `${UPLOAD_URL}?uploadType=multipart&fields=id`,
        {
          method: 'POST',
          headers: {
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body,
        },
      );
      return FileSchema.parse(await response.json()).id;
    },
  };
};
