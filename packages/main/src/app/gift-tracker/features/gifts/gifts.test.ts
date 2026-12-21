import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { getCsvRows } from './services/exportCsv.ts';
import { createGroup, dismissGroup } from './services/groups.ts';
import { parseGiftData as parseStored } from './services/parseGiftData.ts';
import {
  emptyStoredData,
  resolveGiftData,
  storeGiftData,
} from './services/pool.ts';
import * as received from './services/received.ts';
import {
  addIdea,
  chooseVariant,
  copyIdea,
  createRecipient,
  duplicateRecipient,
  renameRecipient,
  updateIdea,
} from './services/recipients.ts';
import {
  getYears,
  importYear,
  removeYear,
  setBudgetOffset,
} from './services/years.ts';
import * as analytics from './statistics/analytics.ts';
import { getHistory } from './statistics/history.ts';
import { getHallOfFame, getYearlyStats } from './statistics/yearly.ts';
import { GIFT_SCHEMA_VERSION, IdeaSchema, VariantSchema } from './types.ts';
import { guessCategory } from './utils/category.ts';
import {
  byLikelihood,
  createVariant,
  getVariantPriceRange,
} from './utils/gifts.ts';
import type { GiftData, Idea, ReceivedGiftDraft, Recipient } from './types.ts';
import {
  getChanges,
  matchesSearch,
  membersFromName,
  toSafeUrl,
} from './utils/gifts.ts';
import { getYearBudget } from './utils/budget.ts';

const idea = (overrides: Partial<Idea> & { id: string }): Idea =>
  IdeaSchema.parse({ title: overrides.id, ...overrides });

const person = (name: string, ideas: Idea[] = [], year = 2026): Recipient =>
  createRecipient(name, year, { id: `${name}-${year}`, ideas });

/** Saved data of any version, as the app reads it. */
const parseGiftData = (value: unknown): GiftData | null => {
  const stored = parseStored(value);
  return stored && resolveGiftData(stored);
};

/** The data as the current version saves it. */
const saved = (data: GiftData) => storeGiftData(emptyStoredData(), data);

const dataOf = (...recipients: Recipient[]): GiftData => ({
  schemaVersion: GIFT_SCHEMA_VERSION,
  items: [],
  themes: [],
  recipients,
  budgetOffsets: {},
  manualYears: [],
  household: [],
  received: [],
});

const findCard = (data: GiftData, name: string): Recipient => {
  const card = data.recipients.find((recipient) => recipient.name === name);
  assert.ok(card, `no card for ${name}`);
  return card;
};

describe('links and variants', () => {
  const variant = (id: string, price: number) =>
    VariantSchema.parse({ id, title: id, price });

  test('an older single link becomes the first of the list', () => {
    const data = parseGiftData({
      recipients: [
        {
          id: 'ada',
          name: 'Ada',
          year: 2026,
          ideas: [
            { id: 'scarf', title: 'Scarf', url: 'shop.example' },
            { id: 'mug', title: 'Mug', url: '' },
          ],
        },
      ],
    });
    const [scarf, mug] = data?.recipients[0].ideas ?? [];
    // The same id on every device that upgrades it, so merging finds one link.
    assert.deepEqual(scarf.links, [
      { id: 'scarf-link', label: '', url: 'shop.example' },
    ]);
    assert.deepEqual(mug.links, []);
    assert.deepEqual([scarf.variants, scarf.chosenVariant], [[], '']);
  });

  test("the chosen variant's price is the idea's price", () => {
    let data = dataOf(
      person('Ada', [
        idea({
          id: 'pen',
          price: 5,
          variants: [variant('blue', 12), variant('red', 20)],
        }),
      ]),
    );
    const pen = () => data.recipients[0].ideas[0];
    data = chooseVariant(data, 'Ada-2026', 'pen', 'red');
    assert.equal(pen().price, 20);
    data = updateIdea(data, 'Ada-2026', 'pen', {
      variants: [variant('blue', 12), variant('red', 18)],
    });
    assert.equal(pen().price, 18);
    data = updateIdea(data, 'Ada-2026', 'pen', {
      variants: [variant('blue', 12)],
    });
    assert.deepEqual([pen().chosenVariant, pen().price], ['', 18]);
  });

  test('a group keeps the links and variants of every copy', () => {
    const shop = { id: 'l1', label: 'Shop', url: 'shop.example' };
    const review = { id: 'l2', label: '', url: 'review.example' };
    const data = createGroup(
      dataOf(
        person('Ada', [idea({ id: 'a', title: 'Pen', links: [shop] })]),
        person('Bruno', [
          idea({ id: 'b', title: 'Pen', links: [shop, review] }),
        ]),
      ),
      ['Ada-2026', 'Bruno-2026'],
      '',
    );
    assert.deepEqual(data.recipients[0].ideas[0].links, [shop, review]);
  });
});

