/**
 * Meeting planning: place declared meetings, each with its own attendees.
 *
 * This generalises `meeting-scheduling.ts`, which assigns one slot per *person*
 * and so cannot express a meeting with two attendees, a choice between
 * alternative meetings, or a rule relating two people. Here the unit is a
 * declared meeting, and the search decides both when it happens and — through
 * the `unscheduled` option every meeting carries — whether it happens at all.
 *
 * That last part is what lets alternatives compete: declare "Z alone" and
 * "Y and Z together", require Z to end up with one meeting, and discourage the
 * joint one. The search then prefers the solo meeting and falls back to the
 * joint meeting only when the solo one cannot be placed.
 *
 * The cost of this generality is exactness. One person per meeting *is*
 * bipartite matching, which is why `meeting-scheduling.ts` can prove a request
 * impossible. Attendee sets and cross-person rules leave that class — a
 * same-day ban between people is graph colouring — so the general case is
 * searched, not solved. `planIsExactlySolvable` detects the cases that stayed
 * inside matching, and callers should route through it rather than giving up
 * the proof by default.
 */

import { hardConstraint, softConstraint } from '../constraints.ts';
import { createAssignmentEncoding } from '../encodings.ts';
import { maximumBipartiteMatching } from '../exact/bipartite-matching.ts';
import { solve } from '../solver.ts';
import type { Assignment } from '../encodings.ts';
import type { Constraint, Problem } from '../types.ts';
import type { Slot } from './meeting-scheduling.ts';

/** A meeting someone wants to happen, with the people who would attend it. */
export interface PlannedMeeting {
  readonly id: string;
  /** Everyone required at this meeting. At least one. */
  readonly attendees: readonly string[];
  /**
   * Slot ids it may occupy. Defaults to every slot.
   *
   * *Occupy*, not *start in*: a meeting lasting several slots needs every slot
   * of its block to be in this set. That is what makes availability mean
   * anything for a long meeting — a five-slot block whose start is free but
   * whose middle is not would otherwise be placed happily.
   */
  readonly allowedSlotIds?: readonly string[];
  /**
   * Contiguous slots it occupies, starting at the one it is given. Integer >= 1,
   * default 1.
   *
   * Duration lives in the *encoding*, not in the rules: the number the search
   * assigns to a meeting is the slot it starts in, and the length is data
   * hanging off it. Said as constraints instead — ten declared meetings chained
   * by nine `consecutive` rules — a block has no single move that shifts it, and
   * the search stops finding feasible plans at all rather than merely finding
   * them slowly.
   *
   * A block never crosses a day boundary. Days are the unit every other rule
   * reasons about, so a block that straddled two would make `spacing`,
   * `not-same-day` and `compact-days` ambiguous for no gain; where a real day
   * runs past midnight, that belongs in how the grid is cut, not here.
   */
  readonly durationSlots?: number;
  /**
   * Whether attending this satisfies part of what its attendees need. Default
   * true.
   *
   * False makes it occupancy rather than a meeting: it still fills a slot and
   * still keeps its attendees from being in two places at once, but it does not
   * count towards `needs`. Cooking the dinner is the case — it takes John's
   * time and is not one of the meetings John owes anyone.
   */
  readonly countsTowardNeeds?: boolean;
}

/**
 * Rules that relate meetings to each other, which is exactly what a per-meeting
 * slot list cannot express.
 */
export type MeetingRule =
  /** Keep one person's meetings at least `minDays` apart. */
  | {
      readonly kind: 'spacing';
      readonly person: string;
      readonly minDays: number;
    }
  /** Never put these two people on the same day. */
  | { readonly kind: 'not-same-day'; readonly people: readonly string[] }
  /**
   * These meetings all happen, or none of them does.
   *
   * The only way to say that one meeting exists *because* another was chosen.
   * Without it, `needs` forces a meeting always or never: it is exact equality,
   * so a preparation slot either becomes compulsory or gets dropped, and neither
   * is what "only if we eat at home" means.
   */
  | { readonly kind: 'together'; readonly meetings: readonly string[] }
  /**
   * Put `second` exactly `gap` slots after `first` ends, on the same day.
   *
   * The only rule that relates two meetings' *slots*. `spacing` is a minimum in
   * days with no maximum and no ordering, so it cannot say "the prep is the slot
   * before dinner"; nothing else comes close.
   *
   * Says nothing about whether either meeting happens — when one is unscheduled
   * this is satisfied, and `together` is what couples their existence. Each rule
   * does one thing, and the pair composes into "both, adjacent, in this order".
   */
  | {
      readonly kind: 'consecutive';
      readonly first: string;
      readonly second: string;
      /**
       * Slots from the end of `first` to the start of `second`, counted by
       * `Slot.index`. Integer >= 1. Default 1, which is back to back.
       */
      readonly gap?: number;
    }
  /** Schedule this meeting only if the alternatives do not work out. */
  | {
      readonly kind: 'avoid';
      readonly meeting: string;
      readonly weight?: number;
    }
  /**
   * Keep one person's meetings in these slots when the plan can afford it.
   *
   * The soft counterpart to availability. "Weekends are probably better" is not
   * a fact about when someone can meet, and saying it with availability makes it
   * one — the plan then fails rather than costing more. Each of that person's
   * meetings placed outside the set costs `weight`, so the price of ignoring the
   * preference is stated rather than implied.
   */
  | {
      readonly kind: 'prefer';
      readonly person: string;
      readonly slotIds: readonly string[];
      readonly weight?: number;
    }
  /** Pull the plan onto as few distinct days as possible. */
  | { readonly kind: 'compact-days'; readonly weight?: number }
  /** Prefer earlier slots. */
  | { readonly kind: 'earliness'; readonly weight?: number };

/** Rules that express a preference rather than a requirement. */
export type SoftMeetingRule = Extract<MeetingRule, { weight?: number }>;

/**
 * A type guard rather than a set lookup, so narrowing survives: only these
 * rules carry a `weight`, and only these leave feasibility untouched — which is
 * what lets a plan carrying them still take the exact route.
 */
