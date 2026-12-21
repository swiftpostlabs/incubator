import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  AI_FORMAT,
  buildAiPrompt,
  planAiChanges,
  toAiData,
} from './services/aiExchange.ts';
import { createRecipient } from './services/recipients.ts';
import { IdeaSchema } from './types.ts';

const card = createRecipient('Ada', 2026, {
  targetBudget: 40,
  notes: 'Likes green',
  ideas: [
    IdeaSchema.parse({
      id: 'i1',
      title: 'Wool scarf',
      price: 25,
      links: [
        { id: 'l1', label: '', url: 'shop.example/scarf' },
        { id: 'l2', label: '', url: '' },
      ],
      notes: 'Soft',
      variants: [{ id: 'v1', title: 'Grey', price: 0, links: [], notes: '' }],
      selected: true,
    }),
  ],
});

describe('AI exchange', () => {
  test('a card becomes the exchange shape: no name, ids kept, null for no price', () => {
    const data = toAiData(card);
    assert.equal(data.budget, 40);
    assert.ok(!JSON.stringify(data).includes('Ada'), 'never the name');
    assert.equal('about' in data, false, 'no notes unless asked');
    assert.equal(data.options[0]?.id, 'i1');
    assert.equal(data.options[0]?.variants[0]?.id, 'v1');
    assert.deepEqual(data.options[0]?.links, ['shop.example/scarf']);
    assert.equal(data.options[0]?.variants[0]?.price, null);
    assert.equal(data.options[0]?.chosen, true);
    assert.equal(
      toAiData(card, { isAboutIncluded: true }).about,
      'Likes green',
    );
  });

  test('only the options and variants picked are shared', () => {
    const two = {
      ...card,
      ideas: [...card.ideas, IdeaSchema.parse({ id: 'i2', title: 'Gloves' })],
    };
    const data = toAiData(two, { ideaIds: ['i1'], variantIds: [] });
    assert.deepEqual(
      data.options.map(({ id }) => id),
      ['i1'],
    );
    assert.equal(data.options[0]?.variants.length, 0);
    assert.equal(toAiData(two).options.length, 2, 'all when nothing is picked');
  });

  test('a prompt has the words, the format, and the data when given', () => {
    const labels = { format: 'Format:', data: 'Data:' };
    const withData = buildAiPrompt('Compare these.', labels, card);
    assert.ok(withData.startsWith('Compare these.'));
    assert.ok(withData.includes(AI_FORMAT));
    assert.ok(withData.includes('"Wool scarf"'));
    assert.ok(!buildAiPrompt('Format this.', labels).includes('Data:'));
    assert.ok(!withData.includes('Ada'));
    assert.ok(!withData.includes('Likes green'));
    assert.ok(
      buildAiPrompt('Compare.', labels, card, {
        isAboutIncluded: true,
      }).includes('Likes green'),
    );
  });

  test('options are read from a code block in a chatty answer', () => {
    const answer = [
      'Here you go:',
      '```json',
      JSON.stringify({
        options: [
          {
            title: 'Headphones',
            price: 59.9,
            likelihood: 12,
            links: ['a.example', 3],
          },
          { title: '  ', price: 10 },
          {
            title: 'Board game',
            category: 'NOT_A_CATEGORY',
            variants: [{ title: 'Big box', price: -2 }, { price: 5 }],
          },
        ],
      }),
      '```',
      'Anything else?',
    ].join('\n');
    const {
      added: [headphones, game, ...rest],
    } = planAiChanges(card, answer);
    assert.equal(rest.length, 0, 'the option without a title is skipped');
    assert.equal(headphones?.price, 59.9);
    assert.equal(headphones?.likelihood, 10, 'likelihood is kept within 1-10');
    assert.deepEqual(
      headphones?.links.map(({ url }) => url),
      ['a.example'],
    );
    assert.equal(headphones?.qty, 1);
    assert.equal(game?.category, 'GAMES', 'an unknown category is guessed');
    assert.equal(game?.variants.length, 1);
    assert.equal(game?.variants[0]?.price, 0, 'a negative price is no price');
  });

  test('a bare list or a single option works too; nothing usable is empty', () => {
    const read = (answer: string) => planAiChanges(card, answer);
    assert.equal(read('[{"title":"Book"},{"title":"Pen"}]').added.length, 2);
    assert.equal(read('{"title":"Book","price":null}').added[0]?.price, 0);
    assert.equal(read('No JSON here, sorry.').foundCount, 0);
    assert.equal(read('{"options": "none"}').foundCount, 0);
  });

  test('a known id updates that option; others are added', () => {
    const plan = planAiChanges(
      card,
      JSON.stringify({
        options: [
          {
            id: 'i1',
            title: 'Merino scarf',
            price: null,
            likelihood: 8,
            notes: 'Machine washable',
            links: ['shop.example/scarf', 'other.example/scarf'],
            chosen: false,
          },
          { id: 'made-up', title: 'Gloves' },
        ],
      }),
    );
    assert.equal(plan.foundCount, 2);
    assert.deepEqual(
      plan.added.map(({ title }) => title),
      ['Gloves'],
      'an unknown id is a new option',
    );
    const [update] = plan.updated;
    assert.equal(update?.ideaId, 'i1');
    assert.equal(update?.title, 'Wool scarf');
    assert.deepEqual(update?.fields, ['title', 'likelihood', 'notes', 'links']);
    assert.equal(update?.changes.title, 'Merino scarf');
    assert.equal(update?.changes.price, undefined, 'null keeps the price');
    assert.equal(
      update?.changes.notes,
      'Machine washable',
      'notes are replaced, so a stale verdict can go',
    );
    assert.deepEqual(update?.replacedNotes, [
      { title: 'Wool scarf', before: 'Soft', after: 'Machine washable' },
    ]);
    assert.deepEqual(
      update?.changes.links?.map(({ url }) => url),
      ['shop.example/scarf', '', 'other.example/scarf'],
      'links are added, none removed',
    );
    assert.equal('selected' in (update?.changes ?? {}), false);
  });

  test('an update by id can send only variants', () => {
    const plan = planAiChanges(
      card,
      JSON.stringify({
        options: [
          {
            id: 'i1',
            variants: [
              { id: 'v1', title: 'Grey', price: 19 },
              { title: 'Navy', price: 22, links: ['shop.example/navy'] },
            ],
          },
        ],
      }),
    );
    assert.equal(plan.added.length, 0);
    const [update] = plan.updated;
    assert.deepEqual(update?.fields, ['variants']);
    assert.deepEqual(
      update?.changes.variants?.map(({ title, price }) => [title, price]),
      [
        ['Grey', 19],
        ['Navy', 22],
      ],
    );
    assert.equal(
      update?.changes.variants?.[0]?.id,
      'v1',
      'the variant keeps its id',
    );
  });

  test('an answer that repeats the card changes nothing', () => {
    const plan = planAiChanges(card, JSON.stringify(toAiData(card)));
    assert.equal(plan.foundCount, 1);
    assert.equal(plan.added.length, 0);
    assert.equal(plan.updated.length, 0);
  });

  test('a new option without a title is skipped', () => {
    const plan = planAiChanges(
      card,
      '{"options":[{"variants":[{"title":"X"}]}]}',
    );
    assert.equal(plan.foundCount, 0);
  });

  test('variants carry their own likelihood; a new one starts from its option', () => {
    const plan = planAiChanges(
      card,
      JSON.stringify({
        options: [
          {
            id: 'i1',
            variants: [
              { id: 'v1', title: 'Grey', likelihood: 12 },
              { title: 'Navy' },
            ],
          },
        ],
      }),
    );
    const [grey, navy] = plan.updated[0]?.changes.variants ?? [];
    assert.equal(grey?.likelihood, 10, 'kept within 1-10');
    assert.equal(navy?.likelihood, card.ideas[0]?.likelihood);
    assert.equal(navy?.rejectionReason, '');
  });

  test('a variant update by id needs no title', () => {
    const plan = planAiChanges(
      card,
      JSON.stringify({
        options: [{ id: 'i1', variants: [{ id: 'v1', likelihood: 9 }] }],
      }),
    );
    const variants = plan.updated[0]?.changes.variants ?? [];
    assert.deepEqual(
      variants.map(({ id, title, likelihood }) => [id, title, likelihood]),
      [['v1', 'Grey', 9]],
    );
  });

  test('a variant without an id updates the one with its title', () => {
    const plan = planAiChanges(
      card,
      JSON.stringify({
        options: [
          {
            id: 'i1',
            variants: [
              { title: ' grey ', price: 18 },
              { title: 'Grey', price: 30 },
              { likelihood: 3 },
            ],
          },
        ],
      }),
    );
    const variants = plan.updated[0]?.changes.variants ?? [];
    assert.deepEqual(
      variants.map(({ id, title, price }) => [id === 'v1', title, price]),
      [
        [true, 'grey', 18],
        // The card has one Grey: a second one in the answer is new.
        [false, 'Grey', 30],
      ],
      'a new variant without a title is left out',
    );
  });

  test('status goes out and comes back, on options and variants', () => {
    const data = toAiData(card);
    assert.equal(data.options[0]?.status, '');
    const plan = planAiChanges(
      card,
      JSON.stringify({
        options: [
          {
            id: 'i1',
            status: 'hasIt',
            variants: [{ id: 'v1', status: 'disliked' }],
          },
          { title: 'Mug', status: 'nonsense' },
        ],
      }),
    );
    const [update] = plan.updated;
    assert.equal(update?.changes.rejectionReason, 'hasIt');
    assert.equal(update?.changes.variants?.[0]?.rejectionReason, 'disliked');
    assert.equal(
      plan.added[0]?.rejectionReason,
      '',
      'an unknown status is none',
    );
  });

  test('about is added to the notes about the person', () => {
    const plan = planAiChanges(
      card,
      JSON.stringify({ about: 'Loves a TV series about chess', options: [] }),
    );
    assert.equal(plan.about, 'Likes green\n\nLoves a TV series about chess');
    assert.equal(plan.foundCount, 1);
    const again = planAiChanges(
      card,
      JSON.stringify({ about: 'Likes green', options: [] }),
    );
    assert.equal(again.about, null, 'what is there already changes nothing');
  });

  test('themes go out by id, only those the shared options use', () => {
    const themes = [
      { id: 't1', name: 'Winter wear', notes: '', links: [] },
      { id: 't2', name: 'Books', notes: '', links: [] },
    ];
    const themed = {
      ...card,
      ideas: card.ideas.map((idea) => ({ ...idea, themeId: 't1' })),
    };
    const data = toAiData(themed, { themes });
    assert.deepEqual(data.themes, [{ id: 't1', name: 'Winter wear' }]);
    assert.equal(data.options[0]?.theme, 't1');
    assert.equal(toAiData(card, { themes }).options[0]?.theme, '');
  });

  test('a theme comes back by id or by name; an unknown name adds one', () => {
    const themes = [{ id: 't1', name: 'Winter wear', notes: '', links: [] }];
    const plan = planAiChanges(
      card,
      JSON.stringify({
        options: [
          { id: 'i1', theme: 'winter  WEAR' },
          { title: 'Mittens', theme: 't1' },
          { title: 'Atlas', theme: 'Maps' },
          { title: 'Globe', theme: 'maps' },
        ],
      }),
      themes,
      () => 'new',
    );
    assert.equal(plan.updated[0]?.changes.themeId, 't1');
    assert.deepEqual(
      plan.added.map(({ themeId }) => themeId),
      ['t1', 'new', 'new'],
    );
    assert.deepEqual(
      plan.themes.map(({ id, name }) => [id, name]),
      [['new', 'Maps']],
    );
  });

  test('a theme left out keeps it, and "" takes it away', () => {
    const themed = {
      ...card,
      ideas: card.ideas.map((idea) => ({ ...idea, themeId: 't1' })),
    };
    const themes = [{ id: 't1', name: 'Winter wear', notes: '', links: [] }];
    const kept = planAiChanges(
      themed,
      JSON.stringify({ options: [{ id: 'i1', notes: 'Warm' }] }),
      themes,
    );
    assert.equal(kept.updated[0]?.fields.includes('themeId'), false);
    const cleared = planAiChanges(
      themed,
      JSON.stringify({ options: [{ id: 'i1', theme: '' }] }),
      themes,
    );
    assert.equal(cleared.updated[0]?.changes.themeId, '');
    assert.equal(cleared.themes.length, 0);
  });

  test('notes on how an option suits the person go only when asked, and come back apart', () => {
    const suited = {
      ...card,
      ideas: card.ideas.map((idea) => ({ ...idea, personNotes: 'Her colour' })),
    };
    assert.equal('personNotes' in (toAiData(suited).options[0] ?? {}), false);
    assert.equal(
      toAiData(suited, { isAboutIncluded: true }).options[0]?.personNotes,
      'Her colour',
    );
    const plan = planAiChanges(
      suited,
      JSON.stringify({ options: [{ id: 'i1', personNotes: 'Too itchy' }] }),
    );
    const update = plan.updated[0];
    assert.deepEqual(update?.fields, ['personNotes']);
    assert.equal(update?.changes.personNotes, 'Too itchy');
    assert.equal(update?.replacedNotes[0]?.isPersonal, true);
  });

  test('labels go out, and an answer replaces them; unknown ones are dropped', () => {
    const labelled = {
      ...card,
      ideas: card.ideas.map((idea) => ({
        ...idea,
        labels: ['bestValue' as const],
      })),
    };
    assert.deepEqual(toAiData(labelled).options[0]?.labels, ['bestValue']);
    const same = planAiChanges(
      labelled,
      JSON.stringify({ options: [{ id: 'i1', labels: ['bestValue'] }] }),
    );
    assert.equal(same.updated.length, 0, 'the same labels change nothing');
    const plan = planAiChanges(
      labelled,
      JSON.stringify({
        options: [
          { id: 'i1', labels: ['recommended', 'bestValue', 'cheapest'] },
          { title: 'Gloves', labels: ['safeBet'] },
        ],
      }),
    );
    assert.deepEqual(plan.updated[0]?.changes.labels, [
      'recommended',
      'bestValue',
    ]);
    assert.deepEqual(plan.added[0]?.labels, ['safeBet']);
    const cleared = planAiChanges(
      labelled,
      JSON.stringify({ options: [{ id: 'i1', labels: [] }] }),
    );
    assert.deepEqual(cleared.updated[0]?.changes.labels, []);
  });
});
