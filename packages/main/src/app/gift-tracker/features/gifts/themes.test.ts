import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  emptyStoredData,
  resolveGiftData,
  storeGiftData,
} from './services/pool.ts';
import {
  copyIdea,
  createRecipient,
  updateIdea,
} from './services/recipients.ts';
import {
  addTheme,
  findTheme,
  groupByTheme,
  mergeThemes,
  optionToTheme,
  updateTheme,
} from './services/themes.ts';
import { getBoughtIdeas, sumCost } from './utils/gifts.ts';
import { IdeaSchema, VariantSchema } from './types.ts';
import type { GiftData, Idea, StoredGiftData, Theme } from './types.ts';

const idea = (id: string, themeId = ''): Idea =>
  IdeaSchema.parse({ id, title: id, themeId });

const theme = (id: string, name = id): Theme => ({
  id,
  name,
  notes: '',
  links: [],
});

describe('themes', () => {
  test('a name matches whatever its case, accents and punctuation', () => {
    const themes = [theme('t', 'Libri: elettronica')];
    assert.equal(findTheme(themes, ' libri elettrònica ')?.id, 't');
    assert.equal(findTheme(themes, 'Libri'), undefined);
    assert.equal(findTheme(themes, '  '), undefined);
  });

  test('adding a theme that exists finds it instead', () => {
    const data = resolveGiftData(emptyStoredData());
    const first = addTheme(data, 'Books', 'b');
    const again = addTheme(first.data, 'books');
    assert.equal(again.themeId, 'b');
    assert.equal(again.data.themes.length, 1);
  });

  test('a theme gathers where its best option is; others keep their place', () => {
    const groups = groupByTheme(
      [idea('a'), idea('b', 'books'), idea('c'), idea('d', 'books')],
      [theme('books')],
    );
    assert.deepEqual(
      groups.map(({ theme: found, ideas }) => [
        found?.id ?? null,
        ideas.map(({ id }) => id),
      ]),
      [
        [null, ['a']],
        ['books', ['b', 'd']],
        [null, ['c']],
      ],
    );
  });

  test('an unknown theme id counts as none', () => {
    const groups = groupByTheme([idea('a', 'gone')], []);
    assert.equal(groups[0].theme, null);
  });

  test("an item's theme shows on every card that has it", () => {
    let data: GiftData = {
      ...resolveGiftData(emptyStoredData()),
      recipients: [
        createRecipient('Ada', 2026, { id: 'ada', ideas: [idea('book')] }),
        createRecipient('Bruno', 2026, { id: 'bruno' }),
      ],
    };
    let stored: StoredGiftData = storeGiftData(emptyStoredData(), data);
    const save = (update: (current: GiftData) => GiftData) => {
      stored = storeGiftData(stored, update(resolveGiftData(stored)));
      data = resolveGiftData(stored);
    };
    save((current) =>
      copyIdea(current, resolveGiftData(stored).recipients[0].ideas[0], [
        'bruno',
      ]),
    );
    save((current) => {
      const added = addTheme(current, 'Books', 'books');
      return updateIdea(added.data, 'ada', 'book', { themeId: 'books' });
    });
    assert.deepEqual(
      data.recipients.map(({ ideas }) => ideas[0].themeId),
      ['books', 'books'],
    );
    save((current) => updateTheme(current, 'books', { name: 'Reading' }));
    assert.equal(stored.themes[0].name, 'Reading');
  });

  test('an option becomes a theme, its variants options in it', () => {
    let count = 0;
    const makeId = () => `n${++count}`;
    const books = IdeaSchema.parse({
      id: 'books',
      title: 'Books on electronics',
      notes: 'For the course',
      personNotes: 'Asked for theory',
      selected: true,
      chosenVariant: 'b',
      price: 20,
      variants: [
        VariantSchema.parse({ id: 'a', title: 'Basics', price: 15 }),
        VariantSchema.parse({
          id: 'b',
          title: 'Circuits',
          price: 20,
          likelihood: 9,
        }),
      ],
    });
    const data: GiftData = {
      ...resolveGiftData(emptyStoredData()),
      recipients: [
        createRecipient('Ada', 2026, {
          id: 'ada',
          ideas: [idea('mug'), books],
        }),
      ],
    };
    const spentBefore = sumCost(getBoughtIdeas(data.recipients[0]));
    const next = optionToTheme(data, 'ada', 'books', makeId);
    const [theme] = next.themes;
    assert.equal(theme.name, 'Books on electronics');
    assert.equal(theme.notes, 'For the course');
    const ideas = next.recipients[0].ideas;
    assert.deepEqual(
      ideas.map(({ title, themeId, selected, price }) => [
        title,
        themeId,
        selected,
        price,
      ]),
      [
        ['mug', '', false, 0],
        ['Basics', theme.id, false, 15],
        ['Circuits', theme.id, true, 20],
      ],
    );
    assert.equal(ideas[2].likelihood, 9);
    assert.equal(ideas[2].personNotes, 'Asked for theory');
    assert.equal(sumCost(getBoughtIdeas(next.recipients[0])), spentBefore);
  });

  test('an option without variants stays as it is', () => {
    const data: GiftData = {
      ...resolveGiftData(emptyStoredData()),
      recipients: [
        createRecipient('Ada', 2026, { id: 'ada', ideas: [idea('mug')] }),
      ],
    };
    assert.equal(optionToTheme(data, 'ada', 'mug'), data);
  });

  test('merging themes keeps every ticked option, and one of each untouched name', () => {
    const data: GiftData = {
      ...resolveGiftData(emptyStoredData()),
      themes: [theme('a', 'Books'), theme('b', 'Reading')],
      recipients: [
        createRecipient('Ada', 2026, {
          id: 'ada',
          ideas: [
            idea('Circuits', 'a'),
            { ...idea('circuits', 'b'), id: 'c2', selected: true },
            idea('Basics', 'b'),
            { ...idea('Basics', 'a'), id: 'b2' },
          ],
        }),
      ],
    };
    const merged = mergeThemes(data, 'b', 'a', 'Electronics books');
    assert.deepEqual(
      merged.themes.map(({ name }) => name),
      ['Electronics books'],
    );
    assert.deepEqual(
      merged.recipients[0].ideas.map(({ id, themeId }) => [id, themeId]),
      [
        ['c2', 'a'],
        ['Basics', 'a'],
      ],
    );
  });
});