const isSoftRule = (rule: MeetingRule): rule is SoftMeetingRule =>
  rule.kind === 'avoid' ||
  rule.kind === 'prefer' ||
  rule.kind === 'compact-days' ||
  rule.kind === 'earliness';

export interface MeetingPlanSpec {
  readonly slots: readonly Slot[];
  readonly meetings: readonly PlannedMeeting[];
  /** How many meetings each person must end up with. */
  readonly needs: Readonly<Record<string, number>>;
  readonly rules?: readonly MeetingRule[];
  /** Meetings one slot can hold at once. Integer >= 1. Default 1. */
  readonly slotCapacity?: number;
}

/** A meeting that made it into the plan, with the block of slots it got. */
export interface PlannedResult {
  readonly meeting: PlannedMeeting;
  /** The slot it starts in. */
  readonly slot: Slot;
  /**
   * The last slot it occupies, inclusive — equal to `slot` for a meeting of one.
   *
   * Inclusive rather than one-past-the-end because a grid need not have a slot
   * one past the end: the final block of a day ends at a slot that exists, and
   * an exclusive end would have to name one that does not.
   */
  readonly end: Slot;
}

export interface PlanDescription {
  readonly scheduled: readonly PlannedResult[];
  /** Declared meetings the plan left out. Empty when every one was placed. */
  readonly dropped: readonly PlannedMeeting[];
  /** Distinct days the plan touches, in slot order. */
  readonly days: readonly string[];
}

const defaultAvoidWeight = 1;

/** Meetings count towards `needs` unless they say otherwise. */
const countsTowardNeeds = (meeting: PlannedMeeting): boolean =>
  meeting.countsTowardNeeds ?? true;

/** Meetings take one slot unless they say otherwise. */
const durationOf = (meeting: PlannedMeeting): number =>
  meeting.durationSlots ?? 1;

/**
 * The slots of each day, in time order, and where each slot sits within its own.
 *
 * Blocks are contiguous *in time*, which is `Slot.index` order within a day —
 * not position in `spec.slots`, which callers may hand over in any order, and
 * not raw `Slot.index` arithmetic, which assumes a grid with no gaps. Resolving
 * it once here is what lets everything downstream treat a block as a plain list
 * of slot positions.
 */
interface DayLayout {
  /** Day ordinal of each slot, by position in `spec.slots`. */
  readonly dayOrdinalOf: readonly number[];
  /** Slot positions of each day, ordered by `Slot.index`. */
  readonly slotsOfDay: readonly (readonly number[])[];
  /** Where each slot sits within its own day's ordering. */
  readonly positionInDay: readonly number[];
}

const buildDayLayout = (slots: readonly Slot[]): DayLayout => {
  const dayOrdinals = new Map<string, number>();
  for (const slot of slots) {
    if (!dayOrdinals.has(slot.day)) {
      dayOrdinals.set(slot.day, dayOrdinals.size);
    }
  }

  const dayOrdinalOf = slots.map((slot) => dayOrdinals.get(slot.day) ?? 0);

  const slotsOfDay: number[][] = Array.from(
    { length: dayOrdinals.size },
    () => [],
  );
  slots.forEach((_slot, position) => {
    slotsOfDay[dayOrdinalOf[position]].push(position);
  });
  for (const day of slotsOfDay) {
    day.sort((left, right) => slots[left].index - slots[right].index);
  }

  const positionInDay = slots.map(() => 0);
  for (const day of slotsOfDay) {
    day.forEach((slot, position) => {
      positionInDay[slot] = position;
    });
  }

  return { dayOrdinalOf, slotsOfDay, positionInDay };
};

/**
 * The slots a meeting of `length` occupies starting at `start`, or `undefined`
 * when it does not fit inside that day.
 */
const spanAt = (
  layout: DayLayout,
  start: number,
  length: number,
): readonly number[] | undefined => {
  const day = layout.slotsOfDay[layout.dayOrdinalOf[start]];
  const from = layout.positionInDay[start];

  return from + length <= day.length ?
      day.slice(from, from + length)
    : undefined;
};

/**
 * Starts a meeting could legally take: the block fits in the day, and every
 * slot it covers is one the meeting is allowed.
 *
 * Pruning here rather than penalising later is the cheap half of duration
 * support. An illegal start never enters the search's domain, so no constraint
 * has to score it and no candidate has to be repaired.
 */
const legalStarts = (
  meeting: PlannedMeeting,
  slots: readonly Slot[],
  layout: DayLayout,
  slotPositionById: ReadonlyMap<string, number>,
): readonly number[] => {
  const length = durationOf(meeting);
  const candidates =
    meeting.allowedSlotIds === undefined ?
      slots.map((_slot, position) => position)
    : meeting.allowedSlotIds.map((slotId) => slotPositionById.get(slotId) ?? 0);

  if (length === 1) {
    return candidates;
  }

  const allowed = new Set(candidates);

  return candidates.filter((start) =>
    spanAt(layout, start, length)?.every((slot) => allowed.has(slot)),
  );
};