describe('searching people', () => {
  test('matches part of a name, ignoring case and accents', () => {
    const card = person('José');
    for (const query of ['', 'jos', 'OSE', ' sé ']) {
      assert.ok(matchesSearch(card, query), query);
    }
    assert.ok(!matchesSearch(card, 'bruno'));
  });

  test('finds a group by any of its people', () => {
    const group = createRecipient('Neighbours', 2026, {
      members: ['Ada', 'Bruno'],
    });
    assert.ok(matchesSearch(group, 'brun'));
    assert.ok(matchesSearch(group, 'neigh'));
    assert.ok(!matchesSearch(group, 'carla'));
  });
});

describe('parseGiftData', () => {
  test('reads a v43 backup', () => {
    const data = parseGiftData({
      recipients: [
        {
          id: 'r1',
          name: 'Ada & Bruno',
          year: 2025,
          ideas: [
            { id: 'a', title: 'Lamp', price: '12.5', hasIt: true },
            { id: 'b', title: 'Mug', price: '', assignee: 'Ada', qty: 2 },
            { id: 'c', title: 'Map', assignee: 'all', selected: true },
          ],
        },
      ],
      budgets: { 2025: 300 },
      manualYears: [2024],
    });
    const [card] = data?.recipients ?? [];
    assert.deepEqual(card.members, ['Ada', 'Bruno']);
    assert.equal(card.ideas[0].price, 12.5);
    assert.equal(card.ideas[0].rejectionReason, 'hasIt');
    assert.equal(card.ideas[1].price, 0);
    assert.deepEqual(card.ideas[1].assignees, ['Ada']);
    assert.equal(card.ideas[2].assignees, null);
    assert.equal(card.ideas[2].likelihood, 5);
    // The card has no budget, so the old limit is all change.
    assert.deepEqual(data?.budgetOffsets, { 2025: 300 });
  });

  test('returns its own output unchanged', () => {
    const data = saved(dataOf(person('Ada', [idea({ id: 'a', price: 3 })])));
    assert.deepEqual(parseStored(JSON.parse(JSON.stringify(data))), data);
  });

  test('marks what it reads with the current schema version', () => {
    assert.equal(
      parseGiftData({ recipients: [] })?.schemaVersion,
      GIFT_SCHEMA_VERSION,
    );
  });

  test('migrates only data older than the current version', () => {
    const data = dataOf(person('Ada'));
    // A versioned copy is not guessed at: old fields are ignored.
    const parsed = parseGiftData({ ...saved(data), budgets: { 2026: 400 } });
    assert.deepEqual(parsed?.budgetOffsets, {});
  });

  test('refuses data a newer page wrote, or an unknown version', () => {
    const data = dataOf(person('Ada'));
    for (const schemaVersion of [GIFT_SCHEMA_VERSION + 1, 'x', 1.5]) {
      assert.equal(parseGiftData({ ...data, schemaVersion }), null);
    }
  });

  test('rejects anything else', () => {
    const damaged = { ...person('Ada'), ideas: 'x' };
    for (const value of [
      null,
      [],
      'x',
      {},
      { recipients: [{ name: 1 }] },
      { recipients: [damaged] },
    ]) {
      assert.equal(parseGiftData(value), null);
    }
  });
});

