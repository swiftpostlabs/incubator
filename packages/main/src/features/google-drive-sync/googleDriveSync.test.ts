import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createDriveClient } from './services/driveClient.ts';
import type { DriveClient } from './services/driveClient.ts';
import { sessionStore } from './services/sessionStore.ts';
import { mergeData } from './services/mergeData.ts';
import { syncOnce } from './services/syncOnce.ts';
import type { SyncFormat } from './services/syncOnce.ts';
import { SyncError } from './types.ts';
import type { MergeAnswers } from './types.ts';

interface Note {
  text: string;
  tags: string[];
}

const format: SyncFormat<Note> = {
  fileName: 'note.json',
  version: 2,
  parse: (stored) => {
    const note = stored as Partial<Note> | null;
    return typeof note?.text === 'string' ?
        { text: note.text, tags: note.tags ?? [] }
      : null;
  },
  isEmpty: ({ text }) => text === '',
};

const note = (text: string): Note => ({ text, tags: [] });
const textOf = (text: string) => JSON.stringify(note(text));
const save = (data: unknown, version = 2) =>
  JSON.stringify({ version, savedAt: '2026-01-02T03:04:05.000Z', data });

const createFakeDrive = (content: string | null) => {
  const state = { content, writes: 0 };
  const drive: DriveClient = {
    findFile: () => Promise.resolve(state.content === null ? null : 'file-1'),
    readFile: () => Promise.resolve(state.content ?? ''),
    writeFile: (_name, next) => {
      state.content = next;
      state.writes += 1;
      return Promise.resolve('file-1');
    },
  };
  return { state, drive };
};

interface Scenario {
  remote: string | null;
  local: string;
  base?: { fileId: string; text: string | null } | null;
  answers?: MergeAnswers;
  keep?: { side: 'local' | 'remote'; savedAt: string };
  mayEmptyDrive?: boolean;
}

const run = async ({
  remote,
  local,
  base = null,
  answers,
  keep,
  mayEmptyDrive = false,
}: Scenario) => {
  const { state, drive } = createFakeDrive(remote);
  const result = await syncOnce({
    drive,
    format,
    getLocal: () => note(local),
    base,
    answers,
    keep,
    mayEmptyDrive: () => mayEmptyDrive,
  });
  return { result, state };
};

const base = { fileId: 'file-1', text: textOf('old') };

