import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { SharedCard } from './services/shareLink.ts';
import {
  clearShareVersions,
  readShareVersions,
  saveShareVersions,
} from './utils/shareVersions.ts';

const cardOf = (name: string, y = 2026): SharedCard => ({
  i: `!${name}`,
  n: name,
  y,
  p: [name],
  o: [{ i: '!gift', t: 'Gift' }],
});

beforeEach(() => {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
});

const known = () =>
  Object.entries(readShareVersions()).flatMap(([id, versions]) =>
    (versions ?? []).map(({ y }) => `${id} ${y}`),
  );

test('undoing a link forgets it and nothing else', () => {
  saveShareVersions([cardOf('ada', 2025)]);
  const forget = saveShareVersions([cardOf('ada')]);
  saveShareVersions([cardOf('bea')]);
  forget();
  assert.deepEqual(known().sort(), ['ada 2025', 'bea 2026']);
});

test('undoing a restore or a reset remembers them again', () => {
  saveShareVersions([cardOf('ada')]);
  const remember = clearShareVersions();
  assert.deepEqual(known(), []);
  saveShareVersions([cardOf('bea')]);
  remember();
  assert.deepEqual(known().sort(), ['ada 2026', 'bea 2026']);
});
