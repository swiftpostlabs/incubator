import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { getPoolItems, linkItem, matchesItem } from './services/items.ts';
import {
  emptyStoredData,
  resolveGiftData,
  storeGiftData,
} from './services/pool.ts';
import { createRecipient } from './services/recipients.ts';
import { IdeaSchema } from './types.ts';
import type { GiftData } from './types.ts';

/** Two cards, the scarf on the first; then saved, so items exist. */
const pooled = (): GiftData => {
  const view: GiftData = {
    ...resolveGiftData(emptyStoredData()),
    themes: [{ id: 't1', name: 'Winter wear', notes: '', links: [] }],
    recipients: [
      createRecipient('Ada', 2026, {
        id: 'ada',
        ideas: [
          IdeaSchema.parse({
            id: 'scarf',
            title: 'Wool scarf',
            price: 30,
            themeId: 't1',
            selected: true,
            variants: [{ id: 'grey', title: 'Grey', price: 30 }],
          }),
        ],
      }),
      createRecipient('Bea', 2026, { id: 'bea', ideas: [] }),
      createRecipient('Bea', 2025, {
        id: 'bea25',
        ideas: [IdeaSchema.parse({ id: 'book', title: 'Atlas' })],
      }),
    ],
  };
  return resolveGiftData(storeGiftData(emptyStoredData(), view));
};

describe('gift pool page', () => {
  test('every item, by title, with the cards it is on', () => {
    const data = pooled();
    const items = getPoolItems(data);
    assert.deepEqual(
      items.map(({ item }) => item.title),
      ['Atlas', 'Wool scarf'],
    );
    const scarf = items[1];
    assert.equal(scarf?.theme?.name, 'Winter wear');
    assert.deepEqual(
      scarf?.uses.map(({ name, year, isSelected }) => [name, year, isSelected]),
      [['Ada', 2026, true]],
    );
  });

  test('merged items are left out', () => {
    const data = pooled();
    const merged = {
      ...data,
      items: data.items.map((item) =>
        item.title === 'Atlas' ? { ...item, mergedInto: 'x' } : item,
      ),
    };
    assert.equal(getPoolItems(merged).length, 1);
  });

  test('search matches title, variants and theme, whatever the case and accents', () => {
    const [atlas, scarf] = getPoolItems(pooled());
    assert.ok(scarf && atlas);
    assert.ok(matchesItem(scarf, 'WOOL'));
    assert.ok(matchesItem(scarf, 'grey'));
    assert.ok(matchesItem(scarf, 'winter scarf'));
    assert.ok(matchesItem(scarf, 'scárf'));
    assert.ok(!matchesItem(atlas, 'wool'));
    assert.ok(matchesItem(atlas, '  '));
  });

  test('linking puts the same item on a card, once, at its usual price', () => {
    const data = pooled();
    const scarfItem = data.items.find(({ title }) => title === 'Wool scarf');
    assert.ok(scarfItem);
    const linked = linkItem(data, scarfItem.id, ['ada', 'bea'], () => 'new');
    const bea = linked.recipients.find(({ id }) => id === 'bea');
    assert.equal(bea?.ideas.length, 1);
    assert.equal(bea?.ideas[0]?.itemId, scarfItem.id);
    assert.equal(bea?.ideas[0]?.price, 30);
    assert.equal(bea?.ideas[0]?.selected, true, 'the first option is ticked');
    assert.equal(bea?.ideas[0]?.variants[0]?.price, 30);
    assert.equal(
      linked.recipients.find(({ id }) => id === 'ada')?.ideas.length,
      1,
      'a card that has it keeps one',
    );
    // Saved, both cards share one item.
    const stored = storeGiftData(
      storeGiftData(emptyStoredData(), data),
      linked,
    );
    assert.equal(
      stored.items.filter(({ title }) => title === 'Wool scarf').length,
      1,
    );
    assert.equal(
      stored.recipients.find(({ id }) => id === 'bea')?.links[0]?.itemId,
      scarfItem.id,
    );
  });
});