describe('groups', () => {
  test('a custom name does not change who is in the group', () => {
    const data = createGroup(
      dataOf(person('Ada'), person('Bruno')),
      ['Ada-2026', 'Bruno-2026'],
      'Grandparents',
    );
    assert.deepEqual(findCard(data, 'Grandparents').members, ['Ada', 'Bruno']);
  });

  test('the same gift on two cards becomes one, at the average price', () => {
    const data = createGroup(
      dataOf(
        person('Ada', [idea({ id: 'a', title: 'Mug', price: 10 })]),
        person('Bruno', [idea({ id: 'b', title: 'mug ', price: 20 })]),
      ),
      ['Ada-2026', 'Bruno-2026'],
      '',
    );
    const [mug, ...others] = findCard(data, 'Ada & Bruno').ideas;
    assert.equal(others.length, 0);
    assert.equal(mug.qty, 2);
    assert.equal(mug.price, 15);
    assert.deepEqual(mug.assignees, ['Ada', 'Bruno']);
  });

  const grouped = (ideas: Idea[]): GiftData =>
    dataOf(
      createRecipient('Trio', 2026, {
        id: 'trio',
        members: ['Ada', 'Bruno', 'Carla'],
        ideas,
      }),
    );

  test('dismissing keeps the total spent, to the cent', () => {
    const before = grouped([
      idea({ id: 'a', price: 100, selected: true }),
      idea({ id: 'b', price: 7, qty: 2, selected: true, assignees: ['Ada'] }),
    ]);
    const after = dismissGroup(before, 'trio');
    assert.equal(getYearlyStats(before, 2026).spent, 114);
    assert.equal(getYearlyStats(after, 2026).spent.toFixed(2), '114.00');
    assert.deepEqual(
      ['Ada', 'Bruno', 'Carla'].map((n) => findCard(after, n).ideas[0].price),
      [33.34, 33.33, 33.33],
    );
    assert.equal(findCard(after, 'Ada').ideas[1].qty, 2);
  });

  test('dismissing adds to an existing card without changing the old data', () => {
    const before = grouped([idea({ id: 'a', price: 9 })]);
    before.recipients.push(person('Ada', [idea({ id: 'own' })]));
    const snapshot = structuredClone(before);
    const after = dismissGroup(before, 'trio');
    assert.equal(findCard(after, 'Ada').ideas.length, 2);
    assert.equal(after.recipients.length, 3);
    assert.deepEqual(before, snapshot);
  });
});

describe('forming a group', () => {
  const merge = (ada: Partial<Idea>, bruno: Partial<Idea>) => {
    const before = dataOf(
      {
        ...person('Ada', [idea({ id: 'a', title: 'Book', price: 10, ...ada })]),
        targetBudget: 50,
      },
      {
        ...person('Bruno', [
          idea({ id: 'b', title: 'Book', price: 40, ...bruno }),
        ]),
        targetBudget: 30,
      },
    );
    const after = createGroup(before, ['Ada-2026', 'Bruno-2026'], 'Pair');
    return {
      card: findCard(after, 'Pair'),
      spentBefore: getYearlyStats(before, 2026).spent,
      spentAfter: getYearlyStats(after, 2026).spent,
    };
  };

  test('never changes the total spent', () => {
    for (const [ada, bruno, spent] of [
      [{ selected: true }, { selected: false }, 10],
      [{ selected: true }, { selected: true, rejectionReason: 'hasIt' }, 10],
      [{ selected: true }, { selected: true }, 50],
    ] as const) {
      const { spentBefore, spentAfter } = merge(ada, bruno);
      assert.equal(spentBefore, spent);
      assert.equal(spentAfter, spent);
    }
  });

  test('keeps details only one card had, and adds up the limits', () => {
    const shop = { id: 'l1', label: 'Shop', url: 'shop.example' };
    const { card } = merge({}, { links: [shop], appreciation: 9 });
    assert.equal(card.ideas.length, 1);
    assert.deepEqual(card.ideas[0].links, [shop]);
    assert.equal(card.ideas[0].appreciation, 9);
    assert.equal(card.targetBudget, 80);
  });

  test('dismissing finds one existing card, whatever its case', () => {
    const before = dataOf(
      createRecipient('Pair', 2026, {
        id: 'pair',
        members: ['Ada', 'Bruno'],
        ideas: [idea({ id: 'a', price: 10, selected: true })],
      }),
      person('ada'),
      { ...person('Ada'), id: 'second' },
    );
    const after = dismissGroup(before, 'pair');
    assert.equal(after.recipients.length, 3);
    assert.equal(getYearlyStats(after, 2026).spent, 10);
  });
});

describe('editing in two places', () => {
  test('a form saves only the fields it changed', () => {
    const before = { title: 'Mug', notes: '', assignees: ['Ada'] };
    const after = { title: 'Cup', notes: '', assignees: ['Ada'] };
    assert.deepEqual(getChanges(before, after), { title: 'Cup' });
  });
});

