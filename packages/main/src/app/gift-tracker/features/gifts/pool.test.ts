import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { mergeData } from '../../../../features/google-drive-sync/services/mergeData.ts';
import { giftMergeRules } from './services/mergeRules.ts';
import { parseGiftData } from './services/parseGiftData.ts';
import {
  countLinks,
  emptyStoredData,
  resolveGiftData,
  storeGiftData,
} from './services/pool.ts';
import {
  copyIdea,
  createRecipient,
  removeIdea,
  updateIdea,
} from './services/recipients.ts';
import { IdeaSchema, VariantSchema } from './types.ts';
import type { GiftData, Idea, StoredGiftData } from './types.ts';

const idea = (overrides: Partial<Idea> & { id: string }): Idea =>
  IdeaSchema.parse({ title: overrides.id, ...overrides });

const v7 = {
  schemaVersion: 7,
  recipients: [
    {
      id: 'ada',
      name: 'Ada',
      members: ['Ada'],
      year: 2026,
      ideas: [
        {
          id: 'scarf',
          title: 'Scarf',
          price: 30,
          category: 'CLOTHING',
          notes: 'Soft wool',
          selected: true,
          chosenVariant: 'grey',
          variants: [
            {
              id: 'grey',
              title: 'Grey',
              price: 30,
              likelihood: 8,
              category: 'CLOTHING',
            },
            { id: 'red', title: 'Red', price: 35, likelihood: 4 },
          ],
        },
        { id: 'mug', title: 'Mug', price: 12 },
      ],
    },
    { id: 'bruno', name: 'Bruno', members: ['Bruno'], year: 2026, ideas: [] },
  ],
  budgetOffsets: {},
  manualYears: [],
  household: [],
  received: [],
};

const load = () => {
  const stored = parseGiftData(v7);
  assert.ok(stored);
  return stored;
};

/** Applies an app change the way the page saves it. */
const change = (
  stored: StoredGiftData,
  update: (data: GiftData) => GiftData,
): StoredGiftData => storeGiftData(stored, update(resolveGiftData(stored)));

const optionOn = (stored: StoredGiftData, cardId: string, ideaId: string) => {
  const found = resolveGiftData(stored)
    .recipients.find(({ id }) => id === cardId)
    ?.ideas.find(({ id }) => id === ideaId);
  assert.ok(found, `no ${ideaId} on ${cardId}`);
  return found;
};

