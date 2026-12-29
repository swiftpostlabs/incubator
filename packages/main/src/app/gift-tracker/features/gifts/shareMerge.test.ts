import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { parseGiftData } from './services/parseGiftData.ts';
import {
  emptyStoredData,
  resolveGiftData,
  storeGiftData,
} from './services/pool.ts';
import { createRecipient } from './services/recipients.ts';
import {
  addVersion,
  decodeSharedCards,
  encodeSharedCards,
  expandId,
  parseSharedFile,
  shortenId,
  toSharedCards,
  toSharedFile,
} from './services/shareLink.ts';
import type { KnownVersions, SharedCard } from './services/shareLink.ts';
import { mergeSharedCards } from './services/shareMerge.ts';
import { IdeaSchema } from './types.ts';
import type { Idea, Recipient, StoredGiftData } from './types.ts';
import { applyIdeaChanges } from './utils/gifts.ts';

const CARD = '1b4e28ba-2fa1-11d2-883f-0016d3cca427';
const LAST_YEAR = '7d444840-9dc0-41d1-b245-5ffdce74fad2';
const SCARF = '6fa459ea-ee8a-3ca4-894e-db77e160355e';
const BOOK = '16fd2706-8baf-433b-82eb-8c7fada847da';

const save = (recipients: Recipient[]) =>
  storeGiftData(emptyStoredData(), {
    ...resolveGiftData(emptyStoredData()),
    themes: [{ id: 't1', name: 'Winter wear', notes: '', links: [] }],
    recipients,
  });

/** Ada's card, saved, so items exist. */
const saved = () => {
  // The option shows its chosen variant's values.
  const own = {
    price: 30,
    qty: 2,
    likelihood: 8,
    boughtDate: '2026-11-02',
    deliveryId: 'd1',
    deliveryCost: 6,
  };
  return save([
    createRecipient('Ada', 2026, {
      id: CARD,
      notes: 'Size M',
      targetBudget: 80,
      ideas: [
        IdeaSchema.parse({
          ...own,
          id: SCARF,
          title: 'Wool scarf',
          selected: true,
          themeId: 't1',
          labels: ['recommended'],
          notes: 'Soft',
          personNotes: 'Loves green',
          links: [{ id: 'l1', label: '', url: 'https://shop.example/scarf' }],
          variants: [
            { ...own, id: 'grey', title: 'Grey' },
            { id: 'navy', title: 'Navy', price: 35 },
          ],
          chosenVariant: 'grey',
          deliveries: [{ id: 'd1', label: 'Courier', amount: 6 }],
        }),
        IdeaSchema.parse({ id: BOOK, title: 'Atlas', price: 12 }),
      ],
    }),
  ]);
};

const cardOf = (data: StoredGiftData) =>
  resolveGiftData(data).recipients.find(({ id }) => id === CARD);
const optionOf = (data: StoredGiftData, id: string) =>
  cardOf(data)?.ideas.find((idea) => idea.id === id);

/** Edits every card as the page would, then saves. */
const edit = (data: StoredGiftData, change: (ideas: Idea[]) => Idea[]) => {
  const shown = resolveGiftData(data);
  return storeGiftData(data, {
    ...shown,
    recipients: shown.recipients.map((card) => ({
      ...card,
      ideas: change(card.ideas),
    })),
  });
};

const change = (id: string, changes: Partial<Idea>) => (ideas: Idea[]) =>
  ideas.map((idea) => (idea.id === id ? { ...idea, ...changes } : idea));

interface ShareOptions {
  cardIds?: string[];
  ideaIds?: string[];
  variantIds?: string[];
  isPersonal?: boolean;
}

/** The link for these cards and options; all of Ada's card by default. */
const share = (
  data: StoredGiftData,
  {
    cardIds = [CARD],
    ideaIds,
    variantIds,
    isPersonal = false,
  }: ShareOptions = {},
  versions: KnownVersions = {},
) => {
  const shown = resolveGiftData(data);
  const all = shown.recipients.flatMap(({ ideas }) =>
    ideas.map(({ id }) => id),
  );
  return toSharedCards(
    shown,
    { cardIds, ideaIds: ideaIds ?? all, variantIds, isPersonal },
    versions,
  );
};

const mergeOk = (options: Parameters<typeof mergeSharedCards>[0]) => {
  const result = mergeSharedCards(options);
  if (result.kind !== 'merged') {
    assert.fail(JSON.stringify(result.conflicts.map(({ path }) => path)));
  }
  return result.data;
};