export const validatePlanSpec = (spec: MeetingPlanSpec): void => {
  if (spec.slots.length === 0) {
    throw new RangeError('A meeting plan needs at least one slot');
  }

  if (spec.meetings.length === 0) {
    throw new RangeError('A meeting plan needs at least one meeting');
  }

  const slotIds = new Set(spec.slots.map((slot) => slot.id));

  if (slotIds.size !== spec.slots.length) {
    throw new RangeError('Slot ids must be unique');
  }

  const meetingIds = new Set(spec.meetings.map((meeting) => meeting.id));

  if (meetingIds.size !== spec.meetings.length) {
    throw new RangeError('Meeting ids must be unique');
  }

  const layout = buildDayLayout(spec.slots);
  const slotPositionById = new Map(
    spec.slots.map((slot, position) => [slot.id, position]),
  );

  const capacity = spec.slotCapacity ?? 1;

  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new RangeError(
      `slotCapacity must be an integer >= 1, received ${String(capacity)}`,
    );
  }

  for (const meeting of spec.meetings) {
    if (meeting.attendees.length === 0) {
      throw new RangeError(`Meeting '${meeting.id}' has no attendees`);
    }

    if (new Set(meeting.attendees).size !== meeting.attendees.length) {
      throw new RangeError(`Meeting '${meeting.id}' lists an attendee twice`);
    }

    for (const attendee of meeting.attendees) {
      if (!(attendee in spec.needs)) {
        throw new RangeError(
          `Meeting '${meeting.id}' includes '${attendee}', who has no entry in "needs"`,
        );
      }
    }

    for (const slotId of meeting.allowedSlotIds ?? []) {
      if (!slotIds.has(slotId)) {
        throw new RangeError(
          `Meeting '${meeting.id}' references unknown slot '${slotId}'`,
        );
      }
    }

    if (meeting.allowedSlotIds?.length === 0) {
      throw new RangeError(
        `Meeting '${meeting.id}' allows no slots, so it can never be scheduled`,
      );
    }

    const length = durationOf(meeting);

    if (!Number.isInteger(length) || length < 1) {
      throw new RangeError(
        `Meeting '${meeting.id}' needs an integer durationSlots >= 1, received ${String(meeting.durationSlots)}`,
      );
    }

    if (
      legalStarts(meeting, spec.slots, layout, slotPositionById).length === 0
    ) {
      throw new RangeError(
        `Meeting '${meeting.id}' lasts ${String(length)} slots but no allowed start has that many in a row on one day`,
      );
    }
  }

  for (const [person, count] of Object.entries(spec.needs)) {
    if (!Number.isInteger(count) || count < 0) {
      throw new RangeError(
        `needs['${person}'] must be an integer >= 0, received ${String(count)}`,
      );
    }

    const available = spec.meetings.filter(
      (meeting) =>
        countsTowardNeeds(meeting) && meeting.attendees.includes(person),
    ).length;

    if (available < count) {
      throw new RangeError(
        `'${person}' needs ${String(count)} meeting(s) but only ${String(available)} were declared`,
      );
    }
  }

  for (const rule of spec.rules ?? []) {
    if (rule.kind === 'spacing') {
      if (!(rule.person in spec.needs)) {
        throw new RangeError(
          `Spacing rule names '${rule.person}', who has no entry in "needs"`,
        );
      }

      if (!Number.isInteger(rule.minDays) || rule.minDays < 0) {
        throw new RangeError(
          `Spacing rule for '${rule.person}' needs an integer minDays >= 0`,
        );
      }
    }

    if (rule.kind === 'not-same-day') {
      if (rule.people.length < 2) {
        throw new RangeError('A not-same-day rule needs at least two people');
      }

      for (const person of rule.people) {
        if (!(person in spec.needs)) {
          throw new RangeError(
            `not-same-day rule names '${person}', who has no entry in "needs"`,
          );
        }
      }
    }

    if (rule.kind === 'avoid' && !meetingIds.has(rule.meeting)) {
      throw new RangeError(
        `Avoid rule references unknown meeting '${rule.meeting}'`,
      );
    }

    if (rule.kind === 'together') {
      if (rule.meetings.length < 2) {
        throw new RangeError('A together rule needs at least two meetings');
      }

      for (const meeting of rule.meetings) {
        if (!meetingIds.has(meeting)) {
          throw new RangeError(
            `Together rule references unknown meeting '${meeting}'`,
          );
        }
      }
    }

    if (rule.kind === 'consecutive') {
      for (const meeting of [rule.first, rule.second]) {
        if (!meetingIds.has(meeting)) {
          throw new RangeError(
            `Consecutive rule references unknown meeting '${meeting}'`,
          );
        }
      }

      if (rule.first === rule.second) {
        throw new RangeError(
          `Consecutive rule puts '${rule.first}' after itself`,
        );
      }

      const { gap = 1 } = rule;

      if (!Number.isInteger(gap) || gap < 1) {
        throw new RangeError(
          `Consecutive rule for '${rule.first}' needs an integer gap >= 1, received ${String(gap)}`,
        );
      }
    }

    if (rule.kind === 'prefer') {
      if (!(rule.person in spec.needs)) {
        throw new RangeError(
          `Prefer rule names '${rule.person}', who has no entry in "needs"`,
        );
      }

      if (rule.slotIds.length === 0) {
        throw new RangeError(
          `Prefer rule for '${rule.person}' names no slot, so it prefers nothing`,
        );
      }

      for (const slotId of rule.slotIds) {
        if (!slotIds.has(slotId)) {
          throw new RangeError(
            `Prefer rule for '${rule.person}' references unknown slot '${slotId}'`,
          );
        }
      }
    }

    if (isSoftRule(rule)) {
      const { weight = defaultAvoidWeight } = rule;

      if (!Number.isFinite(weight) || weight < 0) {
        throw new RangeError(
          `A '${rule.kind}' rule needs a finite weight >= 0, received ${String(weight)}`,
        );
      }
    }
  }
};

/**
 * Index helpers shared by the encoding and every constraint.
 *
 * `unscheduled` is one past the last slot, so a meeting's domain is its allowed
 * slots plus that sentinel. Making "does not happen" an ordinary value keeps the
 * whole thing inside the existing integer-assignment encoding.
 */
interface PlanIndex {
  readonly unscheduled: number;
  readonly dayOrdinalOf: readonly number[];
  readonly allowedFor: readonly (readonly number[])[];
  /**
   * Slots each meeting occupies per start, as `spanFor[meeting][start]`.
   *
   * Precomputed because occupancy is read by two hard constraints on every
   * candidate the search touches, and the answer depends only on the grid.
   * Entries are shared between meetings of equal length, so this costs one list
   * per distinct duration rather than one per meeting.
   */
  readonly spanFor: readonly (readonly (readonly number[] | undefined)[])[];
  /**
   * People as small integers, and the lookups the hot constraints need in that
   * form.
   *
   * The structural constraints ask the same questions on every candidate — who
   * is in this meeting, which meetings is this person in, does this one count —
   * and answering them with strings means hashing a name several times per
   * placement. Interning once at build time turns each of those into an array
   * index. Measured at 32% of a solve before, in `no-double-booking` alone.
   */
  readonly attendeeCount: number;
  /** Attendee ids of each meeting. */
  readonly attendeesOf: readonly Int32Array[];
  /** Meetings each attendee belongs to. */
  readonly meetingsOf: readonly Int32Array[];
  /** 1 when a meeting counts towards `needs`, 0 when it is mere occupancy. */
  readonly countsToward: Uint8Array;
  /** Attendee ids named in `needs`, and how many meetings each one is owed. */
  readonly neededBy: Int32Array;
  readonly neededCount: Int32Array;
  /** Attendee id of a name, for rules that still arrive naming people. */
  readonly idOfAttendee: ReadonlyMap<string, number>;
  readonly dayCount: number;
  /** `Slot.index` by slot position, so rules never dereference a `Slot`. */
  readonly slotIndexOf: Int32Array;
}

