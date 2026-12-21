import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergeData } from '../../../../features/google-drive-sync/services/mergeData.ts';
import type { MergeAnswers } from '../../../../features/google-drive-sync/types.ts';
import { createGroup, dismissGroup } from './services/groups.ts';
import { giftMergeRules } from './services/mergeRules.ts';
import { parseGiftData } from './services/parseGiftData.ts';
import {
  emptyStoredData,
  resolveGiftData,
  storeGiftData,
} from './services/pool.ts';
import { addMembers, addReceived } from './services/received.ts';
import * as recipients from './services/recipients.ts';
import { addYear, importYear, setBudgetOffset } from './services/years.ts';
import { IdeaSchema, VariantSchema } from './types.ts';
import type { StoredGiftData } from './types.ts';
import type { GiftData, IdeaDraft } from './types.ts';

const draft = (title: string): IdeaDraft =>
  IdeaSchema.parse({ id: 'x', title });

const empty: GiftData = resolveGiftData(emptyStoredData());

/**
 * A copy as saved. Options the test built without an item show the item of
 * the same name in `shared`, as the app's own copies and groups would.
 */
const toStored = (data: GiftData, shared?: StoredGiftData) => {
  const byTitle = new Map(shared?.items.map((item) => [item.title, item.id]));
  return storeGiftData(shared ?? emptyStoredData(), {
    ...data,
    items: shared?.items ?? [],
    recipients: data.recipients.map((card) => ({
      ...card,
      ideas: card.ideas.map((idea) => ({
        ...idea,
        itemId: idea.itemId || (byTitle.get(idea.title) ?? ''),
      })),
    })),
  });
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
  budgetOffsets: { 2026: 300 },
  household: ['Gus'],
};

