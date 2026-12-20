import { categoryKeys } from '../constants.ts';
import type { CategoryKey } from '../constants.ts';
import type { GiftData, Idea } from '../types.ts';
import { getYearBudget } from '../utils/budget.ts';
import {
  getAssignees,
  getBoughtIdeas,
  isBought,
  sumCost,
} from '../utils/gifts.ts';
import { getBoughtShares } from './yearly.ts';

const getAllIdeas = (data: GiftData): Idea[] =>
  data.recipients.flatMap((recipient) => recipient.ideas);

const getAllBought = (data: GiftData): Idea[] =>
  data.recipients.flatMap(getBoughtIdeas);

const getPercent = (part: number, total: number): number =>
  total > 0 ? (part / total) * 100 : 0;

/** Per item, so two of the same gift count twice. */
const getAverageCost = (ideas: Idea[]): number => {
  const count = ideas.reduce((sum, idea) => sum + idea.qty, 0);
  return count > 0 ? sumCost(ideas) / count : 0;
};

/** The middle price per item, which one expensive gift does not move. */
const getMedianCost = (ideas: Idea[]): number => {
  const sorted = ideas
    .filter(({ qty }) => qty > 0)
    .sort((a, b) => a.price - b.price);
  const half = sorted.reduce((sum, { qty }) => sum + qty, 0) / 2;
  let count = 0;
  for (const [index, { price, qty }] of sorted.entries()) {
    count += qty;
    if (count > half) {
      return price;
    }
    if (count === half) {
      return (price + sorted[index + 1].price) / 2;
    }
  }
  return 0;
};

export const getKpis = (data: GiftData) => {
  const bought = getAllBought(data);
  const totalSpent = sumCost(bought);
  const giftCount = bought.reduce((sum, idea) => sum + idea.qty, 0);
  return {
    totalSpent,
    giftCount,
    averageCost: getAverageCost(bought),
    medianCost: getMedianCost(bought),
  };
};

export const getSpendByCategory = (data: GiftData) => {
  const ideas = getAllIdeas(data);
  return categoryKeys
    .map((category) => {
      const inCategory = ideas.filter((idea) => idea.category === category);
      return {
        category,
        ideaCount: inCategory.length,
        spend: sumCost(inCategory.filter(isBought)),
      };
    })
    .filter(({ ideaCount }) => ideaCount > 0)
    .sort((a, b) => b.spend - a.spend);
};

/** Each person's most frequent category, over every idea meant for them. */
export const getInterests = (data: GiftData) => {
  const byPerson = new Map<string, Map<CategoryKey, number>>();
  for (const recipient of data.recipients) {
    for (const idea of recipient.ideas) {
      for (const person of getAssignees(idea, recipient.members)) {
        const counts = byPerson.get(person) ?? new Map<CategoryKey, number>();
        counts.set(idea.category, (counts.get(idea.category) ?? 0) + 1);
        byPerson.set(person, counts);
      }
    }
  }
  return [...byPerson]
    .map(([person, counts]) => {
      const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
      const [category, count] = [...counts].sort((a, b) => b[1] - a[1])[0];
      return { person, category, count, percent: getPercent(count, total) };
    })
    .sort((a, b) => a.person.localeCompare(b.person));
};

/** Ratings needed before a category's own average outweighs the overall one. */
const RATING_SMOOTHING = 10;

export const getCategoryLove = (data: GiftData) => {
  const rated = getAllIdeas(data).filter((idea) => idea.appreciation > 0);
  const average = (ideas: Idea[]) =>
    ideas.length > 0 ?
      ideas.reduce((sum, idea) => sum + idea.appreciation, 0) / ideas.length
    : 0;
  const overall = average(rated);
  return categoryKeys
    .map((category) => {
      const ideas = rated.filter((idea) => idea.category === category);
      const weight = ideas.length / (ideas.length + RATING_SMOOTHING);
      return {
        category,
        count: ideas.length,
        score: weight * average(ideas) + (1 - weight) * overall,
      };
    })
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.score - a.score);
};

/** How often the predicted likelihood landed within 1 of the actual score. */
const getAccuracy = (rated: Idea[]) => {
  const differences = rated.map((idea) => idea.likelihood - idea.appreciation);
  const percentOf = (test: (difference: number) => boolean) =>
    getPercent(differences.filter(test).length, differences.length);
  return {
    total: rated.length,
    spotOn: percentOf((difference) => Math.abs(difference) <= 1),
    under: percentOf((difference) => difference < -1),
    over: percentOf((difference) => difference > 1),
  };
};

export const getIntuition = (data: GiftData) => {
  const rated = getAllIdeas(data).filter((idea) => idea.appreciation > 0);
  return {
    ...getAccuracy(rated),
    byCategory: categoryKeys
      .map((category) => ({
        category,
        ...getAccuracy(rated.filter((idea) => idea.category === category)),
      }))
      .filter(({ total }) => total > 0)
      .sort((a, b) => b.total - a.total),
  };
};

const RISKY_PRICE = 100;

export const getRiskPoints = (data: GiftData) =>
  getAllBought(data).map((idea) => ({
    id: idea.id,
    title: idea.title,
    price: idea.price,
    likelihood: idea.likelihood,
    isRisky: idea.likelihood < 5 && idea.price > RISKY_PRICE,
  }));