describe('year budget', () => {
  const withBudget = (name: string, targetBudget: number, year = 2026) => ({
    ...person(name, [], year),
    targetBudget,
  });
  const data = dataOf(
    withBudget('Ada', 100),
    withBudget('Bruno & Carla', 150),
    withBudget('Dora', 0),
    withBudget('Ada', 70, 2025),
  );

  test("is estimated from that year's card budgets", () => {
    assert.deepEqual(getYearBudget(data, 2026), {
      estimate: 250,
      offset: 0,
      limit: 250,
    });
  });

  test('keeps a change apart, and the limit follows the cards', () => {
    const changed = setBudgetOffset(data, 2026, 50);
    assert.equal(getYearBudget(changed, 2026).limit, 300);
    const moreCards = {
      ...changed,
      recipients: [...changed.recipients, withBudget('Eve', 40)],
    };
    assert.deepEqual(getYearBudget(moreCards, 2026), {
      estimate: 290,
      offset: 50,
      limit: 340,
    });
    assert.equal(
      getYearBudget(setBudgetOffset(data, 2026, -400), 2026).limit,
      0,
    );
  });

  test('a change of 0 goes back to the estimate', () => {
    const reset = setBudgetOffset(setBudgetOffset(data, 2026, 50), 2026, 0);
    assert.deepEqual(reset.budgetOffsets, {});
    assert.equal(getYearStatsLimit(reset), 250);
  });

  test('a limit saved by an older page keeps showing the same', () => {
    const old = parseGiftData({
      recipients: data.recipients,
      budgets: { 2026: 400, 2025: 70, 2024: 'x' },
      manualYears: [],
    });
    assert.deepEqual(old?.budgetOffsets, { 2026: 150 });
    assert.equal(old && getYearBudget(old, 2026).limit, 400);
    assert.equal(old && getYearBudget(old, 2025).limit, 70);
    const current = parseGiftData({ ...saved(data), budgets: { 2026: 400 } });
    assert.deepEqual(current?.budgetOffsets, {});
  });
});

const getYearStatsLimit = (data: GiftData) => getYearlyStats(data, 2026).budget;

describe('cards and years', () => {
  test('only the first idea on a card starts selected', () => {
    const draft = idea({ id: 'x' });
    const once = addIdea(dataOf(person('Ada')), 'Ada-2026', draft);
    const twice = addIdea(once, 'Ada-2026', draft);
    assert.deepEqual(
      findCard(twice, 'Ada').ideas.map((i) => i.selected),
      [true, false],
    );
  });

  test('a copied idea forgets who it was for', () => {
    const data = copyIdea(
      dataOf(person('Ada')),
      idea({ id: 'x', assignees: ['Bruno'] }),
      ['Ada-2026'],
    );
    assert.equal(findCard(data, 'Ada').ideas[0].assignees, null);
  });

  test('importing a year skips people already there', () => {
    const { data, count } = importYear(
      dataOf(person('Ada', [], 2025), person('Bruno', [], 2025), person('ada')),
      2025,
      2026,
    );
    assert.equal(count, 1);
    assert.equal(data.recipients.length, 4);
  });

  test('removing a year removes its budget too', () => {
    const data = {
      ...dataOf(person('Ada')),
      budgetOffsets: { 2026: 5, 2025: 6 },
    };
    const after = removeYear(data, 2026);
    assert.deepEqual(after.budgetOffsets, { 2025: 6 });
    assert.deepEqual(getYears(after, 2027), [2025, 2027]);
  });
});

describe('statistics', () => {
  const couple = createRecipient('Ada & Bruno', 2026, {
    id: 'couple',
    ideas: [
      idea({
        id: 'dinner',
        price: 90,
        selected: true,
        appreciation: 8,
        likelihood: 8,
        notes: 'Friday',
      }),
      idea({
        id: 'phone',
        price: 400,
        rejectionReason: 'expensive',
        appreciation: 9,
        likelihood: 3,
      }),
    ],
  });
  const data = {
    ...dataOf(couple, person('Carla')),
    budgetOffsets: { 2026: 60 },
  };

  test('splits shared gifts and lists people with none', () => {
    const stats = getYearlyStats(data, 2026);
    assert.equal(stats.isOver, true);
    assert.equal(stats.percent, 150);
    assert.deepEqual(
      stats.ranking.map((share) => [share.person, share.title, share.price]),
      [
        ['Ada', 'dinner', 45],
        ['Bruno', 'dinner', 45],
        ['Carla', null, 0],
      ],
    );
    assert.equal(getHallOfFame(data).length, 2);
  });

  test('history filters by person and reason, and carries notes', () => {
    const [row, ...others] = getHistory(data, {
      mode: 'bought',
      people: ['Ada'],
      reasons: [],
    });
    assert.equal(others.length, 0);
    assert.equal(row.notes, 'Friday');
    const rejected = (reasons: ('expensive' | 'hasIt')[]) =>
      getHistory(data, { mode: 'rejected', people: [], reasons }).length;
    assert.equal(rejected(['hasIt']), 0);
    assert.equal(rejected(['expensive']), 2);
  });

  test('analytics', () => {
    assert.deepEqual(analytics.getKpis(data), {
      totalSpent: 90,
      giftCount: 1,
      averageCost: 90,
      medianCost: 90,
    });
    const medianOf = (...gifts: [price: number, qty: number][]) =>
      analytics.getKpis(
        dataOf(
          person(
            'Ada',
            gifts.map(([price, qty], index) =>
              idea({ id: String(index), price, qty, selected: true }),
            ),
          ),
        ),
      ).medianCost;
    assert.equal(medianOf(), 0);
    assert.equal(medianOf([400, 1], [10, 1], [20, 1]), 20);
    assert.equal(medianOf([40, 1], [10, 1]), 25);
    assert.equal(medianOf([10, 3], [50, 2]), 10);
    assert.equal(medianOf([50, 2], [10, 2], [99, 0]), 30);
    const intuition = analytics.getIntuition(data);
    assert.deepEqual(
      [intuition.spotOn, intuition.under, intuition.over],
      [50, 50, 0],
    );
    assert.equal(analytics.getMissedGifts(data)[0].title, 'phone');
    assert.equal(analytics.getProfiles(data)[0].indecision, 2);
    assert.equal(analytics.getProfiles(data)[2].indecision, null);
  });

  test('planning habits sort by days before the event', () => {
    const planned = (boughtDate: string) =>
      idea({ id: boughtDate, boughtDate, deliveryDate: '2026-12-24' });
    const habits = analytics.getPlanningHabits(
      dataOf(
        person('Ada', [
          planned('2026-12-22'),
          planned('2026-12-17'),
          planned('2026-11-24'),
          planned('2026-11-23'),
          planned('2026-12-25'),
          planned(''),
        ]),
      ),
    );
    assert.deepEqual(
      habits.map(({ count }) => count),
      [1, 1, 1, 1],
    );
  });

  test('CSV has one row per card', () => {
    const rows = getCsvRows(data, (reason) => reason);
    assert.equal(rows.length, 3);
    assert.deepEqual(rows[1].slice(0, 4), [
      2026,
      'Ada & Bruno',
      'dinner (x1)',
      90,
    ]);
  });
});