describe('syncOnce', () => {
  it('creates the file on first use', async () => {
    const { result, state } = await run({ remote: null, local: 'mine' });
    assert.equal(result.kind, 'uploaded');
    const saved = JSON.parse(state.content ?? '') as Record<string, unknown>;
    assert.equal(saved.version, 2);
    assert.deepEqual(saved.data, note('mine'));
  });

  it('fills an empty device from Drive', async () => {
    const { result, state } = await run({
      remote: save(note('theirs')),
      local: '',
    });
    assert.equal(result.kind, 'downloaded');
    assert.equal(state.writes, 0);
  });

  it('uploads when only this device changed', async () => {
    for (const local of ['new']) {
      const { result } = await run({ remote: save(note('old')), local, base });
      assert.equal(result.kind, 'uploaded');
    }
  });

  it('downloads when only Drive changed', async () => {
    const { result } = await run({
      remote: save(note('new')),
      local: 'old',
      base,
    });
    assert.equal(result.kind, 'downloaded');
    assert.deepEqual(result.kind === 'downloaded' && result.data, note('new'));
  });

  it('reports a conflict when both changed, and writes nothing', async () => {
    const { result, state } = await run({
      remote: save(note('theirs')),
      local: 'mine',
      base,
    });
    assert.ok(result.kind === 'conflict');
    assert.equal(result.reason, 'sameItems');
    const [{ key, path, local, remote }, ...others] = result.items;
    assert.deepEqual([path, local, remote], [['text'], 'mine', 'theirs']);
    assert.equal(others.length, 0);
    assert.equal(state.writes, 0);

    const answered = await run({
      remote: save(note('theirs')),
      local: 'mine',
      base,
      answers: { [key]: 'local' },
    });
    assert.ok(answered.result.kind === 'merged');
    assert.deepEqual(answered.result.data, note('mine'));
    // Next time only this device has changes, so they are uploaded.
    const next = await run({
      remote: save(note('theirs')),
      local: 'mine',
      base: answered.result.base,
    });
    assert.equal(next.result.kind, 'uploaded');
  });

  it('compares data whatever the order of its keys', async () => {
    const { drive } = createFakeDrive(save({ text: 'old', tags: ['new'] }));
    const result = await syncOnce({
      drive,
      format,
      getLocal: () => ({ tags: [], text: 'mine' }),
      base: { fileId: 'file-1', text: '{"tags":[],"text":"old"}' },
    });
    assert.equal(result.kind, 'merged');
  });

  it('merges changes that do not touch each other', async () => {
    const theirs = { text: 'old', tags: ['new'] };
    const { result, state } = await run({
      remote: save(theirs),
      local: 'mine',
      base,
    });
    assert.ok(result.kind === 'merged');
    assert.deepEqual(result.data, { text: 'mine', tags: ['new'] });
    assert.equal(result.base.text, JSON.stringify(theirs));
    assert.equal(state.writes, 0);
  });

  it('follows the choice of a whole copy', async () => {
    const savedAt = '2026-01-02T03:04:05.000Z';
    const scenario = { remote: save(note('theirs')), local: 'mine', base };
    const local = await run({ ...scenario, keep: { side: 'local', savedAt } });
    assert.equal(local.result.kind, 'uploaded');
    const remote = await run({
      ...scenario,
      keep: { side: 'remote', savedAt },
    });
    assert.equal(remote.result.kind, 'downloaded');
    assert.equal(remote.state.writes, 0);
  });

  it('asks when the last sync was with another account', async () => {
    const { result } = await run({
      remote: save(note('theirs')),
      local: 'old',
      base: { ...base, fileId: 'other-account-file' },
    });
    assert.equal(result.kind === 'conflict' && result.reason, 'otherFile');
  });

  it('never empties the Drive file without asking', async () => {
    const remote = save(note('old'));
    for (const lastSync of [base, { fileId: 'file-1', text: textOf('x') }]) {
      const { result, state } = await run({
        remote,
        local: '',
        base: lastSync,
      });
      assert.equal(result.kind === 'conflict' && result.reason, 'emptyDevice');
      assert.equal(state.writes, 0);
    }
    const agreed = await run({ remote, local: '', base, mayEmptyDrive: true });
    assert.equal(agreed.result.kind, 'uploaded');
  });

  it('trusts Drive when this device lost what it had', async () => {
    const lost = { fileId: 'file-1', text: null };
    const remote = save(note('old'));
    const empty = await run({ remote, local: '', base: lost });
    assert.equal(empty.result.kind, 'downloaded');
    const edited = await run({ remote, local: 'new', base: lost });
    assert.equal(edited.result.kind, 'conflict');
    assert.equal(edited.state.writes, 0);
  });

  it('asks again when Drive changed after the question', async () => {
    const { result, state } = await run({
      remote: save(note('newer')),
      local: 'mine',
      base: { ...base, fileId: 'other-account-file' },
      keep: { side: 'local', savedAt: '2026-01-01T00:00:00.000Z' },
    });
    assert.equal(result.kind, 'conflict');
    assert.equal(state.writes, 0);
  });

  it('compares with a copy saved before a field was added', async () => {
    const { result } = await run({
      remote: save(note('new')),
      local: 'old',
      base: { fileId: 'file-1', text: '{"text":"old"}' },
    });
    assert.equal(result.kind, 'downloaded');
  });

  it('ignores key order', async () => {
    const { result } = await run({
      remote: save({ tags: [], text: 'same' }),
      local: 'same',
    });
    assert.equal(result.kind, 'unchanged');
  });

  it('never overwrites a file it cannot read', async () => {
    const cases = [
      ['not json', 'unreadable'],
      ['{}', 'unreadable'],
      [save({ nope: 1 }), 'unreadable'],
      [save(note('x'), 3), 'newerVersion'],
    ] as const;
    for (const [remote, code] of cases) {
      const { state, drive } = createFakeDrive(remote);
      await assert.rejects(
        syncOnce({
          drive,
          format,
          getLocal: () => note('mine'),
          base: null,
          keep: { side: 'local', savedAt: '' },
        }),
        (error) => error instanceof SyncError && error.code === code,
      );
      assert.equal(state.writes, 0);
    }
  });

  it('counts changes made while downloading', async () => {
    let local = note('old');
    const { drive } = createFakeDrive(save(note('theirs')));
    const result = await syncOnce({
      drive: {
        ...drive,
        readFile: (id) => {
          local = note('typed meanwhile');
          return drive.readFile(id);
        },
      },
      format,
      getLocal: () => local,
      base,
    });
    assert.equal(result.kind, 'conflict');
  });
});