const open = (cards: SharedCard[], stored = emptyStoredData()) =>
  mergeOk({ stored, cards });

/** A browser: its data, and the versions it passed on or took in. */
class Device {
  data: StoredGiftData;
  versions: SharedCard[] = [];

  constructor(data: StoredGiftData) {
    this.data = data;
  }

  send(options?: ShareOptions) {
    const cards = share(this.data, options, { [CARD]: this.versions });
    this.remember(cards);
    return cards;
  }

  merge(cards: SharedCard[], answers = {}) {
    return mergeSharedCards({
      stored: this.data,
      cards,
      versions: { [CARD]: this.versions },
      answers,
    });
  }

  receive(cards: SharedCard[]) {
    this.data = mergeOk({
      stored: this.data,
      cards,
      versions: { [CARD]: this.versions },
    });
    this.remember(cards);
  }

  remember(cards: SharedCard[]) {
    this.versions = cards.reduce(addVersion, this.versions);
  }

  edit(changeIdeas: (ideas: Idea[]) => Idea[]) {
    this.data = edit(this.data, changeIdeas);
  }
}

/** Two browsers that both have Ada's card, sent from the first. */
const pair = (options?: ShareOptions) => {
  const mine = new Device(saved());
  const theirs = new Device(emptyStoredData());
  theirs.receive(mine.send(options));
  return { mine, theirs };
};

describe('sharing cards in a link', () => {
  test('ids: a UUID in 22 characters, any other as it is', () => {
    assert.equal(shortenId(CARD).length, 22);
    for (const id of [CARD, 'it~a~b', 'abcdefghijklmnopqrstuv']) {
      assert.equal(expandId(shortenId(id)), id);
    }
  });

  test('round trip through the address', async () => {
    const cards = share(saved(), { isPersonal: true });
    const hash = await encodeSharedCards(cards);
    assert.match(hash, /^c2=[A-Za-z0-9_-]+$/);
    assert.deepEqual(await decodeSharedCards(`#${hash}`), cards);
    assert.equal(await decodeSharedCards('#c2=not-a-card'), null);
    assert.equal(await decodeSharedCards('#something'), null);
  });

  test('round trip through a file, never taken for a backup', () => {
    const cards = share(saved(), { isPersonal: true });
    const file: unknown = JSON.parse(JSON.stringify(toSharedFile(cards)));
    assert.deepEqual(parseSharedFile(file), cards);
    assert.equal(parseGiftData(file), null);
    assert.equal(parseSharedFile(saved()), null);
  });

  test('a link of the first form still opens', async () => {
    const [card] = share(saved());
    const packed = await new Response(
      new Blob([JSON.stringify(card)])
        .stream()
        .pipeThrough(new CompressionStream('deflate-raw')),
    ).arrayBuffer();
    const hash = `#c1=${Buffer.from(packed).toString('base64url')}`;
    assert.deepEqual(await decodeSharedCards(hash), [card]);
  });

  test('personal details only when asked for', () => {
    const plain = JSON.stringify(share(saved()));
    const personal = JSON.stringify(share(saved(), { isPersonal: true }));
    for (const secret of ['Loves green', '2026-11-02', 'Size M']) {
      assert.ok(!plain.includes(secret), secret);
      assert.ok(personal.includes(secret), secret);
    }
    const [card] = share(saved());
    assert.equal(card.g, undefined, 'the budget');
  });

  test('added on another side: the same card, ids and gifts', () => {
    const other = open(share(saved(), { isPersonal: true }));
    const scarf = optionOf(other, SCARF);
    assert.equal(cardOf(other)?.name, 'Ada');
    assert.equal(cardOf(other)?.notes, 'Size M');
    assert.equal(cardOf(other)?.targetBudget, 80);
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
    assert.equal(scarf?.deliveryId, scarf?.deliveries[0]?.id);
    assert.equal(scarf?.links[0]?.url, 'https://shop.example/scarf');
    assert.equal(other.items.length, 2);
  });

  test("a variant's own delivery goes along", () => {
    const picked = { deliveryId: 'v1', deliveryCost: 1 };
    const data = edit(saved(), (ideas) =>
      ideas.map((idea) =>
        idea.id !== SCARF ?
          idea
        : {
            ...idea,
            ...picked,
            variants: idea.variants.map((variant) =>
              variant.id !== 'grey' ?
                variant
              : {
                  ...variant,
                  ...picked,
                  deliveries: [{ id: 'v1', label: 'Pickup', amount: 1 }],
                },
            ),
          },
      ),
    );
    const scarf = optionOf(open(share(data)), SCARF);
    const grey = scarf?.variants.find(({ title }) => title === 'Grey');
    assert.equal(grey?.deliveries[0]?.label, 'Pickup');
    assert.equal(scarf?.deliveryId, grey?.deliveries[0]?.id);
    assert.equal(scarf?.deliveryCost, 1);
  });

  test('a person whole: every year, a repeated gift still one gift', () => {
    const shown = resolveGiftData(saved());
    const scarf = optionOf(saved(), SCARF);
    assert.ok(scarf);
    const data = storeGiftData(saved(), {
      ...shown,
      recipients: [
        ...shown.recipients,
        createRecipient('Ada', 2025, {
          id: LAST_YEAR,
          ideas: [{ ...scarf, id: 'old', selected: false }],
        }),
      ],
    });
    assert.equal(data.items.length, 2);
    const other = open(share(data, { cardIds: [CARD, LAST_YEAR] }));
    const old = resolveGiftData(other).recipients.find(
      ({ year }) => year === 2025,
    )?.ideas[0];
    assert.equal(other.recipients.length, 2);
    assert.equal(other.items.length, 2);
    assert.equal(old?.itemId, optionOf(other, SCARF)?.itemId);
    assert.equal(old?.price, 30);
    assert.notEqual(old?.chosenVariant, '');
    assert.equal(old?.chosenVariant, optionOf(other, SCARF)?.chosenVariant);
  });

  test('a card made here for the same people and year is joined', () => {
    const own = save([
      createRecipient('ada', 2026, {
        id: 'own',
        notes: 'My note',
        targetBudget: 50,
        ideas: [IdeaSchema.parse({ id: 'mug', title: 'Mug' })],
      }),
    ]);
    const joined = open(share(saved()), own);
    assert.equal(joined.recipients.length, 1);
    assert.deepEqual(
      cardOf(joined)
        ?.ideas.map(({ title }) => title)
        .sort(),
      ['Atlas', 'Mug', 'Wool scarf'],
    );
    assert.equal(cardOf(joined)?.notes, 'My note');
    assert.equal(cardOf(joined)?.targetBudget, 50);
  });
});