const buildIndex = (spec: MeetingPlanSpec): PlanIndex => {
  const slotPositionById = new Map(
    spec.slots.map((slot, position) => [slot.id, position]),
  );

  const layout = buildDayLayout(spec.slots);

  const spansByLength = new Map<
    number,
    readonly (readonly number[] | undefined)[]
  >();
  for (const meeting of spec.meetings) {
    const length = durationOf(meeting);

    if (!spansByLength.has(length)) {
      spansByLength.set(
        length,
        spec.slots.map((_slot, start) => spanAt(layout, start, length)),
      );
    }
  }

  // `needs` first, so a person named there but in no meeting still gets an id
  // and still has their shortfall counted.
  const attendeeIds = new Map<string, number>();
  const idOf = (person: string): number => {
    const existing = attendeeIds.get(person);

    if (existing !== undefined) {
      return existing;
    }

    const assigned = attendeeIds.size;
    attendeeIds.set(person, assigned);

    return assigned;
  };

  for (const person of Object.keys(spec.needs)) {
    idOf(person);
  }

  const attendeesOf = spec.meetings.map(
    (meeting) => new Int32Array(meeting.attendees.map(idOf)),
  );

  const gathered: number[][] = Array.from(
    { length: attendeeIds.size },
    () => [],
  );
  attendeesOf.forEach((attendees, meeting) => {
    for (const attendee of attendees) {
      gathered[attendee].push(meeting);
    }
  });

  const needed = Object.entries(spec.needs);

  return {
    unscheduled: spec.slots.length,
    dayOrdinalOf: layout.dayOrdinalOf,
    allowedFor: spec.meetings.map((meeting) =>
      legalStarts(meeting, spec.slots, layout, slotPositionById),
    ),
    spanFor: spec.meetings.map(
      (meeting) => spansByLength.get(durationOf(meeting)) ?? [],
    ),
    attendeeCount: attendeeIds.size,
    attendeesOf,
    meetingsOf: gathered.map((meetings) => new Int32Array(meetings)),
    countsToward: new Uint8Array(
      spec.meetings.map((meeting) => (countsTowardNeeds(meeting) ? 1 : 0)),
    ),
    neededBy: new Int32Array(needed.map(([person]) => idOf(person))),
    neededCount: new Int32Array(needed.map(([, count]) => count)),
    idOfAttendee: attendeeIds,
    dayCount: layout.slotsOfDay.length,
    slotIndexOf: new Int32Array(spec.slots.map((slot) => slot.index)),
  };
};

/**
 * Counters the hot constraints reuse instead of building a `Map` per candidate.
 *
 * A stamp beside each counter says which pass last wrote it, so a pass costs
 * only what it touches and never has to clear the array — the alternative,
 * zeroing a slot-sized buffer per constraint per candidate, is the cost this
 * exists to avoid.
 *
 * These buffers are shared and mutable, which is safe because constraints run
 * one at a time on one candidate: `evaluateCandidate` calls them in sequence
 * and nothing here is re-entrant or async. A caller who evaluates two
 * candidates *concurrently* against the same problem would corrupt them, which
 * is not something the solver does or the API offers.
 */
interface PlanScratch {
  readonly slotCount: Int32Array;
  readonly slotStamp: Int32Array;
  readonly attendeeCount: Int32Array;
  readonly attendeeStamp: Int32Array;
  readonly claimStamp: Int32Array;
  readonly claimOwner: Int32Array;
  /**
   * Two day-sized mark arrays, because `not-same-day` needs a person's day set
   * and another person's deduplication live at the same time.
   */
  readonly dayStamp: Int32Array;
  readonly dayMark: Int32Array;
  /** One person's days, gathered before sorting. Never longer than the plan. */
  readonly dayList: Int32Array;
  stamp: number;
}

const createScratch = (
  index: PlanIndex,
  slots: number,
  meetings: number,
): PlanScratch => ({
  slotCount: new Int32Array(slots),
  slotStamp: new Int32Array(slots),
  attendeeCount: new Int32Array(index.attendeeCount),
  attendeeStamp: new Int32Array(index.attendeeCount),
  claimStamp: new Int32Array(slots),
  claimOwner: new Int32Array(slots),
  dayStamp: new Int32Array(index.dayCount),
  dayMark: new Int32Array(index.dayCount),
  dayList: new Int32Array(meetings),
  stamp: 0,
});

/**
 * The next pass's stamp, wrapping safely.
 *
 * Stamps only ever have to differ from the previous pass's, so the counter can
 * restart — but every buffer has to be cleared first, or a stale entry from
 * two billion passes ago would read as current.
 */
const nextStamp = (scratch: PlanScratch): number => {
  scratch.stamp += 1;

  if (scratch.stamp >= 0x7fffffff) {
    scratch.slotStamp.fill(0);
    scratch.attendeeStamp.fill(0);
    scratch.claimStamp.fill(0);
    scratch.dayStamp.fill(0);
    scratch.dayMark.fill(0);
    scratch.stamp = 1;
  }

  return scratch.stamp;
};

/**
 * The days one person's scheduled meetings fall on, gathered into the shared
 * buffer and sorted, with the count returned.
 *
 * Repeats are kept, and that is load-bearing: `spacing` reads consecutive
 * entries as a gap, so two meetings on one day have to appear as a gap of zero
 * and be charged. Deduplicating here would silently make same-day pairs free.
 * `not-same-day` wants the opposite and does its own deduplication.
 */