const merge = (
  local: GiftData,
  remote: GiftData,
  before: GiftData | null = base,
  answers: MergeAnswers = {},
) => {
  const { linked, whole, prepare } = giftMergeRules;
  const shared = toStored(before ?? empty);
  const { finish, ...copies } = prepare({
    base: before && shared,
    local: toStored(local, shared),
    remote: toStored(remote, shared),
  });
  const { data, conflicts } = mergeData({ ...copies, linked, whole, answers });
  const stored = parseGiftData(finish(data));
  assert.ok(stored);
  return { merged: resolveGiftData(stored), conflicts };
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

  test('regrouped here and changed there is one question about the cards', () => {
    const people = ['ada', 'bruno'];
    const withCarla = recipients.addRecipient(base, 'Carla', 2026);
    const carla = withCarla.recipients[2].id;
    const pair = createGroup(withCarla, people, 'Parents');
    const pairId = pair.recipients[1].id;
    const split = dismissGroup(pair, pairId);
    const cases: [before: GiftData, here: GiftData, there: GiftData][] = [
      // Grouped, and grouped with someone else.
      [withCarla, pair, createGroup(withCarla, ['ada', carla], 'Friends')],
      // Grouped, and a price changed.
      [
        withCarla,
        pair,
        recipients.updateIdea(withCarla, 'ada', 'Scarf', { price: 25 }),
      ],
      // Dismissed, and an option added.
      [
        pair,
        dismissGroup(pair, pairId),
        recipients.addIdea(pair, pairId, draft('Lamp')),
      ],
      // Dismissed and grouped again, and a pick undone.
      [
        pair,
        createGroup(
          split,
          split.recipients
            .filter(({ name }) => name !== 'Carla')
            .map(({ id }) => id),
          'Parents',
        ),
        recipients.toggleIdea(pair, pairId, 'Scarf'),
      ],
    ];
    for (const [before, here, there] of cases) {
      const { conflicts } = merge(here, there, before);
      assert.deepEqual(
        conflicts.map(({ path }) => path[0]),
        ['regrouped'],
      );
      for (const side of ['local', 'remote'] as const) {
        const merged = mergeCleanly(here, there, before, {
          [conflicts[0].key]: side,
        });
        const kept = side === 'local' ? here : there;
        // The test built its options without items; saving gave them one.
        const sort = (data: GiftData) =>
          [...data.recipients]
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((card) => ({
              ...card,
              ideas: card.ideas.map((idea) => ({ ...idea, itemId: '' })),
            }));
        assert.deepEqual(sort(merged), sort(kept));
      }
    }
  });

  test('an edit before grouping the same people on both devices is kept', () => {
    const edited = recipients.updateIdea(base, 'ada', 'Scarf', { price: 25 });
    const people = ['ada', 'bruno'];
    const merged = mergeCleanly(
      createGroup(base, people, 'Parents'),
      createGroup(edited, people, 'Parents'),
    );
    const { ideas } = getCard(merged, 'Parents');
    assert.deepEqual(
      ideas.map(({ title, price }) => [title, price]),
      [
        ['Scarf', 25],
        ['Mug', 0],
      ],
    );
  });

  test('links and variants added on each device are all kept', () => {
    const link = (id: string) => ({ id, label: '', url: `${id}.example` });
    const variant = VariantSchema.parse({ id: 'v1', title: 'Blue', price: 30 });
    const here = recipients.updateIdea(base, 'ada', 'Scarf', {
      links: [link('shop')],
    });
    const there = recipients.chooseVariant(
      recipients.updateIdea(base, 'ada', 'Scarf', {
        links: [link('review')],
        variants: [variant],
      }),
      'ada',
      'Scarf',
      'v1',
    );
    const scarf = getCard(mergeCleanly(here, there), 'Ada').ideas[0];
    assert.deepEqual(scarf.links.map(({ id }) => id).sort(), [
      'review',
      'shop',
    ]);
    assert.deepEqual([scarf.chosenVariant, scarf.price], ['v1', 30]);
  });

  test('a gift with a link added on both devices appears once', () => {
    const add = (data: GiftData, linkId: string) =>
      recipients.addIdea(data, 'bruno', {
        ...draft('Book'),
        links: [{ id: linkId, label: '', url: 'books.example' }],
      });
    const merged = mergeCleanly(add(base, 'x'), add(base, 'y'));
    const { ideas } = getCard(merged, 'Bruno');
    assert.equal(ideas.length, 1);
    assert.equal(ideas[0].links.length, 1);
  });

  test('two choices of people are a question, not a sum', () => {
    const pair = createGroup(base, ['ada', 'bruno'], 'Parents');
    const { id, ideas } = pair.recipients[0];
    const assign = (name: string) =>
      recipients.updateIdea(pair, id, ideas[0].id, { assignees: [name] });
    const before = recipients.updateIdea(pair, id, ideas[0].id, {
      assignees: null,
    });
    const { conflicts } = merge(assign('Ada'), assign('Bruno'), before);
    assert.deepEqual(
      conflicts.map(({ path }) => path.at(-1)),
      ['assignees'],
    );
  });

  test('a new option reopens a card marked as done elsewhere', () => {
    const done = recipients.updateRecipient(base, 'ada', (card) => ({
      ...card,
      isArchived: true,
    }));
    const added = recipients.addIdea(base, 'ada', draft('Map'));
    for (const merged of [
      mergeCleanly(done, added),
      mergeCleanly(added, done),
    ]) {
      assert.equal(getCard(merged, 'Ada').isArchived, false);
    }
    assert.equal(
      getCard(mergeCleanly(done, addYear(base, 2024)), 'Ada').isArchived,
      true,
    );
  });

  test('different years and names removed on each device all go', () => {
    const before = {
      ...base,
      manualYears: [2023, 2024],
      household: ['A', 'B'],
    };
    const merged = mergeCleanly(
      { ...before, manualYears: [2024], household: ['B'] },
      { ...before, manualYears: [2023], household: ['A'] },
      before,
    );
    assert.deepEqual([merged.manualYears, merged.household], [[], []]);
  });

  test('received gifts, our names, and budgets merge too', () => {
    const receive = (data: GiftData, title: string, receiver = 'Gus') =>
      addReceived(
        data,
        {
          title,
          date: '2026-12-25',
          receivers: [receiver],
          givers: ['Ada'],
          category: 'NONE',
          appreciation: 0,
          url: '',
          notes: '',
        },
        2026,
      );
    const here = receive(
      receive(addMembers(base, ['Hal']), 'Pen'),
      'Hat',
      'Hal',
    );
    const there = setBudgetOffset(
      receive(receive(addMembers(base, ['hal', 'Ivy']), 'Pen'), 'Jam'),
      2026,
      400,
    );
    const merged = mergeCleanly(here, there);
    assert.deepEqual(merged.household, ['Gus', 'hal', 'Ivy']);
    assert.deepEqual(
      merged.received.map(({ title, receivers }) => [title, ...receivers]),
      [
        ['Pen', 'Gus'],
        ['Jam', 'Gus'],
        ['Hat', 'hal'],
      ],
    );
    assert.equal(merged.budgetOffsets[2026], 400);
  });

  test('without an agreed copy, both are combined', () => {
    const here = {
      ...recipients.addRecipient(
        recipients.addRecipient(empty, 'Ada', 2026),
        'Carla',
        2026,
      ),
      budgetOffsets: {},
    };
    const merged = mergeCleanly(here, base, null);
    assert.deepEqual(titlesOf(merged, 'Ada'), ['Mug', 'Scarf']);
    assert.equal(merged.recipients.length, 3);
    // A new device has no change to the estimate, so the other's stays.
    assert.equal(merged.budgetOffsets[2026], 300);
  });
});