test('names and links', () => {
  assert.deepEqual(membersFromName('Ada e Bruno'), ['Ada', 'Bruno']);
  assert.deepEqual(membersFromName('Andrea'), ['Andrea']);
  assert.equal(toSafeUrl('shop.example/x'), 'https://shop.example/x');
  assert.equal(toSafeUrl('javascript:alert(1)'), null);
});

describe('received gifts', () => {
  const draft = (
    overrides: Partial<ReceivedGiftDraft> = {},
  ): ReceivedGiftDraft => ({
    title: 'Kite',
    date: '',
    receivers: ['Ada'],
    givers: ['Elena', 'Fay'],
    category: 'NONE',
    appreciation: 0,
    url: '',
    notes: '',
    ...overrides,
  });

  test('reads data saved before they existed', () => {
    const data = parseGiftData({ recipients: [] });
    assert.deepEqual([data?.household, data?.received], [[], []]);
  });

  test('survives saving and loading', () => {
    const data = received.addReceived(
      received.addMembers(dataOf(), ['Ada', ' ada ', 'Bruno', '']),
      draft(),
      2026,
    );
    assert.deepEqual(data.household, ['Ada', 'Bruno']);
    assert.deepEqual(parseGiftData(JSON.parse(JSON.stringify(data))), data);
  });

  test('takes the year from the date when there is one', () => {
    const added = received.addReceived(dataOf(), draft(), 2026);
    assert.equal(added.received[0].year, 2026);
    const moved = received.updateReceived(
      added,
      added.received[0].id,
      draft({ date: '2024-12-25' }),
    );
    assert.equal(moved.received[0].year, 2024);
    assert.deepEqual(getYears(moved, 2026), [2024, 2026]);
    assert.deepEqual(removeYear(moved, 2024).received, []);
  });

  test('filters by receiver and sorts newest first', () => {
    const data = [
      draft({ title: 'undated' }),
      draft({ title: 'old', date: '2026-01-06', receivers: ['Bruno'] }),
      draft({ title: 'new', date: '2026-12-06', receivers: ['Ada', 'Bruno'] }),
    ].reduce((all, gift) => received.addReceived(all, gift, 2026), dataOf());
    const titles = (people?: string[]) =>
      received.getReceived(data, 2026, people).map(({ title }) => title);
    assert.deepEqual(titles(), ['new', 'old', 'undated']);
    assert.deepEqual(titles(['Bruno']), ['new', 'old']);
  });

  test('suggests known people who are not us', () => {
    const data = received.addReceived(
      { ...dataOf(person('Ada'), person('Gus')), household: ['Ada'] },
      draft(),
      2026,
    );
    assert.deepEqual(received.getKnownGivers(data), ['Elena', 'Fay', 'Gus']);
  });

  test('keeps the gifts of someone who left the household', () => {
    const data = received.removeMember(
      received.addReceived({ ...dataOf(), household: ['Ada'] }, draft(), 2026),
      'Ada',
    );
    assert.deepEqual(data.household, []);
    assert.deepEqual(data.received[0].receivers, ['Ada']);
  });
});

