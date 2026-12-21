import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  emptyStoredData,
  resolveGiftData,
  storeGiftData,
} from './services/pool.ts';
import { createRecipient } from './services/recipients.ts';
import {
  addSharedCard,
  decodeSharedCard,
  encodeSharedCard,
  expandId,
  fromSharedCard,
  mergeSharedCard,
  shortenId,
  toSharedCard,
} from './services/share.ts';
import type { SharedCard } from './services/share.ts';
import { IdeaSchema } from './types.ts';
import type { GiftData, StoredGiftData } from './types.ts';

const CARD = '1b4e28ba-2fa1-11d2-883f-0016d3cca427';
const SCARF = '6fa459ea-ee8a-3ca4-894e-db77e160355e';
const BOOK = '16fd2706-8baf-433b-82eb-8c7fada847da';

/** Ada's card, saved, so items exist. */
const stored = (): StoredGiftData =>
  storeGiftData(emptyStoredData(), {
    ...resolveGiftData(emptyStoredData()),
    themes: [{ id: 't1', name: 'Winter wear', notes: '', links: [] }],
    recipients: [
      createRecipient('Ada', 2026, {
        id: CARD,
        notes: 'Size M',
        targetBudget: 80,
        ideas: [
          IdeaSchema.parse({
            id: SCARF,
            title: 'Wool scarf',
            price: 30,
            qty: 2,
            likelihood: 8,
            selected: true,
            themeId: 't1',
            labels: ['recommended'],
            notes: 'Soft',
            personNotes: 'Loves green',
            boughtDate: '2026-11-02',
            links: [{ id: 'l1', label: '', url: 'https://shop.example/scarf' }],
            variants: [
              {
                // The option shows its chosen variant's values.
                id: 'grey',
                title: 'Grey',
                price: 30,
                qty: 2,
                likelihood: 8,
                boughtDate: '2026-11-02',
                deliveryId: 'd1',
                deliveryCost: 6,
              },
              { id: 'navy', title: 'Navy', price: 35 },
            ],
            chosenVariant: 'grey',
            deliveries: [{ id: 'd1', label: 'Courier', amount: 6 }],
            deliveryId: 'd1',
            deliveryCost: 6,
          }),
          IdeaSchema.parse({ id: BOOK, title: 'Atlas', price: 12 }),
        ],
      }),
    ],
  });

const view = (data: StoredGiftData) => resolveGiftData(data);
const card = (data: GiftData) => data.recipients.find(({ id }) => id === CARD);
const option = (data: GiftData, id: string) =>
  card(data)?.ideas.find((idea) => idea.id === id);

/** Edits Ada's card as the page would, then saves. */
type Ideas = GiftData['recipients'][number]['ideas'];

const edit = (data: StoredGiftData, change: (ideas: Ideas) => Ideas) => {
  const shown = view(data);
  return storeGiftData(data, {
    ...shown,
    recipients: shown.recipients.map((other) => ({
      ...other,
      ideas: change(other.ideas),
    })),
  });
};