const gatherDays = (
  attendee: number,
  candidate: Assignment,
  index: PlanIndex,
  scratch: PlanScratch,
): number => {
  const { dayList } = scratch;
  let found = 0;

  for (const meeting of index.meetingsOf[attendee]) {
    const start = candidate[meeting];

    if (start === index.unscheduled) {
      continue;
    }

    dayList[found] = index.dayOrdinalOf[start];
    found += 1;
  }

  // Insertion sort: a person's meeting count is small, and this avoids the
  // closure and the boxing that sorting with a comparator would cost.
  for (let position = 1; position < found; position += 1) {
    const value = dayList[position];
    let hole = position - 1;

    while (hole >= 0 && dayList[hole] > value) {
      dayList[hole + 1] = dayList[hole];
      hole -= 1;
    }

    dayList[hole + 1] = value;
  }

  return found;
};

/**
 * Meeting indices a candidate actually scheduled, paired with their slots.
 *
 * Convenient and **not for constraints**. It allocates an object per scheduled
 * meeting, so a constraint calling it pays that on every candidate the search
 * touches — measured at 15% of a solve when the structural constraints still
 * used it. Constraints walk `candidate` directly and skip `index.unscheduled`;
 * this is for describing a finished plan, where it runs once.
 */
const placements = (
  candidate: Assignment,
  index: PlanIndex,
): readonly { meeting: number; slot: number }[] =>
  candidate.flatMap((slot, meeting) =>
    slot === index.unscheduled ? [] : [{ meeting, slot }],
  );

/**
 * Every slot a placement covers.
 *
 * Falls back to the start alone if the span is missing, which validation and
 * domain pruning together rule out — a placement the search can reach always
 * fits its day.
 */
const occupied = (
  placement: { readonly meeting: number; readonly slot: number },
  index: PlanIndex,
): readonly number[] =>
  index.spanFor[placement.meeting][placement.slot] ?? [placement.slot];

const buildRuleConstraints = (
  spec: MeetingPlanSpec,
  index: PlanIndex,
  scratch: PlanScratch,
): readonly Constraint<Assignment>[] =>
  (spec.rules ?? []).map((rule, ruleIndex) => {
    if (rule.kind === 'spacing') {
      const person = index.idOfAttendee.get(rule.person) ?? 0;

      return hardConstraint<Assignment>(
        `spacing:${rule.person}`,
        (candidate) => {
          const found = gatherDays(person, candidate, index, scratch);
          const { dayList } = scratch;

          let violation = 0;
          for (let position = 1; position < found; position += 1) {
            violation += Math.max(
              0,
              rule.minDays - (dayList[position] - dayList[position - 1]),
            );
          }

          return violation;
        },
      );
    }

    if (rule.kind === 'not-same-day') {
      const group = new Int32Array(
        rule.people.map((person) => index.idOfAttendee.get(person) ?? 0),
      );

      return hardConstraint<Assignment>(
        `not-same-day:${rule.people.join('+')}`,
        (candidate) => {
          const { dayStamp, dayMark } = scratch;
          let violation = 0;

          for (let left = 0; left < group.length; left += 1) {
            for (let right = left + 1; right < group.length; right += 1) {
              // The right person's days become a membership test, the left
              // person's are walked once each. Two mark arrays because both
              // have to be live at the same time.
              const rightStamp = nextStamp(scratch);

              for (const meeting of index.meetingsOf[group[right]]) {
                const start = candidate[meeting];

                if (start !== index.unscheduled) {
                  dayStamp[index.dayOrdinalOf[start]] = rightStamp;
                }
              }

              const leftStamp = nextStamp(scratch);

              for (const meeting of index.meetingsOf[group[left]]) {
                const start = candidate[meeting];

                if (start === index.unscheduled) {
                  continue;
                }

                const day = index.dayOrdinalOf[start];

                if (dayMark[day] === leftStamp) {
                  continue;
                }

                dayMark[day] = leftStamp;

                if (dayStamp[day] === rightStamp) {
                  violation += 1;
                }
              }
            }
          }

          return violation;
        },
      );
    }

    if (rule.kind === 'together') {
      const targets = rule.meetings.map((id) =>
        spec.meetings.findIndex((meeting) => meeting.id === id),
      );

      return hardConstraint<Assignment>(
        `together:${rule.meetings.join('+')}`,
        (candidate) => {
          const scheduled = targets.filter(
            (target) => candidate[target] !== index.unscheduled,
          ).length;

          // Zero only at all or nothing, and it shrinks as the group agrees,
          // so the search has a direction to move in rather than a cliff.
          return Math.min(scheduled, targets.length - scheduled);
        },
      );
    }

    if (rule.kind === 'consecutive') {
      const first = spec.meetings.findIndex(
        (meeting) => meeting.id === rule.first,
      );
      const second = spec.meetings.findIndex(
        (meeting) => meeting.id === rule.second,
      );
      const gap = rule.gap ?? 1;

      return hardConstraint<Assignment>(
        `consecutive:${rule.first}->${rule.second}`,
        (candidate) => {
          const firstSlot = candidate[first];
          const secondSlot = candidate[second];

          if (
            firstSlot === index.unscheduled ||
            secondSlot === index.unscheduled
          ) {
            return 0;
          }

          // Measured from where `first` *ends*, so a long meeting pushes its
          // successor along instead of overlapping it. Identical to the start
          // for a meeting of one slot, which is why nothing shorter changed.
          const firstBlock = occupied(
            { meeting: first, slot: firstSlot },
            index,
          );
          const distance =
            spec.slots[secondSlot].index -
            spec.slots[firstBlock[firstBlock.length - 1]].index;

          // The same-day term is not redundant: on an irregular grid the last
          // slot of one day and the first of the next can be one index apart.
          return (
            Math.abs(distance - gap) +
            (index.dayOrdinalOf[firstSlot] === index.dayOrdinalOf[secondSlot] ?
              0
            : 1)
          );
        },
      );
    }

    if (rule.kind === 'prefer') {
      // The slot set becomes a bitmask over slot positions once, so the test
      // per placement is an array read rather than hashing a slot id.
      const named = new Set(rule.slotIds);
      const preferred = new Uint8Array(
        spec.slots.map((slot) => (named.has(slot.id) ? 1 : 0)),
      );
      const person = index.idOfAttendee.get(rule.person) ?? 0;

      return softConstraint<Assignment>(
        `prefer:${rule.person}:${String(ruleIndex)}`,
        (candidate) => {
          let violation = 0;

          for (const meeting of index.meetingsOf[person]) {
            const start = candidate[meeting];

            if (start !== index.unscheduled && preferred[start] === 0) {
              violation += 1;
            }
          }

          return violation;
        },
        rule.weight ?? defaultAvoidWeight,
      );
    }

    if (rule.kind === 'compact-days') {
      const meetingCount = spec.meetings.length;

      return softConstraint<Assignment>(
        `compact-days:${String(ruleIndex)}`,
        (candidate) => {
          const stamp = nextStamp(scratch);
          const { dayStamp } = scratch;
          let distinct = 0;

          for (let meeting = 0; meeting < meetingCount; meeting += 1) {
            const start = candidate[meeting];

            if (start === index.unscheduled) {
              continue;
            }

            const day = index.dayOrdinalOf[start];

            if (dayStamp[day] !== stamp) {
              dayStamp[day] = stamp;
              distinct += 1;
            }
          }

          return Math.max(0, distinct - 1);
        },
        rule.weight ?? defaultAvoidWeight,
      );
    }

    if (rule.kind === 'earliness') {
      const latestIndex = Math.max(...spec.slots.map((slot) => slot.index));
      const meetingCount = spec.meetings.length;

      return softConstraint<Assignment>(
        `earliness:${String(ruleIndex)}`,
        (candidate) => {
          // Checked before dividing, not after: a single-slot grid has a
          // latest index of zero and every term would be Infinity.
          if (latestIndex === 0) {
            return 0;
          }

          let total = 0;
          let placed = 0;

          for (let meeting = 0; meeting < meetingCount; meeting += 1) {
            const start = candidate[meeting];

            if (start === index.unscheduled) {
              continue;
            }

            // Divided per term rather than once at the end, which is the same
            // number in arithmetic but not in floating point — and this feeds a
            // comparison in selection, so the rounding is kept exactly as it
            // was rather than improved.
            total += index.slotIndexOf[start] / latestIndex;
            placed += 1;
          }

          if (placed === 0) {
            return 0;
          }

          // Normalised to [0, 1] per meeting so the weight means the same thing
          // regardless of how many slots the caller defined.
          return total / placed;
        },
        rule.weight ?? defaultAvoidWeight,
      );
    }

    const target = spec.meetings.findIndex(
      (meeting) => meeting.id === rule.meeting,
    );

    return softConstraint<Assignment>(
      `avoid:${rule.meeting}:${String(ruleIndex)}`,
      (candidate) => (candidate[target] === index.unscheduled ? 0 : 1),
      rule.weight ?? defaultAvoidWeight,
    );
  });

