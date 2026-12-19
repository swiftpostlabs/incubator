import type { GiftData, Recipient } from '../types.ts';
import { getYearBudget } from '../utils/budget.ts';
import {
  getAssignees,
  getBoughtIdeas,
  getCost,
  sumCost,
} from '../utils/gifts.ts';

/** One gift as received by one person, at their share of its cost. */
export interface GiftShare {
  key: string;
  year: number;
  person: string;
  /** null when nothing has been selected for this person yet. */
  title: string | null;
  qty: number;
  price: number;
  score: number;
  isShared: boolean;
  cardName: string;
}

export const getBoughtShares = (recipient: Recipient): GiftShare[] =>
  getBoughtIdeas(recipient).flatMap((idea) => {
    const assignees = getAssignees(idea, recipient.members);
    return assignees.map((person) => ({
      key: `${recipient.id}-${idea.id}-${person}`,
      year: recipient.year,
      person,
      title: idea.title,
      qty: idea.qty,
      price: getCost(idea) / assignees.length,
      score: idea.appreciation,
      isShared: assignees.length > 1,
      cardName: recipient.name,
    }));
  });

const getEmptyShares = (recipient: Recipient): GiftShare[] =>
  recipient.members.map((person) => ({
    key: `${recipient.id}-${person}-empty`,
    year: recipient.year,
    person,
    title: null,
    qty: 1,
    price: 0,
    score: 0,
    isShared: false,
    cardName: recipient.name,
  }));

export const getYearlyStats = (data: GiftData, year: number) => {
  const recipients = data.recipients.filter((r) => r.year === year);
  const { estimate, offset, limit: budget } = getYearBudget(data, year);
  const spent = sumCost(recipients.flatMap(getBoughtIdeas));
  const ranking = recipients
    .flatMap((recipient) => {
      const shares = getBoughtShares(recipient);
      return shares.length > 0 ? shares : getEmptyShares(recipient);
    })
    .sort((a, b) => b.score - a.score);

  return {
    budget,
    estimate,
    offset,
    spent,
    remaining: budget - spent,
    percent: budget > 0 ? (spent / budget) * 100 : 0,
    isOver: spent > budget,
    ranking,
  };
};

/** Each person's best-rated gifts of all time, ties included. */
export const getHallOfFame = (data: GiftData): GiftShare[] => {
  const shares = data.recipients.flatMap(getBoughtShares);
  const best = new Map<string, number>();
  for (const { person, score } of shares) {
    best.set(person, Math.max(best.get(person) ?? 0, score));
  }
  return shares
    .filter(({ person, score }) => score === best.get(person))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.person.localeCompare(b.person) ||
        b.year - a.year,
    );
};