describe('category guess', () => {
  test('a word in the name picks the category', () => {
    assert.equal(guessCategory('Wool scarf'), 'CLOTHING');
    assert.equal(guessCategory('Wireless Headphones'), 'TECH');
    assert.equal(guessCategory('Biglietti per il concerto'), 'EXPERIENCE');
  });
  test('accents and case do not matter, short words match whole', () => {
    assert.equal(guessCategory('CAFFÈ MUG'), 'HOME');
    assert.equal(guessCategory('Cupcake mix'), 'NONE');
  });
  test('the first word that matches decides', () => {
    assert.equal(guessCategory('Book light lamp'), 'BOOKS');
  });
  test('no match, no category', () => {
    assert.equal(guessCategory('Something nice'), 'NONE');
    assert.equal(guessCategory(''), 'NONE');
  });
});

describe('variant price range', () => {
  const variant = (price: number) =>
    VariantSchema.parse({ id: String(price), title: 'Model', price });
  test('lowest and highest priced variant; unpriced ones skipped', () => {
    const idea = IdeaSchema.parse({
      id: 'a',
      title: 'Lamp',
      variants: [variant(120), variant(0), variant(79)],
    });
    assert.deepEqual(getVariantPriceRange(idea), { min: 79, max: 120 });
  });
  test('null without priced variants', () => {
    const idea = IdeaSchema.parse({
      id: 'a',
      title: 'Lamp',
      variants: [variant(0)],
    });
    assert.equal(getVariantPriceRange(idea), null);
  });
});

describe('duplicate a person', () => {
  const scarf = idea({
    id: 'i1',
    selected: true,
    appreciation: 8,
    boughtDate: '2026-12-01',
    assignees: ['Ada'],
    links: [{ id: 'l1', label: '', url: 'shop.example/scarf' }],
  });
  const ada = createRecipient('Ada', 2026, {
    ideas: [scarf],
    targetBudget: 50,
  });
  const bruno = createRecipient('Bruno', 2026);
  const parsed = parseGiftData({ recipients: [ada, bruno] });
  assert.ok(parsed);
  const data = parsed;

  test('adds the copy right after the original, under the new name', () => {
    const { recipients } = duplicateRecipient(data, ada.id, 'Carla');
    assert.deepEqual(
      recipients.map((r) => r.name),
      ['Ada', 'Carla', 'Bruno'],
    );
    assert.equal(recipients[1]?.targetBudget, 50);
    assert.equal(recipients[1]?.year, 2026);
  });

  test('copies the ideas fresh: new ids, nothing chosen, bought or rated', () => {
    const copy = duplicateRecipient(data, ada.id, 'Carla').recipients[1]
      ?.ideas[0];
    assert.ok(copy);
    assert.equal(copy.title, scarf.title);
    assert.notEqual(copy.id, scarf.id);
    assert.notEqual(copy.links[0]?.id, 'l1');
    assert.equal(copy.links[0]?.url, 'shop.example/scarf');
    assert.equal(copy.selected, false);
    assert.equal(copy.appreciation, 0);
    assert.equal(copy.boughtDate, '');
    assert.equal(copy.assignees, null);
  });

  test('leaves the original untouched', () => {
    const before = structuredClone(data);
    duplicateRecipient(data, ada.id, 'Carla');
    assert.deepEqual(data, before);
  });
});

describe('renameRecipient', () => {
  test("a person's members follow the name; a group keeps its members", () => {
    const ada = createRecipient('Ada', 2026, { id: 'a' });
    const group = createRecipient('Parents', 2026, {
      id: 'g',
      members: ['Ada', 'Bruno'],
    });
    const data = dataOf(ada, group);
    const renamed = renameRecipient(
      renameRecipient(data, 'a', ' Ada & Carla '),
      'g',
      'Mum & Dad',
    );
    assert.equal(renamed.recipients[0]?.name, 'Ada & Carla');
    assert.deepEqual(renamed.recipients[0]?.members, ['Ada', 'Carla']);
    assert.equal(renamed.recipients[1]?.name, 'Mum & Dad');
    assert.deepEqual(renamed.recipients[1]?.members, ['Ada', 'Bruno']);
  });
});

