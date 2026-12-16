import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readJsonFile, toCsv } from './fileTransfer.ts';

test('toCsv quotes text and keeps # and commas', () => {
  assert.equal(
    toCsv([
      ['a "b", #1', 2],
      ['x', 0.5],
    ]),
    '"a ""b"", #1",2\r\n"x",0.5',
  );
});

test('toCsv stops text from running as a formula', () => {
  assert.equal(toCsv([['=1+1']]), '"\'=1+1"');
});

test('readJsonFile returns null for broken files', async () => {
  const accept = (value: unknown) => value;
  assert.equal(await readJsonFile(new File(['{'], 'a.json'), accept), null);
  assert.deepEqual(
    await readJsonFile(new File(['{"a":1}'], 'a.json'), accept),
    { a: 1 },
  );
});