/**
 * Meetings whose blocks collide, for local search to aim at.
 *
 * Overlap is the fault worth naming. It is the one a single move can actually
 * fix — a colliding meeting has somewhere else to be — and with duration it is
 * also the common one, because a long block rules out far more of the day than
 * the slot it starts in. Redrawing a clashing block instead of a random meeting
 * is what the prototype found to be the difference between solving a real
 * fortnight and stalling on it.
 *
 * Only overlap, deliberately. A spacing or ordering violation usually needs the
 * *other* meeting to move, so naming this one would send the repair to the
 * wrong place; those keep the ordinary random move, which is no worse than
 * before. The oracle is a hint, not a specification — nothing depends on it
 * being complete, and the constraints still score what it misses.
 */
const noCollisions: readonly number[] = [];

const collidingMeetings = (
  spec: MeetingPlanSpec,
  index: PlanIndex,
  capacity: number,
  scratch: PlanScratch,
): ((candidate: Assignment) => readonly number[]) => {
  const meetingCount = spec.meetings.length;

  return (candidate) => {
    const { slotCount, slotStamp, claimStamp, claimOwner } = scratch;
    let colliding: number[] | undefined;

    const add = (meeting: number): void => {
      colliding ??= [];
      colliding.push(meeting);
    };

    // At capacity one — the default, and what nearly every real plan uses — two
    // meetings in a slot is already a fault whoever attends them, so the whole
    // question collapses into a single pass: claim each slot, and anyone
    // claiming a taken one collides with its holder. The general path below
    // makes three passes, and this runs on every local-search step rather than
    // every evaluation, which is what made it the most expensive thing in a
    // solve once the constraints were cheap.
    if (capacity === 1) {
      const stamp = nextStamp(scratch);

      for (let meeting = 0; meeting < meetingCount; meeting += 1) {
        const start = candidate[meeting];

        if (start === index.unscheduled) {
          continue;
        }

        for (const slot of index.spanFor[meeting][start] ?? [start]) {
          if (claimStamp[slot] === stamp) {
            add(meeting);
            add(claimOwner[slot]);
          } else {
            claimStamp[slot] = stamp;
            claimOwner[slot] = meeting;
          }
        }
      }

      return colliding ?? noCollisions;
    }

    // Two passes over occupancy: one to find slots carrying more than they can,
    // one to name the meetings sitting in them. Splitting it this way avoids
    // holding a list of meetings per slot, which was the allocation that made
    // this as expensive as a constraint despite running on every local-search
    // step rather than every evaluation.
    const overStamp = nextStamp(scratch);

    for (let meeting = 0; meeting < meetingCount; meeting += 1) {
      const start = candidate[meeting];

      if (start === index.unscheduled) {
        continue;
      }

      for (const slot of index.spanFor[meeting][start] ?? [start]) {
        if (slotStamp[slot] === overStamp) {
          slotCount[slot] += 1;
        } else {
          slotStamp[slot] = overStamp;
          slotCount[slot] = 1;
        }
      }
    }

    for (let meeting = 0; meeting < meetingCount; meeting += 1) {
      const start = candidate[meeting];

      if (start === index.unscheduled) {
        continue;
      }

      for (const slot of index.spanFor[meeting][start] ?? [start]) {
        if (slotCount[slot] > capacity) {
          add(meeting);
          break;
        }
      }
    }

    // Inside capacity a shared slot is still a fault when it puts one person in
    // two places, so each attendee's own slots are walked for a repeat.
    for (let attendee = 0; attendee < index.attendeeCount; attendee += 1) {
      const owned = index.meetingsOf[attendee];

      if (owned.length < 2) {
        continue;
      }

      const stamp = nextStamp(scratch);

      for (const meeting of owned) {
        const start = candidate[meeting];

        if (start === index.unscheduled) {
          continue;
        }

        for (const slot of index.spanFor[meeting][start] ?? [start]) {
          if (claimStamp[slot] === stamp) {
            add(meeting);
            add(claimOwner[slot]);
          } else {
            claimStamp[slot] = stamp;
            claimOwner[slot] = meeting;
          }
        }
      }
    }

    // A feasible candidate is the common case once the search settles, and it
    // should not pay an allocation to say "nothing to repair".
    return colliding ?? noCollisions;
  };
};

