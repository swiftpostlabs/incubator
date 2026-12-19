import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  AI_FORMAT,
  buildAiPrompt,
  parseAiOptions,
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
      variants: [{ id: 'v1', title: 'Grey', price: 0, links: [], notes: '' }],
      selected: true,
    }),
  ],
});

describe('AI exchange', () => {
  test('a card becomes the exchange shape: no ids, null for no price', () => {
    const data = toAiData(card);
    assert.equal(data.person, 'Ada');
    assert.equal(data.budget, 40);
    assert.equal(data.about, 'Likes green');
    assert.deepEqual(data.options[0]?.links, ['shop.example/scarf']);
    assert.equal(data.options[0]?.variants[0]?.price, null);
    assert.equal(data.options[0]?.chosen, true);
    assert.ok(!JSON.stringify(data).includes('"id"'));
  });

  test('a prompt has the words, the format, and the data when given', () => {
    const labels = { format: 'Format:', data: 'Data:' };
    const withData = buildAiPrompt('Compare these.', labels, card);
    assert.ok(withData.startsWith('Compare these.'));
    assert.ok(withData.includes(AI_FORMAT));
    assert.ok(withData.includes('"Wool scarf"'));
    assert.ok(!buildAiPrompt('Format this.', labels).includes('Data:'));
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
    const [headphones, game, ...rest] = parseAiOptions(answer);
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
    assert.equal(
      parseAiOptions('[{"title":"Book"},{"title":"Pen"}]').length,
      2,
    );
    assert.equal(parseAiOptions('{"title":"Book","price":null}')[0]?.price, 0);
    assert.deepEqual(parseAiOptions('No JSON here, sorry.'), []);
    assert.deepEqual(parseAiOptions('{"options": "none"}'), []);
  });
});