describe('a link that comes back', () => {
  test('changes on different fields merge; what it left out stays', () => {
    const { mine, theirs } = pair();
    mine.edit(change(BOOK, { likelihood: 9 }));
    theirs.edit((ideas) => [
      ...change(BOOK, { price: 15 })(ideas),
      IdeaSchema.parse({ id: 'mug', title: 'Mug', price: 9 }),
    ]);
    mine.receive(theirs.send());
    assert.equal(optionOf(mine.data, BOOK)?.price, 15);
    assert.equal(optionOf(mine.data, BOOK)?.likelihood, 9);
    assert.equal(optionOf(mine.data, 'mug')?.title, 'Mug');
    assert.equal(optionOf(mine.data, SCARF)?.personNotes, 'Loves green');
    assert.equal(optionOf(mine.data, SCARF)?.chosenVariant, 'grey');
  });

  test('the same field changed on both sides asks, and either answer holds', () => {
    for (const [side, title] of [
      ['remote', 'Blue atlas'],
      ['local', 'Red atlas'],
    ] as const) {
      const { mine, theirs } = pair();
      mine.edit(change(BOOK, { title: 'Red atlas' }));
      theirs.edit(change(BOOK, { title: 'Blue atlas' }));
      const cards = theirs.send();
      const asked = mine.merge(cards);
      assert.ok(asked.kind === 'conflict');
      assert.equal(asked.conflicts.length, 1);
      const settled = mine.merge(
        cards,
        Object.fromEntries(asked.conflicts.map(({ key }) => [key, side])),
      );
      assert.ok(settled.kind === 'merged');
      assert.equal(optionOf(settled.data, BOOK)?.title, title);
    }
  });

  test('an answer to an older link does not undo later edits', () => {
    const { mine, theirs } = pair();
    mine.edit(change(BOOK, { price: 20 }));
    mine.send();
    mine.receive(theirs.send());
    assert.equal(optionOf(mine.data, BOOK)?.price, 20);
  });

  test('without a version both know, a difference asks', () => {
    const { mine, theirs } = pair();
    theirs.edit(change(BOOK, { title: 'Blue atlas' }));
    const [stored, cards] = [mine.data, theirs.send()];
    const asked = mergeSharedCards({ stored, cards });
    assert.ok(asked.kind === 'conflict');
    const settled = mergeOk({
      stored,
      cards,
      answers: Object.fromEntries(
        asked.conflicts.map(({ key }) => [key, 'local' as const]),
      ),
    });
    assert.equal(optionOf(settled, BOOK)?.title, 'Atlas');
  });

  test('personal notes written on both sides ask', () => {
    const { mine, theirs } = pair();
    theirs.edit(change(SCARF, { personNotes: 'Prefers blue' }));
    const asked = mine.merge(theirs.send({ isPersonal: true }));
    assert.ok(asked.kind === 'conflict');
    assert.ok(asked.conflicts.some(({ path }) => path.includes('personNotes')));
  });

  test('a variant removed here stays removed', () => {
    const { mine, theirs } = pair();
    mine.edit((ideas) =>
      ideas.map((idea) => ({
        ...idea,
        variants: idea.variants.filter(({ id }) => id !== 'navy'),
      })),
    );
    mine.receive(theirs.send());
    assert.deepEqual(
      optionOf(mine.data, SCARF)?.variants.map(({ title }) => title),
      ['Grey'],
    );
  });

  test('an option deleted there goes; one left out of the link stays', () => {
    const whole = pair();
    whole.theirs.edit((ideas) => ideas.filter(({ id }) => id !== BOOK));
    whole.mine.receive(whole.theirs.send());
    assert.equal(optionOf(whole.mine.data, BOOK), undefined);

    const part = pair();
    part.theirs.edit(change(BOOK, { likelihood: 3 }));
    part.mine.receive(part.theirs.send({ ideaIds: [BOOK] }));
    assert.equal(optionOf(part.mine.data, BOOK)?.likelihood, 3);
    assert.deepEqual(
      cardOf(part.mine.data)?.ideas.map(({ id }) => id),
      [SCARF, BOOK],
    );
  });

  test('one gift sent, then answered with that card whole', () => {
    const { mine, theirs } = pair({ ideaIds: [SCARF] });
    assert.equal(optionOf(theirs.data, BOOK), undefined);
    mine.receive(theirs.send());
    assert.equal(optionOf(mine.data, BOOK)?.title, 'Atlas');
    theirs.receive(mine.send());
    assert.equal(optionOf(theirs.data, BOOK)?.title, 'Atlas');
  });

  test('gifts sent one by one merge each on its own, asking nothing', () => {
    const { mine, theirs } = pair();
    // Many single links must not push out the copy of the other gift.
    for (let likelihood = 1; likelihood < 10; likelihood++) {
      mine.edit(change(BOOK, { likelihood }));
      theirs.receive(mine.send({ ideaIds: [BOOK] }));
    }
    theirs.edit(change(SCARF, { labels: ['safeBet'] }));
    mine.edit(change(SCARF, { notes: 'Very soft' }));
    mine.receive(theirs.send({ ideaIds: [SCARF] }));
    theirs.receive(mine.send({ ideaIds: [SCARF] }));
    for (const { data } of [mine, theirs]) {
      assert.equal(optionOf(data, BOOK)?.likelihood, 9);
      assert.deepEqual(optionOf(data, SCARF)?.labels, ['safeBet']);
      assert.equal(optionOf(data, SCARF)?.notes, 'Very soft');
    }
  });

  test('a variant left out stays; the chosen one always goes along', () => {
    const { mine, theirs } = pair({ variantIds: [] });
    const titles = ({ data }: Device) =>
      optionOf(data, SCARF)?.variants.map(({ title }) => title);
    assert.deepEqual(titles(theirs), ['Grey']);
    theirs.edit(change(SCARF, { notes: 'Softer' }));
    mine.receive(theirs.send({ variantIds: [] }));
    assert.equal(optionOf(mine.data, SCARF)?.notes, 'Softer');
    assert.deepEqual(titles(mine), ['Grey', 'Navy']);
    assert.equal(optionOf(mine.data, SCARF)?.chosenVariant, 'grey');
    theirs.receive(mine.send());
    assert.deepEqual(titles(theirs), ['Grey', 'Navy']);
    mine.edit(change(SCARF, { notes: 'Softest' }));
    theirs.receive(mine.send({ ideaIds: [SCARF], variantIds: [] }));
    assert.equal(optionOf(theirs.data, SCARF)?.notes, 'Softest');
    assert.deepEqual(titles(theirs), ['Grey', 'Navy']);
  });

  test('Undo forgets the link: answering then deletes and reverts nothing', () => {
    const { mine, theirs } = pair();
    mine.edit((ideas) => [
      ...change(BOOK, { price: 20 })(ideas),
      IdeaSchema.parse({ id: 'mug', title: 'Mug' }),
    ]);
    const { data, versions } = theirs;
    const second = mine.send();
    theirs.receive(second);
    Object.assign(theirs, { data, versions });
    mine.receive(theirs.send());
    assert.equal(optionOf(mine.data, BOOK)?.price, 20);
    assert.equal(optionOf(mine.data, 'mug')?.title, 'Mug');
    theirs.receive(second);
    assert.equal(optionOf(theirs.data, 'mug')?.title, 'Mug');
  });

  test('a link opened again changes nothing back', () => {
    const { mine, theirs } = pair();
    const again = mine.send();
    theirs.edit((ideas) =>
      change(SCARF, { notes: 'Mine' })(ideas.filter(({ id }) => id !== BOOK)),
    );
    theirs.receive(again);
    assert.equal(optionOf(theirs.data, BOOK), undefined);
    assert.equal(optionOf(theirs.data, SCARF)?.notes, 'Mine');
  });

  test('an older link opened late changes nothing back', () => {
    const { mine, theirs } = pair();
    mine.edit((ideas) => [
      ...change(BOOK, { price: 15 })(ideas),
      IdeaSchema.parse({ id: 'mug', title: 'Mug' }),
    ]);
    const older = mine.send();
    mine.edit((ideas) =>
      change(BOOK, { price: 12 })(ideas.filter(({ id }) => id !== 'mug')),
    );
    const newer = mine.send();
    theirs.receive(newer);
    theirs.receive(older);
    assert.equal(optionOf(theirs.data, BOOK)?.price, 12);
    assert.equal(optionOf(theirs.data, 'mug'), undefined);
  });

  test('a change back to an earlier value still arrives', () => {
    const { mine, theirs } = pair();
    for (const price of [15, 12]) {
      mine.edit(change(BOOK, { price }));
      theirs.receive(mine.send());
      assert.equal(optionOf(theirs.data, BOOK)?.price, price);
    }
  });

  test('another variant chosen or renamed there keeps its own record here', () => {
    const { mine, theirs } = pair();
    const noted = { boughtDate: '2026-12-20', appreciation: 9 };
    mine.edit((ideas) =>
      ideas.map((idea) => ({
        ...idea,
        variants: idea.variants.map((variant) =>
          variant.id === 'navy' ? { ...variant, ...noted } : variant,
        ),
      })),
    );
    theirs.receive(mine.send());
    const navyOf = (data: StoredGiftData) =>
      optionOf(data, SCARF)?.variants.find(({ title }) =>
        title.startsWith('Navy'),
      );
    theirs.edit((ideas) =>
      ideas.map((idea) => ({
        ...idea,
        variants: idea.variants.map((variant) =>
          variant.title === 'Navy' ?
            { ...variant, title: 'Navy blue' }
          : variant,
        ),
      })),
    );
    mine.receive(theirs.send());
    assert.equal(navyOf(mine.data)?.title, 'Navy blue');
    assert.equal(navyOf(mine.data)?.boughtDate, '2026-12-20');

    theirs.edit((ideas) =>
      ideas.map((idea) =>
        idea.id === SCARF ?
          applyIdeaChanges(idea, { chosenVariant: navyOf(theirs.data)?.id })
        : idea,
      ),
    );
    mine.receive(theirs.send());
    assert.equal(optionOf(mine.data, SCARF)?.chosenVariant, 'navy');
    assert.equal(navyOf(mine.data)?.boughtDate, '2026-12-20');
    assert.equal(navyOf(mine.data)?.appreciation, 9);
    const grey = optionOf(mine.data, SCARF)?.variants[0];
    assert.equal(grey?.boughtDate, '2026-11-02');
  });

  test('a gift sent alone and deleted there goes here too', () => {
    const { mine, theirs } = pair({ ideaIds: [BOOK] });
    theirs.receive(mine.send({ ideaIds: [SCARF] }));
    theirs.edit((ideas) => ideas.filter(({ id }) => id !== BOOK));
    mine.receive(theirs.send());
    assert.equal(optionOf(mine.data, BOOK), undefined);
    assert.equal(optionOf(mine.data, SCARF)?.title, 'Wool scarf');
  });

  test('personal details arrive from a link opened after a later plain one', () => {
    const { mine, theirs } = pair();
    mine.edit(change(SCARF, { personNotes: 'Loves wool' }));
    const personal = mine.send({ isPersonal: true });
    mine.edit(change(BOOK, { price: 13 }));
    theirs.receive(mine.send());
    theirs.receive(personal);
    assert.equal(optionOf(theirs.data, SCARF)?.personNotes, 'Loves wool');
    assert.equal(optionOf(theirs.data, BOOK)?.price, 13);
  });

  test('a personal note emptied there is emptied here', () => {
    const mine = new Device(saved());
    const theirs = new Device(emptyStoredData());
    theirs.receive(mine.send({ isPersonal: true }));
    mine.edit(change(BOOK, { price: 13 }));
    theirs.receive(mine.send());
    theirs.edit(change(SCARF, { personNotes: '' }));
    mine.receive(theirs.send({ isPersonal: true }));
    assert.equal(optionOf(mine.data, SCARF)?.personNotes, '');
  });

  test('many gifts sent one by one: one deleted since does not come back', () => {
    const ids = Array.from({ length: 12 }, (_, index) => `gift${index}`);
    const mine = new Device(
      save([
        createRecipient('Ada', 2026, {
          id: CARD,
          ideas: ids.map((id) => IdeaSchema.parse({ id, title: id })),
        }),
      ]),
    );
    const theirs = new Device(emptyStoredData());
    ids.forEach((id) => {
      theirs.receive(mine.send({ ideaIds: [id] }));
    });
    mine.edit((ideas) => ideas.filter(({ id }) => id !== 'gift0'));
    theirs.edit((ideas) => ideas.filter(({ id }) => id !== 'gift1'));
    mine.receive(theirs.send());
    assert.equal(optionOf(mine.data, 'gift0'), undefined);
    assert.equal(optionOf(mine.data, 'gift1'), undefined);
    assert.equal(cardOf(mine.data)?.ideas.length, 10);
  });

  /** As the release before this wrote it. */
  const asBefore = (cards: SharedCard[]) =>
    cards.map(({ v: _release, ...card }) => ({
      ...card,
      o: card.o.map(({ vf: _notes, ...option }) => ({
        ...option,
        v: option.v?.map(({ t, $, c, m, l, d }) => ({ t, $, c, m, l, d })),
      })),
    }));

  test('after a link of the release before, unknown notes ask', () => {
    const mine = new Device(saved());
    const theirs = new Device(emptyStoredData());
    mine.edit((ideas) =>
      ideas.map((idea) => ({
        ...idea,
        variants: idea.variants.map((variant) =>
          variant.id === 'navy' ? { ...variant, appreciation: 9 } : variant,
        ),
      })),
    );
    const cards = asBefore(share(mine.data));
    mine.remember(cards.map(({ b: _named, ...card }) => card));
    theirs.receive(cards);
    const asked = mine.merge(theirs.send());
    assert.ok(asked.kind === 'conflict');
    assert.ok(
      asked.conflicts.some(({ path }) => path.includes('appreciation')),
    );
  });

  test('a link of the release before is known on both sides', () => {
    const { mine, theirs } = pair();
    const mug = IdeaSchema.parse({ id: 'mug', title: 'Mug' });
    mine.edit((ideas) => [...ideas, mug]);
    const cards = asBefore(share(mine.data, {}, { [CARD]: mine.versions }));
    mine.remember(cards.map(({ b: _named, ...card }) => card));
    theirs.receive(cards);
    mine.edit((ideas) => ideas.filter(({ id }) => id !== 'mug'));
    theirs.edit(change(BOOK, { likelihood: 7 }));
    const reply = mine.merge(theirs.send());
    assert.ok(reply.kind === 'merged');
    assert.equal(optionOf(reply.data, 'mug'), undefined);
    theirs.edit((ideas) => ideas.filter(({ id }) => id !== 'mug'));
    theirs.receive(cards);
    assert.equal(optionOf(theirs.data, 'mug'), undefined);
  });
});