describe('researched marks', () => {
  test('data saved before them loads with nothing marked', () => {
    const parsed = parseGiftData({
      recipients: [
        {
          id: 'r',
          name: 'Ada',
          members: ['Ada'],
          year: 2026,
          ideas: [{ id: 'i', title: 'Scarf' }],
        },
      ],
      budgetOffsets: {},
      manualYears: [],
      household: [],
      received: [],
    });
    assert.ok(parsed);
    assert.equal(parsed.recipients[0]?.isResearched, false);
    assert.equal(parsed.recipients[0]?.ideas[0]?.isResearched, false);
  });

  test('a new year starts unresearched; a duplicate keeps its options marked', () => {
    const ada = createRecipient('Ada', 2025, {
      id: 'a',
      isResearched: true,
      ideas: [
        IdeaSchema.parse({ id: 'i', title: 'Scarf', isResearched: true }),
      ],
    });
    const data = dataOf(ada);
    const imported = importYear(data, 2025, 2026).data.recipients[1];
    assert.equal(imported?.isResearched, false);
    const copy = duplicateRecipient(data, 'a', 'Bruno').recipients[1];
    assert.equal(copy?.ideas[0]?.isResearched, true);
  });
});

describe('person notes', () => {
  test('a new year keeps what is known about the person; a duplicate does not', () => {
    const ada = createRecipient('Ada', 2025, { id: 'a', notes: 'Size M' });
    const data = dataOf(ada);
    assert.equal(
      importYear(data, 2025, 2026).data.recipients[1]?.notes,
      'Size M',
    );
    assert.equal(
      duplicateRecipient(data, 'a', 'Bruno').recipients[1]?.notes,
      '',
    );
  });
});

describe('chosen variant price', () => {
  test('loading takes the price from the chosen variant', () => {
    const data = parseGiftData({
      recipients: [
        {
          id: 'r1',
          name: 'Ada',
          year: 2026,
          ideas: [
            {
              id: 'i1',
              title: 'Lamp',
              price: 0,
              selected: true,
              chosenVariant: 'v1',
              variants: [{ id: 'v1', title: 'Big', price: 35 }],
            },
          ],
        },
      ],
    });
    assert.equal(data?.recipients[0]?.ideas[0]?.price, 35);
  });
});

describe('variant fields', () => {
  const scarf = (overrides: Partial<Idea> = {}) =>
    idea({
      id: 'scarf',
      price: 20,
      likelihood: 6,
      category: 'CLOTHING',
      variants: [
        VariantSchema.parse({ id: 'grey', title: 'Grey', price: 25 }),
        VariantSchema.parse({ id: 'navy', title: 'Navy', price: 30 }),
      ],
      ...overrides,
    });
  const getScarf = (data: GiftData) => data.recipients[0].ideas[0];

  test('older variants take what describes the item from their option', () => {
    const data = parseGiftData({
      schemaVersion: 6,
      recipients: [
        {
          id: 'r1',
          name: 'Ada',
          members: ['Ada'],
          year: 2026,
          ideas: [
            {
              id: 'scarf',
              title: 'Scarf',
              likelihood: 6,
              category: 'CLOTHING',
              boughtDate: '2026-12-01',
              chosenVariant: 'grey',
              variants: [
                { id: 'grey', title: 'Grey', price: 25 },
                { id: 'navy', title: 'Navy', price: 30 },
              ],
            },
          ],
        },
      ],
      budgetOffsets: {},
      manualYears: [],
      household: [],
      received: [],
    });
    const [grey, navy] = data ? getScarf(data).variants : [];
    assert.deepEqual(
      [grey?.likelihood, grey?.category, grey?.boughtDate],
      [6, 'CLOTHING', '2026-12-01'],
      'the chosen one also takes what happened to the option',
    );
    assert.deepEqual(
      [navy?.likelihood, navy?.category, navy?.boughtDate],
      [6, 'CLOTHING', ''],
    );
    assert.equal(data && getScarf(data).price, 25, 'the price stays its own');
  });

  test('a variant keeps its own values when the data is current', () => {
    const own = scarf({
      variants: [
        VariantSchema.parse({ id: 'grey', title: 'Grey', likelihood: 9 }),
      ],
    });
    const data = parseGiftData(saved(dataOf(person('Ada', [own]))));
    assert.equal(data && getScarf(data).variants[0]?.likelihood, 9);
  });

  test('choosing a variant sets the option, and editing either keeps both in step', () => {
    let data = dataOf(
      person('Ada', [
        scarf({
          variants: [
            VariantSchema.parse({ id: 'grey', price: 25, likelihood: 9 }),
            VariantSchema.parse({ id: 'navy', price: 30, likelihood: 4 }),
          ],
        }),
      ]),
    );
    data = chooseVariant(data, 'Ada-2026', 'scarf', 'grey');
    assert.deepEqual(
      [getScarf(data).price, getScarf(data).likelihood],
      [25, 9],
    );

    data = updateIdea(data, 'Ada-2026', 'scarf', { likelihood: 7 });
    assert.equal(getScarf(data).variants[0]?.likelihood, 7);
    assert.equal(getScarf(data).variants[1]?.likelihood, 4, 'others stay');

    data = updateIdea(data, 'Ada-2026', 'scarf', {
      variants: getScarf(data).variants.map((variant) =>
        variant.id === 'grey' ? { ...variant, qty: 2 } : variant,
      ),
    });
    assert.equal(getScarf(data).qty, 2);

    data = chooseVariant(data, 'Ada-2026', 'scarf', '');
    data = updateIdea(data, 'Ada-2026', 'scarf', { likelihood: 1 });
    assert.equal(
      getScarf(data).variants[0]?.likelihood,
      7,
      'with nothing chosen, variants are left alone',
    );
  });

  test('a new variant starts with what describes the option, not what happened to it', () => {
    const variant = createVariant(
      scarf({ qty: 2, rejectionReason: 'hasIt', appreciation: 8 }),
      { title: 'Red' },
    );
    assert.deepEqual(
      [variant.title, variant.qty, variant.likelihood, variant.category],
      ['Red', 2, 6, 'CLOTHING'],
    );
    assert.deepEqual([variant.rejectionReason, variant.appreciation], ['', 0]);
  });

  test('a duplicate card resets what happened to every variant', () => {
    const rated = scarf({
      variants: [
        VariantSchema.parse({
          id: 'grey',
          appreciation: 8,
          boughtDate: '2026-12-01',
          rejectionReason: 'hasIt',
        }),
      ],
    });
    const data = duplicateRecipient(
      dataOf(person('Ada', [rated])),
      'Ada-2026',
      'Bruno',
    );
    const [grey] = data.recipients[1].ideas[0].variants;
    assert.deepEqual(
      [grey?.appreciation, grey?.boughtDate, grey?.rejectionReason],
      [0, '', ''],
    );
  });

  test('copying an option to someone else is not held back by its chosen variant', () => {
    const chosen = scarf({ chosenVariant: 'grey', assignees: ['Ada'] });
    const ada = person('Ada', [
      updateIdea(dataOf(person('Ada', [chosen])), 'Ada-2026', 'scarf', {
        assignees: ['Ada'],
      }).recipients[0].ideas[0],
    ]);
    const data = copyIdea(dataOf(ada, person('Bruno')), getScarf(dataOf(ada)), [
      'Bruno-2026',
    ]);
    const copy = parseGiftData(saved(data))?.recipients[1].ideas[0];
    assert.equal(copy?.assignees, null);
  });
});

