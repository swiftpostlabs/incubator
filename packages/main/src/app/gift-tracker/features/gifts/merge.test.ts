import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergeData } from '../../../../features/google-drive-sync/services/mergeData.ts';
import type { MergeAnswers } from '../../../../features/google-drive-sync/types.ts';
import { alignCopies } from './services/alignCopies.ts';
import { createGroup } from './services/groups.ts';
import { parseGiftData } from './services/parseGiftData.ts';
import { addMembers, addReceived } from './services/received.ts';
import * as recipients from './services/recipients.ts';
import { addYear, importYear, setYearBudget } from './services/years.ts';
import { IdeaSchema } from './types.ts';
import type { GiftData, IdeaDraft } from './types.ts';

const draft = (title: string): IdeaDraft =>
  IdeaSchema.parse({ id: 'x', title });

const empty: GiftData = {
  recipients: [],
  budgets: {},
  manualYears: [],
  household: [],
  received: [],
};

/** Ada has a selected Scarf and a Mug; Bruno has nothing yet. */
const base: GiftData = {
  ...empty,
  recipients: [
    recipients.createRecipient('Ada', 2026, {
      id: 'ada',
      ideas: ['Scarf', 'Mug'].map((title, index) =>
        IdeaSchema.parse({ id: title, title, selected: index === 0 }),
      ),
    }),
    recipients.createRecipient('Bruno', 2026, { id: 'bruno' }),
  ],
  budgets: { 2026: 300 },
  household: ['Gus'],
};

const merge = (
  local: GiftData,
  remote: GiftData,
  before: GiftData | null = base,
  answers: MergeAnswers = {},
) => {
  const { data, conflicts } = mergeData({
    ...alignCopies({ base: before, local, remote }),
    linked: [
      ['selected', 'rejectionReason'],
      ['date', 'year'],
    ],
    answers,
  });
  const merged = parseGiftData(data);
  assert.ok(merged);
  return { merged, conflicts };
};

const mergeCleanly = (...copies: Parameters<typeof merge>) => {
  const { merged, conflicts } = merge(...copies);
  assert.deepEqual(conflicts, []);
  return merged;
};

const getCard = (data: GiftData, name: string) => {
  const cards = data.recipients.filter((card) => card.name === name);
  assert.equal(cards.length, 1, `${cards.length} cards for ${name}`);
  return cards[0];
};

const titlesOf = (data: GiftData, name: string) =>
  getCard(data, name)
    .ideas.map(({ title }) => title)
    .sort();

