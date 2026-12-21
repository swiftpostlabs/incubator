import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { mergeData } from '../../../../features/google-drive-sync/services/mergeData.ts';
import {
  findDuplicates,
  getPoolItems,
  linkItem,
  markDistinct,
  matchesItem,
  mergeItem,
  replaceWithItem,
  setItemTheme,
  suggestItems,
  updateItem,
} from './services/items.ts';
import { giftMergeRules } from './services/mergeRules.ts';
import { parseGiftData } from './services/parseGiftData.ts';
import {
  emptyStoredData,
  resolveGiftData,
  storeGiftData,
} from './services/pool.ts';
import { copyIdea, createRecipient } from './services/recipients.ts';
import { IdeaSchema } from './types.ts';
import { GIFT_SCHEMA_VERSION } from './types.ts';
import type { GiftData, StoredGiftData } from './types.ts';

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

/** The scarf also on Bea's card, as Add to a card does. */
const linked = (): GiftData => {
  const data = pooled();
  const itemId = data.recipients[0]?.ideas[0]?.itemId ?? '';
  return resolveGiftData(
    storeGiftData(
      storeGiftData(emptyStoredData(), data),
      linkItem(data, itemId, ['bea']),
    ),
  );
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

  test('merging items and marking them apart', () => {
    const view: GiftData = {
      ...resolveGiftData(emptyStoredData()),
      recipients: [
        createRecipient('Ada', 2026, {
          id: 'ada',
          ideas: [
            IdeaSchema.parse({
              id: 'a1',
              title: 'Wool scarf',
              notes: 'Soft',
              links: [{ id: 'x', label: '', url: 'shop.example/a' }],
              variants: [{ id: 'grey', title: 'Grey', price: 30 }],
            }),
            IdeaSchema.parse({
              id: 'a2',
              title: 'Grey wool scarf',
              selected: true,
              personNotes: 'Her colour',
              notes: 'Warm',
              links: [{ id: 'y', label: '', url: 'shop.example/b' }],
              chosenVariant: 'g2',
              variants: [
                { id: 'g2', title: 'grey', price: 28 },
                { id: 'red', title: 'Red', price: 25 },
              ],
            }),
          ],
        }),
        createRecipient('Bea', 2026, {
          id: 'bea',
          ideas: [
            IdeaSchema.parse({
              id: 'b1',
              title: 'Grey wool scarf',
              // Shares Ada's second item, as a copy does.
              itemId: 'it~ada~a2',
              chosenVariant: 'red',
              variants: [
                { id: 'g2', title: 'grey', price: 28 },
                { id: 'red', title: 'Red', price: 22 },
              ],
            }),
          ],
        }),
        createRecipient('Cy', 2026, {
          id: 'cy',
          ideas: [IdeaSchema.parse({ id: 'c1', title: 'Wooden scarf rack' })],
        }),
      ],
    };
    const stored = storeGiftData(emptyStoredData(), view);
    const second = 'it~ada~a2';
    const pool = resolveGiftData(stored);
    const first = stored.recipients[0]?.links[0]?.itemId ?? '';

    const pairs = findDuplicates(pool);
    assert.deepEqual(
      pairs.map(({ a, b }) => [a.item.title, b.item.title]),
      [['Grey wool scarf', 'Wool scarf']],
      'one word apart is alike; "scarf" alone is too little',
    );
    assert.equal(
      findDuplicates(markDistinct(pool, first, second)).length,
      0,
      'marked apart, never offered again',
    );

    const merged = mergeItem(pool, second, first, () => 'new');
    const kept = merged.items.find(({ id }) => id === first);
    assert.equal(
      merged.items.find(({ id }) => id === second)?.mergedInto,
      first,
      'the other stays in the pool, marked',
    );
    assert.deepEqual(
      kept?.variants.map(({ title }) => title),
      ['Grey', 'Red'],
      'variants of the same name become one',
    );
    assert.equal(kept?.notes, 'Soft\n\nWarm');
    assert.equal(kept?.links.length, 2);
    const ada = merged.recipients.find(({ id }) => id === 'ada')?.ideas ?? [];
    assert.equal(ada.length, 1, 'a card with both keeps one option');
    assert.equal(ada[0]?.id, 'a2', 'the ticked one');
    assert.equal(ada[0]?.itemId, first);
    assert.equal(ada[0]?.chosenVariant, 'grey', 'its chosen variant follows');
    const bea = merged.recipients.find(({ id }) => id === 'bea')?.ideas ?? [];
    assert.equal(bea[0]?.itemId, first);
    assert.equal(bea[0]?.chosenVariant, 'red');
    assert.equal(bea[0]?.price, 22, "the price is the card's");

    // Saved and loaded again, the cards show the kept item.
    const saved = storeGiftData(stored, merged);
    const reloaded = resolveGiftData(parseGiftData(saved) ?? saved);
    const beaAgain = reloaded.recipients.find(({ id }) => id === 'bea');
    assert.equal(beaAgain?.ideas[0]?.title, 'Wool scarf');
    assert.equal(beaAgain?.ideas[0]?.price, 22);
    assert.equal(getPoolItems(reloaded).length, 2, 'scarf and rack');
  });

  test('a merge on one device reaches the other', () => {
    const view: GiftData = {
      ...resolveGiftData(emptyStoredData()),
      recipients: [
        createRecipient('Ada', 2026, {
          id: 'ada',
          ideas: [IdeaSchema.parse({ id: 'a1', title: 'Wool scarf' })],
        }),
        createRecipient('Bea', 2026, {
          id: 'bea',
          ideas: [IdeaSchema.parse({ id: 'b1', title: 'Wool scarf' })],
        }),
      ],
    };
    const before = storeGiftData(emptyStoredData(), view);
    const [keptId, mergedId] = before.items.map(({ id }) => id);
    assert.ok(keptId && mergedId);
    const remote = storeGiftData(
      before,
      mergeItem(resolveGiftData(before), mergedId, keptId),
    );
    const local = storeGiftData(
      before,
      markDistinct(resolveGiftData(before), keptId, 'elsewhere'),
    );
    const { linked, whole, prepare } = giftMergeRules;
    const { finish, ...copies } = prepare({ base: before, local, remote });
    const { data } = mergeData({ ...copies, linked, whole });
    const merged: StoredGiftData | null = parseGiftData(finish(data));
    assert.ok(merged);
    assert.equal(
      merged.items.find(({ id }) => id === mergedId)?.mergedInto,
      keptId,
    );
    assert.ok(
      merged.items
        .find(({ id }) => id === keptId)
        ?.distinctFrom.includes('elsewhere'),
      'and what this device marked stays',
    );
    assert.equal(merged.recipients[1]?.links[0]?.itemId, keptId);
    assert.equal(getPoolItems(resolveGiftData(merged)).length, 1);
  });

  test('version 8 data loads, with nothing marked apart', () => {
    const stored = storeGiftData(emptyStoredData(), {
      ...resolveGiftData(emptyStoredData()),
      recipients: [
        createRecipient('Ada', 2026, {
          id: 'ada',
          ideas: [IdeaSchema.parse({ id: 'a1', title: 'Atlas' })],
        }),
      ],
    });
    const v8 = JSON.parse(JSON.stringify(stored)) as Record<string, unknown>;
    v8.schemaVersion = 8;
    v8.items = (v8.items as Record<string, unknown>[]).map(
      ({ distinctFrom: _distinct, ...item }) => item,
    );
    const loaded = parseGiftData(v8);
    assert.equal(loaded?.schemaVersion, GIFT_SCHEMA_VERSION);
    assert.deepEqual(loaded?.items[0]?.distinctFrom, []);
    assert.equal(loaded?.items[0]?.title, 'Atlas');
  });

  test('naming a new option suggests saved gifts not on the card, and picking one takes its place', () => {
    const data = pooled();
    assert.deepEqual(
      suggestItems(data, 'bea', 'wool').map(({ item }) => item.title),
      ['Wool scarf'],
    );
    assert.deepEqual(suggestItems(data, 'ada', 'wool'), [], 'Ada has it');
    assert.deepEqual(suggestItems(data, 'bea', 'w'), [], 'too short');
    const scarfItem = data.items.find(({ title }) => title === 'Wool scarf');
    assert.ok(scarfItem);
    const withDraft: GiftData = {
      ...data,
      recipients: data.recipients.map((recipient) =>
        recipient.id === 'bea' ?
          {
            ...recipient,
            ideas: [
              IdeaSchema.parse({ id: 'draft', title: '', selected: true }),
            ],
          }
        : recipient,
      ),
    };
    const picked = replaceWithItem(withDraft, 'bea', 'draft', scarfItem.id);
    const option = picked.recipients.find(({ id }) => id === 'bea')?.ideas[0];
    assert.equal(option?.id, 'draft', 'in its place');
    assert.equal(option?.itemId, scarfItem.id);
    assert.equal(option?.title, 'Wool scarf');
    assert.equal(option?.selected, true, 'with its tick');
    const stored = storeGiftData(
      storeGiftData(emptyStoredData(), withDraft),
      picked,
    );
    assert.equal(
      stored.items.filter(({ title }) => title.trim() === '').length,
      0,
      'the unnamed draft leaves no item behind',
    );
    const twice = replaceWithItem(
      {
        ...picked,
        recipients: picked.recipients.map((recipient) =>
          recipient.id === 'bea' ?
            {
              ...recipient,
              ideas: [
                ...recipient.ideas,
                IdeaSchema.parse({ id: 'draft2', title: '' }),
              ],
            }
          : recipient,
        ),
      },
      'bea',
      'draft2',
      scarfItem.id,
    );
    assert.deepEqual(
      twice.recipients
        .find(({ id }) => id === 'bea')
        ?.ideas.map(({ id }) => id),
      ['draft'],
      'a gift the card has already is not added twice',
    );
  });

  test('labels are saved on the card link, and a copy starts without them', () => {
    const data = pooled();
    const scarf = data.recipients[0]?.ideas[0];
    assert.ok(scarf);
    const labelled: GiftData = {
      ...data,
      recipients: data.recipients.map((recipient) =>
        recipient.id === 'ada' ?
          {
            ...recipient,
            ideas: [{ ...scarf, labels: ['recommended'] }],
          }
        : recipient,
      ),
    };
    const stored = storeGiftData(
      storeGiftData(emptyStoredData(), data),
      labelled,
    );
    assert.deepEqual(stored.recipients[0]?.links[0]?.labels, ['recommended']);
    const loaded = resolveGiftData(parseGiftData(stored) ?? stored);
    assert.deepEqual(loaded.recipients[0]?.ideas[0]?.labels, ['recommended']);
    const copied = copyIdea(loaded, loaded.recipients[0].ideas[0], ['bea']);
    assert.deepEqual(
      copied.recipients.find(({ id }) => id === 'bea')?.ideas[0]?.labels,
      [],
    );
  });
});