describe('mergeData', () => {
  const merge = (base: unknown, local: unknown, remote: unknown) => {
    const { data, conflicts } = mergeData({ base, local, remote });
    return { data, asked: conflicts.map(({ path }) => path.join('.')) };
  };

  it('merges plain lists by what was added and removed', () => {
    assert.deepEqual(merge(['a', 'b'], ['b', 'c'], ['a', 'b', 'd']), {
      data: ['b', 'd', 'c'],
      asked: [],
    });
  });

  it('asks about a list that is one choice', () => {
    const copies = {
      base: { l: ['a'] },
      local: { l: ['b'] },
      remote: { l: [] },
    };
    assert.deepEqual(mergeData(copies).data, { l: ['b'] });
    const { conflicts } = mergeData({ ...copies, whole: ['l'] });
    assert.deepEqual(
      conflicts.map(({ path }) => path),
      [['l']],
    );
  });

  it('asks about a list as a whole when its ids are unusable', () => {
    for (const bad of [{ n: 1 }, { id: 'x', n: 1 }]) {
      const listOf = (n: number) => ({ l: [bad, { ...bad, n }] });
      assert.deepEqual(merge({ l: [] }, listOf(2), listOf(3)).asked, ['l']);
    }
  });

  it('treats a removed key like a removed entry', () => {
    const before = { a: 1, b: 1 };
    assert.deepEqual(merge(before, { b: 1 }, { a: 1, b: 2 }), {
      data: { b: 2 },
      asked: [],
    });
    assert.deepEqual(merge(before, { b: 1 }, { a: 2, b: 1 }).asked, ['a']);
  });
});

describe('sessionStore', () => {
  const items = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    },
  });
  afterEach(() => {
    items.clear();
  });

  it('returns a token that is still valid', () => {
    sessionStore.write({ token: 'a', expiresAt: Date.now() + 3_600_000 });
    assert.equal(sessionStore.read(), 'a');
  });

  it('removes a token that expired, is about to, or is malformed', () => {
    for (const stored of [
      JSON.stringify({ token: 'a', expiresAt: Date.now() - 1 }),
      JSON.stringify({ token: 'a', expiresAt: Date.now() + 1000 }),
      'nonsense',
    ]) {
      items.set('google-drive-sync.session', stored);
      assert.equal(sessionStore.read(), null);
      assert.equal(items.size, 0);
    }
  });
});

describe('createDriveClient', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const mockFetch = (status: number, body: unknown) => {
    const calls: { url: URL; init: RequestInit }[] = [];
    globalThis.fetch = (url, init = {}) => {
      calls.push({ url: new URL(url as string), init });
      return Promise.resolve(Response.json(body, { status }));
    };
    return calls;
  };

  it('looks only in the hidden app folder', async () => {
    const calls = mockFetch(200, { files: [{ id: 'a' }, { id: 'b' }] });
    const id = await createDriveClient('token').findFile("it's.json");
    assert.equal(id, 'a');
    assert.equal(calls[0].url.searchParams.get('spaces'), 'appDataFolder');
    assert.match(calls[0].url.searchParams.get('q') ?? '', /it\\'s\.json/);
    const headers = new Headers(calls[0].init.headers);
    assert.equal(headers.get('Authorization'), 'Bearer token');
  });

  it('creates in the app folder and updates in place', async () => {
    const calls = mockFetch(200, { id: 'new' });
    const client = createDriveClient('token');
    assert.equal(await client.writeFile('n.json', '{"a":1}', null), 'new');
    assert.equal(calls[0].init.method, 'POST');
    assert.match(calls[0].init.body as string, /"appDataFolder"/);
    assert.match(calls[0].init.body as string, /\{"a":1\}/);
    assert.equal(await client.writeFile('n.json', '{}', 'old'), 'old');
    assert.equal(calls[1].init.method, 'PATCH');
    assert.equal(calls[1].init.body, '{}');
  });

  it('tells an expired session from other failures', async () => {
    const codes = { 401: 'expired', 403: 'request', 500: 'request' };
    for (const [status, code] of Object.entries(codes)) {
      mockFetch(Number(status), {});
      await assert.rejects(
        createDriveClient('token').findFile('n.json'),
        (error) => error instanceof SyncError && error.code === code,
      );
    }
  });
});