/**
 * Turn a plan into a problem the generic solver can search.
 *
 * Three constraints are structural and always present: everyone ends up with
 * the number of meetings they need, no slot is over its capacity, and nobody is
 * in two meetings at once. Only the last two would be one rule if capacity were
 * always 1 — with capacity above 1 a slot can hold two meetings that must still
 * not share a person.
 */
export const createPlanProblem = (
  spec: MeetingPlanSpec,
): Problem<Assignment> => {
  validatePlanSpec(spec);

  const index = buildIndex(spec);
  const capacity = spec.slotCapacity ?? 1;
  const scratch = createScratch(index, spec.slots.length, spec.meetings.length);
  const meetingCount = spec.meetings.length;

  const attendance = hardConstraint<Assignment>('attendance', (candidate) => {
    const stamp = nextStamp(scratch);
    const { attendeeCount, attendeeStamp } = scratch;

    for (let meeting = 0; meeting < meetingCount; meeting += 1) {
      if (
        candidate[meeting] === index.unscheduled ||
        index.countsToward[meeting] === 0
      ) {
        continue;
      }

      for (const attendee of index.attendeesOf[meeting]) {
        if (attendeeStamp[attendee] === stamp) {
          attendeeCount[attendee] += 1;
        } else {
          attendeeStamp[attendee] = stamp;
          attendeeCount[attendee] = 1;
        }
      }
    }

    let violation = 0;
    for (let entry = 0; entry < index.neededBy.length; entry += 1) {
      const attendee = index.neededBy[entry];
      const placed =
        attendeeStamp[attendee] === stamp ? attendeeCount[attendee] : 0;

      violation += Math.abs(placed - index.neededCount[entry]);
    }

    return violation;
  });

  const slotCapacity = hardConstraint<Assignment>(
    'slot-capacity',
    (candidate) => {
      const stamp = nextStamp(scratch);
      const { slotCount, slotStamp } = scratch;
      let violation = 0;

      for (let meeting = 0; meeting < meetingCount; meeting += 1) {
        const start = candidate[meeting];

        if (start === index.unscheduled) {
          continue;
        }

        for (const slot of index.spanFor[meeting][start] ?? [start]) {
          if (slotStamp[slot] === stamp) {
            slotCount[slot] += 1;
          } else {
            slotStamp[slot] = stamp;
            slotCount[slot] = 1;
          }

          // Charged as it happens rather than swept up at the end: each
          // occupancy past the capacity is one unit of surplus, which is the
          // same total as summing max(0, count - capacity) per slot.
          if (slotCount[slot] > capacity) {
            violation += 1;
          }
        }
      }

      return violation;
    },
  );

  const doubleBooking = hardConstraint<Assignment>(
    'no-double-booking',
    (candidate) => {
      const { claimStamp } = scratch;
      let violation = 0;

      // One pass per attendee, so a slot they claim twice is a repeat rather
      // than a count to store. That drops the per-slot map of per-attendee
      // counts the naive shape needs, and with it the string hashing.
      for (let attendee = 0; attendee < index.attendeeCount; attendee += 1) {
        const owned = index.meetingsOf[attendee];

        if (owned.length < 2) {
          continue;
        }

        const stamp = nextStamp(scratch);

        for (const meeting of owned) {
          const start = candidate[meeting];

          if (start === index.unscheduled) {
            continue;
          }

          for (const slot of index.spanFor[meeting][start] ?? [start]) {
            if (claimStamp[slot] === stamp) {
              violation += 1;
            } else {
              claimStamp[slot] = stamp;
            }
          }
        }
      }

      return violation;
    },
  );

  return {
    encoding: createAssignmentEncoding({
      domainSizes: spec.meetings.map(() => spec.slots.length + 1),
      allowedValues: index.allowedFor.map((allowed) => [
        ...allowed,
        index.unscheduled,
      ]),
      conflicts: collidingMeetings(spec, index, capacity, scratch),
    }),
    constraints: [
      attendance,
      slotCapacity,
      doubleBooking,
      ...buildRuleConstraints(spec, index, scratch),
    ],
  };
};

/** Turn a raw candidate back into something a human can read. */
export const describePlan = (
  spec: MeetingPlanSpec,
  candidate: Assignment,
): PlanDescription => {
  const index = buildIndex(spec);

  const scheduled = placements(candidate, index)
    .map((placement) => {
      const block = occupied(placement, index);

      return {
        meeting: spec.meetings[placement.meeting],
        slot: spec.slots[placement.slot],
        end: spec.slots[block[block.length - 1]],
      };
    })
    .sort((left, right) => left.slot.index - right.slot.index);

  const days: string[] = [];
  for (const entry of scheduled) {
    if (!days.includes(entry.slot.day)) {
      days.push(entry.slot.day);
    }
  }

  return {
    scheduled,
    dropped: spec.meetings.filter(
      (_, meeting) => candidate[meeting] === index.unscheduled,
    ),
    days,
  };
};