/** The five open cards furthest under their own limit. */
export const getTopSavings = (data: GiftData) =>
  data.recipients
    .filter(({ targetBudget, isArchived }) => targetBudget > 0 && !isArchived)
    .map((recipient) => ({
      id: recipient.id,
      name: recipient.name,
      year: recipient.year,
      saved: recipient.targetBudget - sumCost(getBoughtIdeas(recipient)),
    }))
    .filter(({ saved }) => saved > 0)
    .sort((a, b) => b.saved - a.saved)
    .slice(0, 5);

export interface BudgetYear {
  year: number;
  budget: number;
  spent: number;
}

export interface PersonBudgetRecord {
  /** The same people in every year, whatever the card was called. */
  key: string;
  /** The latest card's name. */
  name: string;
  years: BudgetYear[];
  overCount: number;
  underCount: number;
  /** Spent as a share of budget, averaged over the years: 100 is on budget. */
  averagePercent: number;
}

/**
 * How each card's people keep to their budget, year after year. A card counts
 * once it is done or its year is over, so an unfinished one does not look
 * like a saving. A group card is its own record: its budget is the group's.
 * Most often over first.
 */
export const getBudgetRecords = (
  data: GiftData,
  currentYear: number,
): PersonBudgetRecord[] => {
  const records = new Map<string, PersonBudgetRecord>();
  const cards = data.recipients
    .filter(
      ({ targetBudget, isArchived, year }) =>
        targetBudget > 0 && (isArchived || year < currentYear),
    )
    .sort((a, b) => a.year - b.year);
  for (const card of cards) {
    const key = JSON.stringify(
      card.members.map((name) => name.trim().toLowerCase()).sort(),
    );
    const record = records.get(key) ?? {
      key,
      name: card.name,
      years: [],
      overCount: 0,
      underCount: 0,
      averagePercent: 0,
    };
    const spent = sumCost(getBoughtIdeas(card));
    record.name = card.name;
    record.years.push({ year: card.year, budget: card.targetBudget, spent });
    record.overCount += spent > card.targetBudget ? 1 : 0;
    record.underCount += spent < card.targetBudget ? 1 : 0;
    records.set(key, record);
  }
  return [...records.values()]
    .map((record) => ({
      ...record,
      averagePercent:
        record.years.reduce(
          (sum, { budget, spent }) => sum + getPercent(spent, budget),
          0,
        ) / record.years.length,
    }))
    .sort(
      (a, b) =>
        b.overCount - a.overCount ||
        b.averagePercent - a.averagePercent ||
        a.name.localeCompare(b.name),
    );
};

/** Ideas they would have loved, rejected only for their price. */
export const getMissedGifts = (data: GiftData) =>
  data.recipients
    .flatMap((recipient) =>
      recipient.ideas
        .filter(
          (idea) =>
            idea.rejectionReason === 'expensive' && idea.appreciation >= 8,
        )
        .map((idea) => ({
          id: idea.id,
          title: idea.title,
          price: idea.price,
          score: idea.appreciation,
          name: recipient.name,
          year: recipient.year,
        })),
    )
    .sort((a, b) => b.score - a.score);

/** Oldest year first, for charts. */
export const getYearTrends = (data: GiftData, years: number[]) =>
  [...years]
    .sort((a, b) => a - b)
    .map((year) => {
      const bought = data.recipients
        .filter((recipient) => recipient.year === year)
        .flatMap(getBoughtIdeas);
      return {
        year,
        limit: getYearBudget(data, year).limit,
        spent: sumCost(bought),
        averagePrice: getAverageCost(bought),
      };
    });

export const priceBands = ['under25', 'to50', 'to100', 'over100'] as const;

export const getPriceDistribution = (data: GiftData) => {
  const counts = { under25: 0, to50: 0, to100: 0, over100: 0 };
  for (const { price } of getAllBought(data)) {
    const band =
      price < 25 ? 'under25'
      : price < 50 ? 'to50'
      : price < 100 ? 'to100'
      : 'over100';
    counts[band] += 1;
  }
  return priceBands.map((band) => ({ band, count: counts[band] }));
};

export const planningBands = [
  'lastMinute',
  'weekBefore',
  'organized',
  'superPlanner',
] as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Days between buying and the event; ideas bought after it are skipped. */
export const getPlanningHabits = (data: GiftData) => {
  const counts = {
    lastMinute: 0,
    weekBefore: 0,
    organized: 0,
    superPlanner: 0,
  };
  for (const { boughtDate, deliveryDate } of getAllIdeas(data)) {
    const days = Math.ceil(
      (Date.parse(deliveryDate) - Date.parse(boughtDate)) / MS_PER_DAY,
    );
    if (Number.isNaN(days) || days < 0) {
      continue;
    }
    const band =
      days < 3 ? 'lastMinute'
      : days <= 7 ? 'weekBefore'
      : days <= 30 ? 'organized'
      : 'superPlanner';
    counts[band] += 1;
  }
  return planningBands.map((band) => ({ band, count: counts[band] }));
};

export const getProfiles = (data: GiftData) => {
  const shares = data.recipients.flatMap(getBoughtShares);
  const people = new Set(data.recipients.flatMap((r) => r.members));
  return [...people]
    .map((person) => {
      const own = shares.filter((share) => share.person === person);
      const totalSpent = own.reduce((sum, share) => sum + share.price, 0);
      const ideaCount = data.recipients.flatMap(({ ideas, members }) =>
        ideas.filter((idea) => getAssignees(idea, members).includes(person)),
      ).length;
      return {
        person,
        totalSpent,
        averageSpent: own.length > 0 ? totalSpent / own.length : 0,
        /** Ideas considered per gift bought; null before the first gift. */
        indecision: own.length > 0 ? ideaCount / own.length : null,
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);
};