describe('the pool of items', () => {
  test('older data moves into the pool the same way on every device', () => {
    const stored = load();
    assert.deepEqual(parseGiftData(structuredClone(v7)), stored);
    assert.deepEqual(
      stored.items.map(({ id }) => id),
      ['it~ada~scarf', 'it~ada~mug'],
    );
    assert.deepEqual(parseGiftData(JSON.parse(JSON.stringify(stored))), stored);
  });

  test('the options read the same after the move', () => {
    const scarf = optionOn(load(), 'ada', 'scarf');
    assert.equal(scarf.price, 30);
    assert.equal(scarf.selected, true);
    assert.equal(scarf.notes, 'Soft wool');
    assert.equal(scarf.personNotes, '');
    assert.deepEqual(
      scarf.variants.map(({ title, price, likelihood }) => [
        title,
        price,
        likelihood,
      ]),
      [
        ['Grey', 30, 8],
        ['Red', 35, 4],
      ],
    );
  });

  test('a copy for someone else shows the same item', () => {
    let stored = load();
    stored = change(stored, (data) =>
      copyIdea(data, optionOn(stored, 'ada', 'mug'), ['bruno']),
    );
    const copy = resolveGiftData(stored).recipients[1].ideas[0];
    assert.equal(copy.itemId, 'it~ada~mug');
    assert.equal(stored.items.length, 2);
    assert.equal(countLinks(resolveGiftData(stored)).get('it~ada~mug'), 2);

    // A new name shows on both cards; a price stays with its card.
    stored = change(stored, (data) =>
      updateIdea(data, 'bruno', copy.id, { title: 'Big mug', price: 20 }),
    );
    assert.equal(optionOn(stored, 'ada', 'mug').title, 'Big mug');
    assert.equal(optionOn(stored, 'ada', 'mug').price, 12);
    assert.equal(optionOn(stored, 'bruno', copy.id).price, 20);
  });

  test("a person's notes stay on their card", () => {
    let stored = load();
    stored = change(stored, (data) =>
      copyIdea(data, optionOn(stored, 'ada', 'mug'), ['bruno']),
    );
    const copyId = resolveGiftData(stored).recipients[1].ideas[0].id;
    stored = change(stored, (data) =>
      updateIdea(data, 'ada', 'mug', { personNotes: 'Likes blue' }),
    );
    assert.equal(optionOn(stored, 'ada', 'mug').personNotes, 'Likes blue');
    assert.equal(optionOn(stored, 'bruno', copyId).personNotes, '');
  });

  test('choosing a variant does not change the item for other cards', () => {
    let stored = load();
    stored = change(stored, (data) =>
      updateIdea(data, 'ada', 'scarf', {
        variants: [
          ...optionOn(stored, 'ada', 'scarf').variants,
          VariantSchema.parse({ id: 'kids', title: 'Kids', category: 'TOYS' }),
        ],
      }),
    );
    stored = change(stored, (data) =>
      updateIdea(data, 'ada', 'scarf', { chosenVariant: 'kids' }),
    );
    assert.equal(optionOn(stored, 'ada', 'scarf').category, 'TOYS');
    assert.equal(stored.items[0].category, 'CLOTHING');
    stored = change(stored, (data) =>
      updateIdea(data, 'ada', 'scarf', { chosenVariant: '' }),
    );
    assert.equal(optionOn(stored, 'ada', 'scarf').category, 'CLOTHING');
  });

  test('removing an option keeps its item in the pool', () => {
    let stored = load();
    stored = change(stored, (data) => removeIdea(data, 'ada', 'mug'));
    assert.equal(resolveGiftData(stored).recipients[0].ideas.length, 1);
    assert.ok(stored.items.some(({ id }) => id === 'it~ada~mug'));
  });

  test('an option left without a name leaves no item behind', () => {
    let stored = load();
    stored = change(stored, (data) => ({
      ...data,
      recipients: data.recipients.map((card) =>
        card.id === 'bruno' ?
          { ...card, ideas: [idea({ id: 'new', title: '' })] }
        : card,
      ),
    }));
    assert.equal(stored.items.length, 3);
    stored = change(stored, (data) => removeIdea(data, 'bruno', 'new'));
    assert.equal(stored.items.length, 2);
  });

  test('one card links an item once', () => {
    const scarf = optionOn(load(), 'ada', 'scarf');
    const stored = change(load(), (data) => ({
      ...data,
      recipients: data.recipients.map((card) =>
        card.id === 'ada' ?
          { ...card, ideas: [...card.ideas, { ...scarf, id: 'again' }] }
        : card,
      ),
    }));
    const ids = resolveGiftData(stored).recipients[0].ideas.map(
      ({ itemId }) => itemId,
    );
    assert.equal(new Set(ids).size, ids.length);
  });

  test('a card with nothing yet saves without items', () => {
    const stored = storeGiftData(emptyStoredData(), {
      ...resolveGiftData(emptyStoredData()),
      recipients: [createRecipient('Ada', 2026, { id: 'ada' })],
    });
    assert.deepEqual(stored.items, []);
    assert.deepEqual(stored.recipients[0].links, []);
  });

  test('an item renamed on one device and its price changed on the other keeps both', () => {
    const before = load();
    let local = change(before, (data) =>
      copyIdea(data, optionOn(before, 'ada', 'mug'), ['bruno']),
    );
    const copyId = resolveGiftData(local).recipients[1].ideas[0].id;
    local = change(local, (data) =>
      updateIdea(data, 'ada', 'mug', { price: 15 }),
    );
    const remote = change(before, (data) =>
      updateIdea(data, 'ada', 'mug', { title: 'Big mug' }),
    );
    const { linked, whole, prepare } = giftMergeRules;
    const { finish, ...copies } = prepare({ base: before, local, remote });
    const { data, conflicts } = mergeData({ ...copies, linked, whole });
    assert.deepEqual(conflicts, []);
    const merged = parseGiftData(finish(data));
    assert.ok(merged);
    assert.equal(optionOn(merged, 'ada', 'mug').title, 'Big mug');
    assert.equal(optionOn(merged, 'ada', 'mug').price, 15);
    // The copy made here shows the item's new name too.
    assert.equal(optionOn(merged, 'bruno', copyId).title, 'Big mug');
    assert.equal(merged.items.length, 2);
  });
});