describe('merging two devices', () => {
  test('keeps options, picks, and people from both', () => {
    const here = recipients.addIdea(
      recipients.toggleIdea(base, 'ada', 'Mug'),
      'ada',
      draft('Map'),
    );
    const there = recipients.addRecipient(
      recipients.addIdea(base, 'ada', draft('Lamp')),
      'Carla',
      2026,
    );
    for (const merged of [
      mergeCleanly(here, there),
      mergeCleanly(there, here),
    ]) {
      assert.deepEqual(titlesOf(merged, 'Ada'), [
        'Lamp',
        'Map',
        'Mug',
        'Scarf',
      ]);
      const mug = getCard(merged, 'Ada').ideas.find(({ id }) => id === 'Mug');
      assert.equal(mug?.selected, true);
      getCard(merged, 'Carla');
    }
  });

  test('combines different fields of one gift, and deletions', () => {
    const here = recipients.removeIdea(
      recipients.updateIdea(base, 'ada', 'Scarf', { price: 20 }),
      'ada',
      'Mug',
    );
    const there = recipients.removeRecipient(
      recipients.updateIdea(base, 'ada', 'Scarf', { notes: 'Blue' }),
      'bruno',
    );
    const merged = mergeCleanly(here, there);
    const [scarf, ...others] = getCard(merged, 'Ada').ideas;
    assert.deepEqual([scarf.price, scarf.notes], [20, 'Blue']);
    assert.equal(others.length, 0);
    assert.equal(merged.recipients.length, 1);
  });

  test('asks only about the fields both changed, and follows each answer', () => {
    const change = (price: number, notes: string) =>
      recipients.updateIdea(base, 'ada', 'Scarf', { price, notes });
    const here = addYear(change(10, 'Blue'), 2024);
    const there = change(15, 'Red');
    const { conflicts } = merge(here, there);
    assert.deepEqual(
      conflicts.map(({ path, local, remote }) => [path.at(-1), local, remote]),
      [
        ['price', 10, 15],
        ['notes', 'Blue', 'Red'],
      ],
    );
    assert.deepEqual(
      conflicts[0].entries.map((entry) => entry.name ?? entry.title),
      ['Ada', 'Scarf'],
    );
    const answers: MergeAnswers = {
      [conflicts[0].key]: 'local',
      [conflicts[1].key]: 'remote',
    };
    const merged = mergeCleanly(here, there, base, answers);
    const [scarf] = getCard(merged, 'Ada').ideas;
    assert.deepEqual([scarf.price, scarf.notes], [10, 'Red']);
    assert.deepEqual(merged.manualYears, [2024]);

    // A newer price is a new question; the answer about the notes stands.
    const again = merge(here, change(99, 'Red'), base, answers);
    assert.deepEqual(
      again.conflicts.map(({ remote }) => remote),
      [99],
    );
  });

  test('picked here and rejected there is one question', () => {
    const here = recipients.toggleIdea(base, 'ada', 'Mug');
    const there = recipients.updateIdea(base, 'ada', 'Mug', {
      rejectionReason: 'hasIt',
    });
    const { conflicts } = merge(here, there);
    assert.equal(conflicts.length, 1);
    const merged = mergeCleanly(here, there, base, {
      [conflicts[0].key]: 'remote',
    });
    const [, mug] = getCard(merged, 'Ada').ideas;
    assert.deepEqual([mug.selected, mug.rejectionReason], [false, 'hasIt']);
  });

  test('deleted here and changed there is a question about the whole', () => {
    const here = recipients.removeRecipient(base, 'ada');
    const there = recipients.addIdea(base, 'ada', draft('Lamp'));
    const [conflict, ...others] = merge(here, there).conflicts;
    assert.equal(others.length, 0);
    assert.deepEqual(conflict.path, ['recipients', 'ada']);
    assert.equal(conflict.local, undefined);
    const keep = mergeCleanly(here, there, base, { [conflict.key]: 'remote' });
    assert.deepEqual(titlesOf(keep, 'Ada'), ['Lamp', 'Mug', 'Scarf']);
    const drop = mergeCleanly(here, there, base, { [conflict.key]: 'local' });
    assert.deepEqual(
      drop.recipients.map(({ name }) => name),
      ['Bruno'],
    );
  });

  test('a person added on both devices gets one card', () => {
    const add = (name: string, title: string) => {
      const data = recipients.addRecipient(base, name, 2026);
      return recipients.addIdea(data, data.recipients[2].id, draft(title));
    };
    const merged = mergeCleanly(add('carla', 'Kite'), add('Carla', 'Book'));
    assert.deepEqual(titlesOf(merged, 'Carla'), ['Book', 'Kite']);
    const copied = mergeCleanly(
      importYear(base, 2026, 2027).data,
      importYear(base, 2026, 2027).data,
    );
    assert.equal(copied.recipients.length, 4);
  });

  test('the same group formed on both devices stays one', () => {
    const group = () => createGroup(base, ['ada', 'bruno'], 'Parents');
    const merged = mergeCleanly(group(), group());
    assert.deepEqual(titlesOf(merged, 'Parents'), ['Mug', 'Scarf']);
    assert.equal(merged.recipients.length, 1);
  });

  test('received gifts, our names, and budgets merge too', () => {
    const receive = (data: GiftData, title: string) =>
      addReceived(
        data,
        {
          title,
          date: '2026-12-25',
          receivers: ['Gus'],
          givers: ['Ada'],
          category: 'NONE',
          appreciation: 0,
          url: '',
          notes: '',
        },
        2026,
      );
    const here = receive(addMembers(base, ['Hal']), 'Pen');
    const there = setYearBudget(
      receive(receive(addMembers(base, ['hal', 'Ivy']), 'Pen'), 'Jam'),
      2026,
      400,
    );
    const merged = mergeCleanly(here, there);
    assert.deepEqual(merged.household, ['Gus', 'hal', 'Ivy']);
    assert.deepEqual(
      merged.received.map(({ title }) => title),
      ['Pen', 'Jam'],
    );
    assert.equal(merged.budgets[2026], 400);
  });

  test('without an agreed copy, both are combined', () => {
    const here = {
      ...recipients.addRecipient(
        recipients.addRecipient(empty, 'Ada', 2026),
        'Carla',
        2026,
      ),
      budgets: { 2026: 500 },
    };
    const merged = mergeCleanly(here, base, null);
    assert.deepEqual(titlesOf(merged, 'Ada'), ['Mug', 'Scarf']);
    assert.equal(merged.recipients.length, 3);
    // 500 is only the default of a new device.
    assert.equal(merged.budgets[2026], 300);
  });
});