describe('editing a saved gift', () => {
  /** Edits as the page does: on the view, then saved and read back. */
  const save = (before: GiftData, next: GiftData) =>
    resolveGiftData(
      storeGiftData(storeGiftData(emptyStoredData(), before), next),
    );

  test('every card shows the change; its own fields stay', () => {
    const data = linked();
    const itemId = data.recipients[0]?.ideas[0]?.itemId ?? '';
    const next = save(
      data,
      updateItem(data, itemId, { title: 'Cashmere scarf', notes: 'Soft' }),
    );
    const options = next.recipients.flatMap(({ ideas }) =>
      ideas.filter((idea) => idea.itemId === itemId),
    );
    assert.equal(options.length, 2);
    for (const option of options) {
      assert.equal(option.title, 'Cashmere scarf');
      assert.equal(option.notes, 'Soft');
    }
    const own = (view: GiftData) =>
      view.recipients.flatMap(({ ideas }) =>
        ideas
          .filter((idea) => idea.itemId === itemId)
          .map(({ price, selected, likelihood, personNotes }) => [
            price,
            selected,
            likelihood,
            personNotes,
          ]),
      );
    assert.deepEqual(own(next), own(data));
  });

  test('a variant edit shows on the cards that have it', () => {
    const data = linked();
    const item = data.items.find(({ title }) => title === 'Wool scarf');
    assert.ok(item);
    const next = save(
      data,
      updateItem(data, item.id, {
        variants: item.variants.map((variant) => ({
          ...variant,
          title: 'Charcoal',
        })),
      }),
    );
    assert.equal(next.recipients[0]?.ideas[0]?.variants[0]?.title, 'Charcoal');
  });

  test('removing a variant: cards that chose it keep their price, none chosen', () => {
    const plain = linked();
    // Ada chose the grey one, at its own price.
    const data = resolveGiftData(
      storeGiftData(storeGiftData(emptyStoredData(), plain), {
        ...plain,
        recipients: plain.recipients.map((recipient, index) =>
          index === 0 ?
            {
              ...recipient,
              ideas: recipient.ideas.map((idea) => ({
                ...idea,
                chosenVariant: 'grey',
                price: 25,
                variants: idea.variants.map((v) => ({ ...v, price: 25 })),
              })),
            }
          : recipient,
        ),
      }),
    );
    const item = data.items.find(({ title }) => title === 'Wool scarf');
    assert.ok(item);
    const before = data.recipients[0]?.ideas[0];
    assert.equal(before?.chosenVariant, 'grey');
    assert.equal(before?.price, 25);
    const stored = storeGiftData(
      storeGiftData(emptyStoredData(), data),
      updateItem(data, item.id, { variants: [] }),
    );
    const link = stored.recipients[0]?.links[0];
    assert.equal(link?.chosenVariant, '');
    assert.equal(link?.price, before?.price);
    assert.deepEqual(link?.variantFields, []);
    assert.deepEqual(
      stored.items.find(({ id }) => id === item.id)?.variants,
      [],
    );
  });

  test('a theme by name: an existing one, or made', () => {
    const data = pooled();
    const itemId = data.recipients[0]?.ideas[0]?.itemId ?? '';
    const same = setItemTheme(data, itemId, 'winter wear');
    assert.equal(same.themes.length, 1);
    const made = setItemTheme(data, itemId, 'Scarves');
    const theme = made.themes.find(({ name }) => name === 'Scarves');
    assert.equal(
      made.items.find(({ id }) => id === itemId)?.themeId,
      theme?.id,
    );
    assert.equal(
      setItemTheme(data, itemId, ' ').items.find(({ id }) => id === itemId)
        ?.themeId,
      '',
    );
  });
});