/**
 * Whether this plan is still bipartite matching, and so provable rather than
 * merely searchable.
 *
 * All six conditions matter. Multi-attendee meetings and capacity above one
 * break the one-to-one structure; a person with more declared meetings than
 * they need makes *which* meetings happen a decision, which matching cannot
 * make; and a hard rule relating two meetings is exactly what matching scores
 * independently. Soft rules are fine — they do not affect feasibility, so the
 * exact answer stays a valid starting point for the search.
 *
 * A meeting outside `needs` is ruled out for a subtler reason: matching places
 * every meeting or reports failure, but such a meeting is *optional*, so a plan
 * may well exist that simply drops it. Taking the matching's failure as a proof
 * would be claiming impossibility on the strength of a plan nobody required.
 *
 * Duration is the sixth condition and the one that rules out most real plans.
 * Matching pairs one item with one slot; a block occupying several is interval
 * scheduling, a different problem with a different algorithm. Proving those is
 * what an interval or CP-SAT solver would be for — the genetic search already
 * *finds* them, it simply cannot certify that a failure means impossible.
 */
export const planIsExactlySolvable = (spec: MeetingPlanSpec): boolean => {
  validatePlanSpec(spec);

  if ((spec.slotCapacity ?? 1) !== 1) {
    return false;
  }

  if (spec.meetings.some((meeting) => durationOf(meeting) > 1)) {
    return false;
  }

  if (spec.meetings.some((meeting) => meeting.attendees.length !== 1)) {
    return false;
  }

  if (spec.meetings.some((meeting) => !countsTowardNeeds(meeting))) {
    return false;
  }

  if ((spec.rules ?? []).some((rule) => !isSoftRule(rule))) {
    return false;
  }

  return Object.entries(spec.needs).every(
    ([person, needed]) =>
      spec.meetings.filter((meeting) => meeting.attendees.includes(person))
        .length === needed,
  );
};

/**
 * Whether a negative answer is trustworthy.
 *
 * `proof` means no plan can exist — the exact solver said so, and that holds
 * for every possible arrangement. `not-found` means the search gave up, which
 * is a statement about the search and not about the problem. Conflating the two
 * is the failure this type exists to prevent: a genetic search that returns
 * nothing looks identical to an impossibility unless the caller is told which
 * it was.
 */
export type PlanCertainty = 'proof' | 'not-found';

export interface PlanBottleneck {
  readonly meetings: readonly string[];
  readonly slots: readonly string[];
}

export interface PlanOutcome {
  readonly scheduled: boolean;
  /** Which solver produced this. `exact` carries a guarantee; `genetic` does not. */
  readonly method: 'exact' | 'exact+genetic' | 'genetic';
  /**
   * When `scheduled` is false, whether that is a proof or a failed search. When
   * true, always `proof`: a returned plan is checked against every constraint,
   * so it is valid by construction rather than by hope.
   */
  readonly certainty: PlanCertainty;
  readonly candidate?: Assignment;
  readonly softViolation?: number;
  /** Present only for an exact failure: the meetings with nowhere left to go. */
  readonly bottleneck?: PlanBottleneck;
}

export interface PlanOptions {
  readonly seed?: number;
  readonly populationSize?: number;
  readonly maxGenerations?: number;
  readonly localSearchSteps?: number;
}

/**
 * Search defaults sized for the general case rather than the easy one.
 *
 * These are deliberately heavier than the library's own defaults. Plans with
 * attendee sets and coupling rules are constrained enough that a small
 * population rarely finds a feasible point at all, and local search is what
 * closes the last few violations.
 */
export const defaultPlanOptions: Required<PlanOptions> = {
  seed: 1,
  populationSize: 200,
  maxGenerations: 400,
  localSearchSteps: 30,
};

const hasSoftRules = (spec: MeetingPlanSpec): boolean =>
  (spec.rules ?? []).some((rule) => isSoftRule(rule) && (rule.weight ?? 1) > 0);

/**
 * Solve a plan exactly, when it is one of the plans that still can be.
 *
 * Returns `undefined` when the plan left the matching class, so the caller
 * knows to search instead rather than mistaking "not applicable" for "no".
 */
const solvePlanByMatching = (
  spec: MeetingPlanSpec,
): PlanOutcome | undefined => {
  if (!planIsExactlySolvable(spec)) {
    return undefined;
  }

  const index = buildIndex(spec);
  const matching = maximumBipartiteMatching(
    index.allowedFor.map((allowed) => allowed),
    spec.slots.length,
  );

  if (!matching.complete) {
    return {
      scheduled: false,
      method: 'exact',
      certainty: 'proof',
      bottleneck: matching.bottleneck && {
        meetings: matching.bottleneck.leftNodes.map(
          (meeting) => spec.meetings[meeting].id,
        ),
        slots: matching.bottleneck.rightNodes.map(
          (slot) => spec.slots[slot].id,
        ),
      },
    };
  }

  return {
    scheduled: true,
    method: 'exact',
    certainty: 'proof',
    candidate: [...matching.leftMatch],
  };
};

/**
 * Solve a plan, taking the exact route whenever the plan still allows one.
 *
 * The routing is not a caller decision. Whether a plan is bipartite matching is
 * a property of the plan, fully determined by its own contents, and getting it
 * wrong costs either a guarantee or a great deal of time.
 */
export const solvePlan = (
  spec: MeetingPlanSpec,
  options: PlanOptions = {},
): PlanOutcome => {
  validatePlanSpec(spec);

  const settings = { ...defaultPlanOptions, ...options };
  const exact = solvePlanByMatching(spec);

  if (exact && !exact.scheduled) {
    return exact;
  }

  if (exact && !hasSoftRules(spec)) {
    return exact;
  }

  const refined = solve(createPlanProblem(spec), {
    seed: settings.seed,
    populationSize: settings.populationSize,
    maxGenerations: settings.maxGenerations,
    localSearchSteps: settings.localSearchSteps,
    ...(exact?.candidate ? { initialCandidates: [exact.candidate] } : {}),
  });

  if (!refined.best.feasible) {
    // An exact seed is feasible by construction, so reaching here with one in
    // hand would mean the search replaced a valid plan with an invalid one.
    // Hand back the seed rather than the regression.
    if (exact?.candidate) {
      return exact;
    }

    return { scheduled: false, method: 'genetic', certainty: 'not-found' };
  }

  return {
    scheduled: true,
    method: exact ? 'exact+genetic' : 'genetic',
    certainty: 'proof',
    candidate: refined.best.candidate,
    softViolation: refined.best.softViolation,
  };
};
