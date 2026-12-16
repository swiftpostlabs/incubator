import type { GiftData, ReceivedGift, ReceivedGiftDraft } from '../types.ts';
import { createId } from '../utils/gifts.ts';

const isSameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** Trims names and drops blanks and repeats. */
const cleanNames = (names: string[]): string[] =>
  names
    .map((name) => name.trim())
    .filter(
      (name, index, all) =>
        name !== '' &&
        all.findIndex((other) => isSameName(other, name)) === index,
    );

export const addMembers = (data: GiftData, names: string[]): GiftData => ({
  ...data,
  household: cleanNames([...data.household, ...names]),
});

/** Gifts they already received keep their name. */
export const removeMember = (data: GiftData, name: string): GiftData => ({
  ...data,
  household: data.household.filter((member) => member !== name),
});

/** The date decides the year; without one it is the year being shown. */
const getGiftYear = (date: string, fallback: number): number => {
  const year = Number(date.slice(0, 4));
  return Number.isInteger(year) && year > 0 ? year : fallback;
};

export const addReceived = (
  data: GiftData,
  draft: ReceivedGiftDraft,
  year: number,
): GiftData => ({
  ...data,
  received: [
    ...data.received,
    { ...draft, id: createId(), year: getGiftYear(draft.date, year) },
  ],
});

export const updateReceived = (
  data: GiftData,
  id: string,
  draft: ReceivedGiftDraft,
): GiftData => ({
  ...data,
  received: data.received.map((gift) =>
    gift.id === id ?
      { ...gift, ...draft, year: getGiftYear(draft.date, gift.year) }
    : gift,
  ),
});

export const removeReceived = (data: GiftData, id: string): GiftData => ({
  ...data,
  received: data.received.filter((gift) => gift.id !== id),
});

/** Newest first, undated last. No receivers means everyone. */
export const getReceived = (
  data: GiftData,
  year: number,
  receivers: string[] = [],
): ReceivedGift[] =>
  data.received
    .filter(
      (gift) =>
        gift.year === year &&
        (receivers.length === 0 ||
          gift.receivers.some((name) => receivers.includes(name))),
    )
    .sort((a, b) => b.date.localeCompare(a.date));

/** People already known, as suggestions: earlier givers and who we give to. */
export const getKnownGivers = (data: GiftData): string[] =>
  cleanNames([
    ...data.received.flatMap((gift) => gift.givers),
    ...data.recipients.flatMap((recipient) => recipient.members),
  ])
    .filter(
      (name) => !data.household.some((member) => isSameName(member, name)),
    )
    .sort((a, b) => a.localeCompare(b));