describe('variant order', () => {
  test('most likely first; ties keep the order they were added in', () => {
    const variants = [
      VariantSchema.parse({ id: 'a', likelihood: 4 }),
      VariantSchema.parse({ id: 'b', likelihood: 9 }),
      VariantSchema.parse({ id: 'c', likelihood: 4 }),
    ];
    assert.deepEqual(
      byLikelihood(variants).map(({ id }) => id),
      ['b', 'a', 'c'],
    );
    assert.deepEqual(
      variants.map(({ id }) => id),
      ['a', 'b', 'c'],
      'the data keeps its order',
    );
  });
});

describe('budget per person', () => {
  const card = (
    name: string,
    year: number,
    targetBudget: number,
    spent: number,
    isArchived = false,
  ) =>
    createRecipient(name, year, {
      id: `${name}-${year}`,
      targetBudget,
      isArchived,
      ideas:
        spent > 0 ?
          [idea({ id: `${name}-${year}-gift`, price: spent, selected: true })]
        : [],
    });

  test('counts finished years, most often over first', () => {
    const data = dataOf(
      card('Ada', 2024, 50, 60),
      card('Ada', 2025, 50, 70),
      card('Bruno', 2024, 100, 80),
      card('bruno', 2025, 100, 100),
      card('Ada & Bruno', 2025, 80, 40),
      // This year: open cards wait, done ones count.
      card('Ada', 2026, 50, 0),
      card('Bruno', 2026, 100, 50, true),
      // No budget: nothing to compare.
      card('Carla', 2025, 0, 30),
    );
    const records = analytics.getBudgetRecords(data, 2026);
    assert.deepEqual(
      records.map(({ name, overCount, underCount, years }) => [
        name,
        overCount,
        underCount,
        years.length,
      ]),
      [
        ['Ada', 2, 0, 2],
        ['Bruno', 0, 2, 3],
        ['Ada & Bruno', 0, 1, 1],
      ],
    );
    assert.equal(Math.round(records[0].averagePercent), 130);
    assert.equal(
      Math.round(records[1].averagePercent),
      77,
      'on budget counts neither over nor under',
    );
  });
});