describe('sharing a card in a link', () => {
  test('ids: a UUID in 22 characters, any other as it is', () => {
    assert.equal(shortenId(CARD).length, 22);
    assert.equal(expandId(shortenId(CARD)), CARD);
    assert.equal(expandId(shortenId('it~a~b')), 'it~a~b');
    assert.equal(
      expandId(shortenId('abcdefghijklmnopqrstuv')),
      'abcdefghijklmnopqrstuv',
    );
  });

  test('round trip through the address', async () => {
    const shared = toSharedCard(view(stored()), CARD, true);
    assert.ok(shared);
    const hash = await encodeSharedCard(shared);
    assert.match(hash, /^c1=[A-Za-z0-9_-]+$/);
    assert.deepEqual(await decodeSharedCard(`#${hash}`), shared);
    assert.equal(await decodeSharedCard('#c1=not-a-card'), null);
    assert.equal(await decodeSharedCard('#something'), null);
  });

  test('personal details only when asked for', () => {
    const plain = toSharedCard(view(stored()), CARD, false);
    const text = JSON.stringify(plain);
    for (const secret of ['Loves green', '2026-11-02', 'Size M', '80']) {
      assert.ok(!text.includes(secret), secret);
    }
    const personal = JSON.stringify(toSharedCard(view(stored()), CARD, true));
    for (const secret of ['Loves green', '2026-11-02', 'Size M']) {
      assert.ok(personal.includes(secret), secret);
    }
  });

  test('added on another side: the same card, ids and gifts', () => {
    const shared = toSharedCard(view(stored()), CARD, true);
    assert.ok(shared);
    const other = view(
      storeGiftData(
        emptyStoredData(),
        addSharedCard(resolveGiftData(emptyStoredData()), shared),
      ),
    );
    const scarf = option(other, SCARF);
    assert.equal(card(other)?.name, 'Ada');
    assert.equal(card(other)?.notes, 'Size M');
    assert.equal(scarf?.title, 'Wool scarf');
    assert.deepEqual(
      [scarf?.price, scarf?.qty, scarf?.likelihood, scarf?.selected],
      [30, 2, 8, true],
    );
    assert.equal(
      scarf?.variants.find(({ id }) => id === scarf.chosenVariant)?.title,
      'Grey',
    );
    assert.equal(other.themes[0]?.name, 'Winter wear');
    assert.equal(scarf?.themeId, other.themes[0]?.id);
    assert.deepEqual(scarf?.labels, ['recommended']);
    assert.equal(scarf?.deliveryCost, 6);
    assert.equal(
      scarf?.deliveries.find(({ id }) => id === scarf.deliveryId)?.label,
      'Courier',
    );
    assert.equal(scarf?.links[0]?.url, 'https://shop.example/scarf');
    assert.equal(other.items.length, 2);
  });

  test('without personal details, this side keeps its own', () => {
    const shared = toSharedCard(view(stored()), CARD, false);
    assert.ok(shared);
    const { card: shown } = fromSharedCard(view(stored()), shared);
    const scarf = shown.ideas.find(({ id }) => id === SCARF);
    assert.equal(scarf?.personNotes, 'Loves green');
    assert.equal(shown.notes, 'Size M');
    // Same names keep their ids.
    assert.equal(scarf?.chosenVariant, 'grey');
    assert.equal(scarf?.deliveryId, 'd1');
  });

  describe('a link that comes back', () => {
    /** Ada's card sent, then changed on both sides. */
    const setUp = (
      changeLocal: Parameters<typeof edit>[1],
      changeRemote: Parameters<typeof edit>[1],
    ) => {
      const mine = stored();
      const base = toSharedCard(view(mine), CARD, false) as SharedCard;
      const theirs = edit(
        storeGiftData(
          emptyStoredData(),
          addSharedCard(resolveGiftData(emptyStoredData()), base),
        ),
        changeRemote,
      );
      const shared = toSharedCard(view(theirs), CARD, false) as SharedCard;
      return { local: edit(mine, changeLocal), shared, base };
    };

    test('changes on different fields merge', () => {
      const { local, shared, base } = setUp(
        (ideas) =>
          ideas.map((idea) =>
            idea.id === BOOK ? { ...idea, likelihood: 9 } : idea,
          ),
        (ideas) => [
          ...ideas.map((idea) =>
            idea.id === BOOK ? { ...idea, price: 15 } : idea,
          ),
          IdeaSchema.parse({ id: 'mug', title: 'Mug', price: 9 }),
        ],
      );
      const result = mergeSharedCard({ stored: local, shared, base });
      assert.equal(result.kind, 'merged');
      if (result.kind !== 'merged') {
        return;
      }
      const merged = view(result.data);
      assert.deepEqual(
        [option(merged, BOOK)?.price, option(merged, BOOK)?.likelihood],
        [15, 9],
      );
      assert.equal(option(merged, 'mug')?.title, 'Mug');
      // Not in the link, so not touched.
      assert.equal(option(merged, SCARF)?.personNotes, 'Loves green');
    });

    test('the same field changed on both sides asks', () => {
      const { local, shared, base } = setUp(
        (ideas) =>
          ideas.map((idea) =>
            idea.id === BOOK ? { ...idea, price: 14 } : idea,
          ),
        (ideas) =>
          ideas.map((idea) =>
            idea.id === BOOK ? { ...idea, price: 15 } : idea,
          ),
      );
      const result = mergeSharedCard({ stored: local, shared, base });
      assert.equal(result.kind, 'conflict');
      if (result.kind !== 'conflict') {
        return;
      }
      const answers = Object.fromEntries(
        result.conflicts.map(({ key }) => [key, 'remote' as const]),
      );
      const settled = mergeSharedCard({ stored: local, shared, base, answers });
      assert.equal(settled.kind, 'merged');
      if (settled.kind === 'merged') {
        assert.equal(option(view(settled.data), BOOK)?.price, 15);
      }
    });
  });
});
