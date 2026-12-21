import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createGroup, dismissGroup } from './services/groups.ts';
import { parseGiftData } from './services/parseGiftData.ts';
import {
  emptyStoredData,
  resolveGiftData,
  storeGiftData,
} from './services/pool.ts';
import { createRecipient, updateIdea } from './services/recipients.ts';
import { IdeaSchema } from './types.ts';
import type { GiftData } from './types.ts';
import {
  addDelivery,
  getDeliveries,
  pickDelivery,
  removeDelivery,
} from './utils/deliveries.ts';
import {
  applyIdeaChanges,
  getBoughtIdeas,
  getCost,
  sumCost,
} from './utils/gifts.ts';

const getTotalSpent = (data: GiftData) =>
  data.recipients.reduce(
    (sum, recipient) => sum + sumCost(getBoughtIdeas(recipient)),
    0,
  );

const scarf = IdeaSchema.parse({
  id: 'scarf',
  title: 'Wool scarf',
  price: 20,
  qty: 2,
  selected: true,
  deliveries: [{ id: 'std', label: 'Standard', amount: 5 }],
  variants: [
    {
      id: 'grey',
      title: 'Grey',
      price: 20,
      deliveries: [{ id: 'shop', label: 'Shop express', amount: 9 }],
    },
  ],
});

describe('delivery', () => {
  test('the cost counts once, on top of the units', () => {
    const picked = applyIdeaChanges(scarf, pickDelivery(scarf, 'std'));
    assert.equal(picked.deliveryCost, 5);
    assert.equal(getCost(picked), 45);
    assert.equal(
      getCost(applyIdeaChanges(picked, pickDelivery(picked, ''))),
      40,
    );
  });

  test("a chosen variant's ways come first, then the gift's", () => {
    const chosen = applyIdeaChanges(scarf, { chosenVariant: 'grey' });
    assert.deepEqual(
      getDeliveries(chosen).map(({ id }) => id),
      ['shop', 'std'],
    );
    const picked = applyIdeaChanges(chosen, pickDelivery(chosen, 'shop'));
    assert.equal(picked.deliveryCost, 9);
    assert.equal(
      picked.variants[0]?.deliveryCost,
      9,
      'the chosen variant has it too',
    );
    const added = applyIdeaChanges(
      picked,
      addDelivery(picked, ' Pickup ', 0, 'pick'),
    );
    assert.deepEqual(
      added.variants[0]?.deliveries.map(({ label }) => label),
      ['Shop express', 'Pickup'],
      'added to the chosen variant, trimmed',
    );
    const removed = applyIdeaChanges(added, removeDelivery(added, 'shop'));
    assert.equal(removed.deliveryId, '');
    assert.equal(removed.deliveryCost, 9, 'what may be paid stays');
  });

  test("the list is the gift's, the pick and cost each card's", () => {
    const view: GiftData = {
      ...resolveGiftData(emptyStoredData()),
      recipients: [
        createRecipient('Ada', 2026, { id: 'ada', ideas: [scarf] }),
        createRecipient('Bea', 2026, {
          id: 'bea',
          ideas: [{ ...scarf, id: 'b1', itemId: 'it~ada~scarf' }],
        }),
      ],
    };
    let stored = storeGiftData(emptyStoredData(), view);
    let data = resolveGiftData(stored);
    data = updateIdea(data, 'ada', 'scarf', pickDelivery(scarf, 'std'));
    stored = storeGiftData(stored, data);
    data = resolveGiftData(stored);
    const bea = data.recipients[1]?.ideas[0];
    assert.ok(bea);
    // Bea's card renames the way and changes its price: Ada's cost stays.
    data = updateIdea(data, 'bea', 'b1', {
      deliveries: [{ id: 'std', label: 'Standard', amount: 7 }],
    });
    stored = storeGiftData(stored, data);
    const loaded = resolveGiftData(parseGiftData(stored) ?? stored);
    assert.equal(loaded.recipients[0]?.ideas[0]?.deliveries[0]?.amount, 7);
    assert.equal(loaded.recipients[0]?.ideas[0]?.deliveryCost, 5);
    assert.equal(loaded.recipients[1]?.ideas[0]?.deliveryCost, 0);
    assert.equal(stored.items.length, 1);
  });

  test('forming and dismissing a group keeps the total, delivery included', () => {
    const ada = createRecipient('Ada', 2026, {
      id: 'ada',
      ideas: [{ ...scarf, deliveryId: 'std', deliveryCost: 5 }],
    });
    const bea = createRecipient('Bea', 2026, {
      id: 'bea',
      ideas: [{ ...scarf, id: 'b1', deliveryId: 'std', deliveryCost: 5 }],
    });
    const data: GiftData = {
      ...resolveGiftData(emptyStoredData()),
      recipients: [ada, bea],
    };
    const before = getTotalSpent(data);
    assert.equal(before, 90);
    const grouped = createGroup(data, ['ada', 'bea'], 'g');
    assert.equal(getTotalSpent(grouped), before);
    const groupId = grouped.recipients.find(
      ({ members }) => members.length === 2,
    )?.id;
    assert.ok(groupId);
    assert.equal(getTotalSpent(dismissGroup(grouped, groupId)), before);
  });
});
