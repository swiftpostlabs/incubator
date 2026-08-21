import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng } from '../random.ts';
import { solve } from '../solver.ts';
import { createDailySlots } from './meeting-scheduling.ts';
import {
  createPlanProblem,
  describePlan,
  planIsExactlySolvable,
  solvePlan as solvePlanRouted,
  validatePlanSpec,
} from './meeting-plan.ts';
import type { MeetingPlanSpec } from './meeting-plan.ts';

const slots = createDailySlots(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], 3);
const lunchSlotIds = ['Mon#1', 'Tue#1', 'Wed#1', 'Thu#1', 'Fri#1'];
const lastDaySlotIds = ['Fri#0', 'Fri#1', 'Fri#2'];

/**
 * The scenario that motivated this model: a joint meeting, a pair who must not
 * meet together, a person who prefers being seen alone, a reserved slot, a
 * spacing rule, and a cross-person same-day ban.
 */
const richSpec: MeetingPlanSpec = {
  slots,
  needs: { X: 1, Y: 1, Z: 1, Q: 1, ana: 1, bo: 1, jerry: 2 },
  meetings: [
    { id: 'x-solo', attendees: ['X'] },
    { id: 'y-solo', attendees: ['Y'] },
    { id: 'z-solo', attendees: ['Z'] },
    { id: 'yz-joint', attendees: ['Y', 'Z'], allowedSlotIds: lunchSlotIds },
    { id: 'q-reserved', attendees: ['Q'], allowedSlotIds: lastDaySlotIds },
    { id: 'ana-solo', attendees: ['ana'] },
    { id: 'bo-solo', attendees: ['bo'] },
    { id: 'jerry-1', attendees: ['jerry'] },
    { id: 'jerry-2', attendees: ['jerry'] },
  ],
  rules: [
    { kind: 'spacing', person: 'jerry', minDays: 2 },
    { kind: 'not-same-day', people: ['ana', 'bo'] },
    { kind: 'avoid', meeting: 'yz-joint', weight: 5 },
  ],
};

const solvePlan = (spec: MeetingPlanSpec) =>
  solve(createPlanProblem(spec), {
    seed: 7,
    populationSize: 200,
    maxGenerations: 400,
    localSearchSteps: 30,
  });

const dayOf = (slotId: string) => slotId.split('#')[0];

describe('validatePlanSpec', () => {
  const valid: MeetingPlanSpec = {
    slots,
    needs: { ana: 1 },
    meetings: [{ id: 'a', attendees: ['ana'] }],
  };

  test('accepts a minimal plan', () => {
    assert.doesNotThrow(() => {
      validatePlanSpec(valid);
    });
  });

  test('rejects an empty slot or meeting list', () => {
    assert.throws(() => {
      validatePlanSpec({ ...valid, slots: [] });
    }, RangeError);
    assert.throws(() => {
      validatePlanSpec({ ...valid, meetings: [] });
    }, RangeError);
  });

  test('rejects duplicate meeting ids', () => {
    assert.throws(() => {
      validatePlanSpec({
        ...valid,
        meetings: [
          { id: 'a', attendees: ['ana'] },
          { id: 'a', attendees: ['ana'] },
        ],
      });
    }, RangeError);
  });

  test('rejects a meeting with no attendees or a repeated attendee', () => {
    assert.throws(() => {
      validatePlanSpec({ ...valid, meetings: [{ id: 'a', attendees: [] }] });
    }, RangeError);
    assert.throws(() => {
      validatePlanSpec({
        ...valid,
        meetings: [{ id: 'a', attendees: ['ana', 'ana'] }],
      });
    }, RangeError);
  });

  test('rejects an attendee with no entry in needs', () => {
    assert.throws(() => {
      validatePlanSpec({
        ...valid,
        meetings: [{ id: 'a', attendees: ['nobody'] }],
      });
    }, RangeError);
  });

  test('rejects an unknown slot id', () => {
    assert.throws(() => {
      validatePlanSpec({
        ...valid,
        meetings: [{ id: 'a', attendees: ['ana'], allowedSlotIds: ['zzz'] }],
      });
    }, RangeError);
  });

  test('rejects needing more meetings than were declared', () => {
    assert.throws(() => {
      validatePlanSpec({ ...valid, needs: { ana: 2 } });
    }, RangeError);
  });

  test('rejects a rule naming an unknown person or meeting', () => {
    assert.throws(() => {
      validatePlanSpec({
        ...valid,
        rules: [{ kind: 'spacing', person: 'ghost', minDays: 1 }],
      });
    }, RangeError);
    assert.throws(() => {
      validatePlanSpec({
        ...valid,
        rules: [{ kind: 'avoid', meeting: 'ghost' }],
      });
    }, RangeError);
  });

  test('rejects a slot capacity below one', () => {
    assert.throws(() => {
      validatePlanSpec({ ...valid, slotCapacity: 0 });
    }, RangeError);
  });
});

describe('planIsExactlySolvable', () => {
  const singleton: MeetingPlanSpec = {
    slots,
    needs: { ana: 1, bo: 1 },
    meetings: [
      { id: 'a', attendees: ['ana'] },
      { id: 'b', attendees: ['bo'] },
    ],
  };

  test('accepts one-to-one plans, which are still bipartite matching', () => {
    assert.equal(planIsExactlySolvable(singleton), true);
  });

  test('tolerates soft rules, which do not affect feasibility', () => {
    assert.equal(
      planIsExactlySolvable({
        ...singleton,
        rules: [{ kind: 'avoid', meeting: 'a', weight: 2 }],
      }),
      true,
    );
  });

  test('rejects a multi-attendee meeting', () => {
    assert.equal(
      planIsExactlySolvable({
        ...singleton,
        meetings: [{ id: 'a', attendees: ['ana', 'bo'] }],
        needs: { ana: 1, bo: 1 },
      }),
      false,
    );
  });

  test('rejects capacity above one', () => {
    assert.equal(
      planIsExactlySolvable({ ...singleton, slotCapacity: 2 }),
      false,
    );
  });

  test('rejects a hard rule, which matching scores independently', () => {
    assert.equal(
      planIsExactlySolvable({
        ...singleton,
        rules: [{ kind: 'not-same-day', people: ['ana', 'bo'] }],
      }),
      false,
    );
  });

  test('rejects a choice between alternative meetings', () => {
    // ana has two declared meetings but needs one, so *which* one happens is a
    // decision. Matching cannot make it.
    assert.equal(
      planIsExactlySolvable({
        slots,
        needs: { ana: 1 },
        meetings: [
          { id: 'a1', attendees: ['ana'] },
          { id: 'a2', attendees: ['ana'] },
        ],
      }),
      false,
    );
  });
});

describe('createPlanProblem on the motivating scenario', () => {
  test('finds a feasible plan and prefers the solo meeting', () => {
    const result = solvePlan(richSpec);

    assert.equal(result.best.feasible, true);
    assert.equal(result.best.softViolation, 0, 'the joint meeting was used');

    const { scheduled, dropped } = describePlan(
      richSpec,
      result.best.candidate,
    );
    const ids = scheduled.map((entry) => entry.meeting.id);

    assert.ok(ids.includes('z-solo'));
    assert.ok(!ids.includes('yz-joint'));
    assert.deepEqual(
      dropped.map((meeting) => meeting.id),
      ['yz-joint'],
    );
  });

  test('honours every hard rule in the plan it returns', () => {
    const result = solvePlan(richSpec);
    const { scheduled } = describePlan(richSpec, result.best.candidate);

    const slotIdsUsed = scheduled.map((entry) => entry.slot.id);
    assert.equal(
      new Set(slotIdsUsed).size,
      slotIdsUsed.length,
      'two meetings shared a slot',
    );

    const daysFor = (person: string) =>
      scheduled
        .filter((entry) => entry.meeting.attendees.includes(person))
        .map((entry) => slots.findIndex((slot) => slot.id === entry.slot.id))
        .map((slotIndex) => Math.floor(slotIndex / 3));

    const jerryDays = daysFor('jerry').sort((left, right) => left - right);
    assert.equal(jerryDays.length, 2);
    assert.ok(
      jerryDays[1] - jerryDays[0] >= 2,
      `jerry's meetings were ${String(jerryDays[1] - jerryDays[0])} day(s) apart`,
    );

    assert.notDeepEqual(daysFor('ana'), daysFor('bo'));

    const reserved = scheduled.find(
      (entry) => entry.meeting.id === 'q-reserved',
    );
    assert.ok(reserved);
    assert.equal(dayOf(reserved.slot.id), 'Fri');
  });

  test('falls back to the joint meeting when the solo one cannot be placed', () => {
    // X can only take Mon#0 and has no alternative; Z's solo option is the same
    // single slot. Z must therefore accept the less-preferred joint meeting.
    const blocked: MeetingPlanSpec = {
      ...richSpec,
      meetings: richSpec.meetings.map((meeting) => {
        if (meeting.id === 'x-solo' || meeting.id === 'z-solo') {
          return { ...meeting, allowedSlotIds: ['Mon#0'] };
        }
        return meeting;
      }),
    };

    const result = solvePlan(blocked);
    assert.equal(result.best.feasible, true);

    const { scheduled } = describePlan(blocked, result.best.candidate);
    const ids = scheduled.map((entry) => entry.meeting.id);

    assert.ok(ids.includes('yz-joint'), 'the joint meeting was not used');
    assert.ok(!ids.includes('z-solo'));
    assert.ok(!ids.includes('y-solo'), 'Y was scheduled twice');

    const joint = scheduled.find((entry) => entry.meeting.id === 'yz-joint');
    assert.ok(joint);
    assert.ok(
      lunchSlotIds.includes(joint.slot.id),
      'the joint meeting was not at lunch',
    );
  });

  test('is deterministic for a given seed', () => {
    assert.deepEqual(
      solvePlan(richSpec).best.candidate,
      solvePlan(richSpec).best.candidate,
    );
  });
});

describe('solvePlan routing and certainty', () => {
  const oneToOne: MeetingPlanSpec = {
    slots,
    needs: { ana: 1, bo: 1 },
    meetings: [
      { id: 'a', attendees: ['ana'] },
      { id: 'b', attendees: ['bo'] },
    ],
  };

  test('takes the exact route for a one-to-one plan', () => {
    const outcome = solvePlanRouted(oneToOne);

    assert.equal(outcome.scheduled, true);
    assert.equal(outcome.method, 'exact');
    assert.equal(outcome.certainty, 'proof');
  });

  test('proves impossibility when the exact route applies', () => {
    const impossible: MeetingPlanSpec = {
      slots,
      needs: { ana: 1, bo: 1 },
      meetings: [
        { id: 'a', attendees: ['ana'], allowedSlotIds: ['Mon#0'] },
        { id: 'b', attendees: ['bo'], allowedSlotIds: ['Mon#0'] },
      ],
    };

    const outcome = solvePlanRouted(impossible);

    assert.equal(outcome.scheduled, false);
    assert.equal(outcome.method, 'exact');
    assert.equal(outcome.certainty, 'proof');
    assert.deepEqual([...(outcome.bottleneck?.slots ?? [])], ['Mon#0']);
    assert.equal(outcome.bottleneck?.meetings.length, 2);
  });

  test('refines from the exact answer when a soft rule is present', () => {
    const outcome = solvePlanRouted({
      ...oneToOne,
      rules: [{ kind: 'avoid', meeting: 'a', weight: 1 }],
    });

    // 'a' must still happen — ana needs one meeting and only 'a' provides it —
    // so the avoid rule cannot be satisfied. The point is the route taken.
    assert.equal(outcome.scheduled, true);
    assert.equal(outcome.method, 'exact+genetic');
  });

  test('searches when the plan leaves the matching class', () => {
    const outcome = solvePlanRouted(richSpec);

    assert.equal(outcome.scheduled, true);
    assert.equal(outcome.method, 'genetic');
    assert.equal(outcome.certainty, 'proof');
  });

  test('never reports a failed search as a proof', () => {
    // Two people banned from sharing a day, but only one day exists. The plan
    // is genuinely impossible, and it is outside the matching class — so the
    // honest answer is "did not find one", not "none exists".
    const outcome = solvePlanRouted(
      {
        slots: createDailySlots(['Mon'], 3),
        needs: { ana: 1, bo: 1 },
        meetings: [
          { id: 'a', attendees: ['ana'] },
          { id: 'b', attendees: ['bo'] },
        ],
        rules: [{ kind: 'not-same-day', people: ['ana', 'bo'] }],
      },
      { maxGenerations: 40, populationSize: 40 },
    );

    assert.equal(outcome.scheduled, false);
    assert.equal(outcome.method, 'genetic');
    assert.equal(
      outcome.certainty,
      'not-found',
      'an unsolved search was reported as a proof',
    );
    assert.equal(outcome.bottleneck, undefined);
  });

  test('is deterministic for a given seed', () => {
    assert.deepEqual(
      solvePlanRouted(richSpec, { seed: 3 }).candidate,
      solvePlanRouted(richSpec, { seed: 3 }).candidate,
    );
  });
});

/**
 * Group meetings need no feature of their own — they fall out of attendee sets
 * plus `avoid`. These pin that, because the next few rules are built on the
 * assumption and would hide a regression in it.
 */
describe('meeting people as a group', () => {
  const people = ['ana', 'bo', 'cy', 'dee', 'eli', 'fay', 'gus'];

  const groupSpec = (
    days: readonly string[],
    slotsPerDay: number,
  ): MeetingPlanSpec => ({
    slots: createDailySlots(days, slotsPerDay),
    needs: Object.fromEntries(people.map((person) => [person, 1])),
    meetings: [
      // ana/bo/cy are meetable as one entity, or individually.
      { id: 'group-abc', attendees: ['ana', 'bo', 'cy'] },
      { id: 'ana', attendees: ['ana'] },
      { id: 'bo', attendees: ['bo'] },
      { id: 'cy', attendees: ['cy'] },
      // dee/eli can be met jointly, but it is worth less than meeting each.
      { id: 'group-de', attendees: ['dee', 'eli'] },
      { id: 'dee', attendees: ['dee'] },
      { id: 'eli', attendees: ['eli'] },
      // fay/gus cannot be met together, so no joint meeting is declared.
      { id: 'fay', attendees: ['fay'] },
      { id: 'gus', attendees: ['gus'] },
    ],
    rules: [{ kind: 'avoid', meeting: 'group-de', weight: 3 }],
  });

  const outcomeOf = (spec: MeetingPlanSpec) => {
    const outcome = solvePlanRouted(spec, { seed: 3, maxGenerations: 800 });

    assert.equal(outcome.scheduled, true);

    return {
      outcome,
      ids: new Set(
        describePlan(spec, outcome.candidate ?? []).scheduled.map(
          (entry) => entry.meeting.id,
        ),
      ),
    };
  };

  test('a joint meeting settles every attendee at once', () => {
    // Six slots cannot hold seven individual meetings, so the group has to be
    // used — and using it must satisfy ana, bo, and cy together.
    const { ids, outcome } = outcomeOf(groupSpec(['mon', 'tue'], 3));

    assert.equal(ids.has('group-abc'), true);
    assert.equal(ids.has('ana'), false);
    assert.equal(ids.has('bo'), false);
    assert.equal(ids.has('cy'), false);
    assert.equal(outcome.softViolation, 0);
  });

  test('an undiscounted group is still left alone when there is room', () => {
    const { ids, outcome } = outcomeOf(groupSpec(['mon', 'tue', 'wed'], 3));

    assert.equal(ids.has('group-abc'), false);
    assert.equal(ids.has('group-de'), false);
    assert.equal(ids.size, people.length);
    assert.equal(outcome.softViolation, 0);
  });

  test('a discounted group is used only under pressure, and costs its weight', () => {
    const { ids, outcome } = outcomeOf(groupSpec(['mon', 'tue'], 2));

    assert.equal(ids.has('group-de'), true);
    assert.equal(outcome.softViolation, 3);
  });

  test('people who cannot be met together never are', () => {
    for (const grid of [
      ['mon', 'tue', 'wed'],
      ['mon', 'tue'],
    ]) {
      const spec = groupSpec(grid, grid.length === 3 ? 3 : 2);
      const { outcome } = outcomeOf(spec);

      for (const { meeting } of describePlan(spec, outcome.candidate ?? [])
        .scheduled) {
        assert.equal(
          meeting.attendees.includes('fay') &&
            meeting.attendees.includes('gus'),
          false,
        );
      }
    }
  });
});

/**
 * Until a soft per-person preference exists, "prefer these slots" is said with
 * competing meetings and `avoid`. Pinned so the rule that replaces it has to
 * reproduce the same behaviour rather than merely look similar.
 */
describe('a soft preference expressed as competing meetings', () => {
  const preferred = ['Mon#0', 'Mon#1', 'Mon#2'];

  const spec = (blocked: readonly string[]): MeetingPlanSpec => ({
    slots,
    needs: {
      alex: 1,
      ...Object.fromEntries(blocked.map((slotId) => [`hog-${slotId}`, 1])),
    },
    meetings: [
      { id: 'alex-preferred', attendees: ['alex'], allowedSlotIds: preferred },
      { id: 'alex-fallback', attendees: ['alex'] },
      ...blocked.map((slotId) => ({
        id: `hog-${slotId}`,
        attendees: [`hog-${slotId}`],
        allowedSlotIds: [slotId],
      })),
    ],
    rules: [{ kind: 'avoid', meeting: 'alex-fallback', weight: 2 }],
  });

  test('takes the preferred slots when they are free, at no cost', () => {
    const free = spec([]);
    const outcome = solvePlanRouted(free, { seed: 3 });
    const scheduled = describePlan(free, outcome.candidate ?? []).scheduled;

    assert.equal(scheduled[0].meeting.id, 'alex-preferred');
    assert.equal(outcome.softViolation, 0);
  });

  test('falls back when they are taken, paying exactly the weight', () => {
    const squeezed = spec(preferred);
    const outcome = solvePlanRouted(squeezed, { seed: 3 });
    const ids = describePlan(squeezed, outcome.candidate ?? []).scheduled.map(
      (entry) => entry.meeting.id,
    );

    assert.equal(ids.includes('alex-fallback'), true);
    assert.equal(outcome.softViolation, 2);
  });
});

/**
 * The same preference, said once as a rule. The behaviour has to match the
 * workaround above — preferred slots when they are free, the stated weight when
 * they are not — or the rule is not a replacement for it.
 */
describe('a soft preference said once, as a prefer rule', () => {
  const preferred = ['Mon#0', 'Mon#1', 'Mon#2'];

  const spec = (blocked: readonly string[]): MeetingPlanSpec => ({
    slots,
    needs: {
      alex: 1,
      kia: 1,
      ...Object.fromEntries(blocked.map((slotId) => [`hog-${slotId}`, 1])),
    },
    meetings: [
      { id: 'alex', attendees: ['alex'] },
      { id: 'kia', attendees: ['kia'] },
      ...blocked.map((slotId) => ({
        id: `hog-${slotId}`,
        attendees: [`hog-${slotId}`],
        allowedSlotIds: [slotId],
      })),
    ],
    rules: [{ kind: 'prefer', person: 'alex', slotIds: preferred, weight: 2 }],
  });

  const slotFor = (plan: MeetingPlanSpec, person: string) => {
    const outcome = solvePlanRouted(plan, { seed: 3 });

    assert.equal(outcome.scheduled, true);

    return {
      outcome,
      slotId: describePlan(plan, outcome.candidate ?? []).scheduled.find(
        (entry) => entry.meeting.id === person,
      )?.slot.id,
    };
  };

  test('is soft, so the plan keeps its exact route', () => {
    const free = spec([]);

    assert.equal(planIsExactlySolvable(free), true);
    assert.equal(solvePlanRouted(free, { seed: 3 }).method, 'exact+genetic');
  });

  test('takes a preferred slot when one is free, at no cost', () => {
    const free = spec([]);
    const { outcome, slotId } = slotFor(free, 'alex');

    assert.ok(slotId !== undefined && preferred.includes(slotId), slotId);
    assert.equal(outcome.softViolation, 0);
  });

  test('gives way when the preferred slots are taken, paying the weight', () => {
    const squeezed = spec(preferred);
    const { outcome, slotId } = slotFor(squeezed, 'alex');

    assert.ok(slotId !== undefined && !preferred.includes(slotId), slotId);
    assert.equal(outcome.softViolation, 2);
  });

  test('binds one person, not the whole plan', () => {
    // kia has no rule, so kia sitting outside Monday is free. Only alex's
    // displacement is charged, and it is charged once.
    const squeezed = spec(preferred);
    const { outcome, slotId } = slotFor(squeezed, 'kia');

    assert.ok(slotId !== undefined && !preferred.includes(slotId), slotId);
    assert.equal(outcome.softViolation, 2);
  });

  test('charges the weight once per displaced meeting', () => {
    const twice: MeetingPlanSpec = {
      slots,
      needs: { alex: 2 },
      meetings: [
        { id: 'a1', attendees: ['alex'], allowedSlotIds: ['Tue#0'] },
        { id: 'a2', attendees: ['alex'], allowedSlotIds: ['Wed#0'] },
      ],
      rules: [
        { kind: 'prefer', person: 'alex', slotIds: preferred, weight: 2 },
      ],
    };

    assert.equal(solvePlanRouted(twice, { seed: 3 }).softViolation, 4);
  });

  test('rejects a rule naming an unknown person, slot, or nothing at all', () => {
    const base = spec([]);

    assert.throws(() => {
      validatePlanSpec({
        ...base,
        rules: [{ kind: 'prefer', person: 'ghost', slotIds: preferred }],
      });
    }, RangeError);
    assert.throws(() => {
      validatePlanSpec({
        ...base,
        rules: [{ kind: 'prefer', person: 'alex', slotIds: ['zzz'] }],
      });
    }, RangeError);
    assert.throws(() => {
      validatePlanSpec({
        ...base,
        rules: [{ kind: 'prefer', person: 'alex', slotIds: [] }],
      });
    }, RangeError);
  });
});

/**
 * The dinner-at-home case: the meal takes the slot after the one spent cooking,
 * and the cooking exists only because the meal does. Neither half is sayable
 * with the rules that came before — `spacing` is a minimum in days with no
 * ordering, and `needs` is exact equality, so it makes a meeting compulsory or
 * impossible but never conditional.
 */
describe('coupling two meetings with together and consecutive', () => {
  const twoDays = createDailySlots(['mon', 'tue'], 3);

  const dinner = (
    rules: MeetingPlanSpec['rules'],
    needs = 2,
  ): MeetingPlanSpec => ({
    slots: twoDays,
    needs: { john: needs },
    meetings: [
      { id: 'prep', attendees: ['john'] },
      { id: 'dinner-home', attendees: ['john'] },
    ],
    rules,
  });

  const placed = (spec: MeetingPlanSpec) => {
    const outcome = solvePlanRouted(spec, { seed: 5 });

    assert.equal(outcome.scheduled, true);

    const { scheduled } = describePlan(spec, outcome.candidate ?? []);

    return new Map(
      scheduled.map((entry) => [entry.meeting.id, entry.slot] as const),
    );
  };

  test('places the first meeting in the slot right before the second', () => {
    const slotsUsed = placed(
      dinner([{ kind: 'consecutive', first: 'prep', second: 'dinner-home' }]),
    );

    const prep = slotsUsed.get('prep');
    const meal = slotsUsed.get('dinner-home');

    assert.ok(prep && meal);
    assert.equal(meal.index - prep.index, 1);
    assert.equal(prep.day, meal.day);
  });

  test('honours a wider gap', () => {
    const slotsUsed = placed(
      dinner([
        { kind: 'consecutive', first: 'prep', second: 'dinner-home', gap: 2 },
      ]),
    );

    const prep = slotsUsed.get('prep');
    const meal = slotsUsed.get('dinner-home');

    assert.ok(prep && meal);
    assert.equal(meal.index - prep.index, 2);
    assert.equal(prep.day, meal.day);
  });

  test('will not straddle a day boundary, adjacent indices or not', () => {
    // mon#2 and tue#0 are one index apart and still not consecutive: cooking on
    // Monday night for Tuesday's dinner is not what was asked for.
    const acrossMidnight: MeetingPlanSpec = {
      ...dinner([
        { kind: 'consecutive', first: 'prep', second: 'dinner-home' },
      ]),
      meetings: [
        { id: 'prep', attendees: ['john'], allowedSlotIds: ['mon#2'] },
        { id: 'dinner-home', attendees: ['john'], allowedSlotIds: ['tue#0'] },
      ],
    };

    const outcome = solvePlanRouted(acrossMidnight, {
      seed: 5,
      populationSize: 40,
      maxGenerations: 40,
    });

    assert.equal(outcome.scheduled, false);
    assert.equal(outcome.certainty, 'not-found');
  });

  test('says nothing about whether either meeting happens', () => {
    // Only the ordering rule, and john needs one meeting rather than two. A
    // lone meeting satisfies consecutive, which is together's job to prevent.
    const single = dinner(
      [{ kind: 'consecutive', first: 'prep', second: 'dinner-home' }],
      1,
    );

    assert.equal(placed(single).size, 1);
  });

  test('together makes the pair all-or-nothing', () => {
    // john needs one meeting, so the pair cannot both happen — and together
    // forbids either happening alone. The only way out is the third option.
    const withAlternative: MeetingPlanSpec = {
      slots: twoDays,
      needs: { john: 1 },
      meetings: [
        { id: 'prep', attendees: ['john'] },
        { id: 'dinner-home', attendees: ['john'] },
        { id: 'dinner-out', attendees: ['john'] },
      ],
      rules: [
        { kind: 'together', meetings: ['prep', 'dinner-home'] },
        { kind: 'consecutive', first: 'prep', second: 'dinner-home' },
      ],
    };

    assert.deepEqual([...placed(withAlternative).keys()], ['dinner-out']);
  });

  test('both rules are hard, so the plan gives up its proof', () => {
    assert.equal(
      planIsExactlySolvable(
        dinner([{ kind: 'together', meetings: ['prep', 'dinner-home'] }]),
      ),
      false,
    );
    assert.equal(
      planIsExactlySolvable(
        dinner([{ kind: 'consecutive', first: 'prep', second: 'dinner-home' }]),
      ),
      false,
    );
  });

  test('rejects a rule that names an unknown or impossible pairing', () => {
    for (const rules of [
      [{ kind: 'together' as const, meetings: ['prep'] }],
      [{ kind: 'together' as const, meetings: ['prep', 'ghost'] }],
      [{ kind: 'consecutive' as const, first: 'prep', second: 'ghost' }],
      [{ kind: 'consecutive' as const, first: 'prep', second: 'prep' }],
      [
        {
          kind: 'consecutive' as const,
          first: 'prep',
          second: 'dinner-home',
          gap: 0,
        },
      ],
    ]) {
      assert.throws(() => {
        validatePlanSpec(dinner(rules));
      }, RangeError);
    }
  });
});

/**
 * The rest of John's case: cooking takes a slot but is not a meeting John owes
 * anyone. With `needs` counting it, john: 1 drops the prep and john: 2 makes a
 * home dinner compulsory — the conditional thing the plan is trying to express
 * becomes unconditional either way.
 */
describe('a meeting that occupies time without counting towards needs', () => {
  const oneDay = createDailySlots(['mon'], 3);

  const johnsEvening: MeetingPlanSpec = {
    slots: oneDay,
    needs: { john: 1, ana: 1 },
    meetings: [
      { id: 'prep', attendees: ['john'], countsTowardNeeds: false },
      { id: 'dinner-home', attendees: ['john'] },
      { id: 'dinner-out', attendees: ['john'] },
      { id: 'ana', attendees: ['ana'] },
    ],
    rules: [
      { kind: 'together', meetings: ['prep', 'dinner-home'] },
      { kind: 'consecutive', first: 'prep', second: 'dinner-home' },
      { kind: 'avoid', meeting: 'dinner-out', weight: 2 },
    ],
  };

  const solved = (spec: MeetingPlanSpec) => {
    const outcome = solvePlanRouted(spec, { seed: 5 });

    assert.equal(outcome.scheduled, true);

    return describePlan(spec, outcome.candidate ?? []).scheduled;
  };

  test('lets the meal happen at home without inflating what John needs', () => {
    const scheduled = solved(johnsEvening);
    const byId = new Map(
      scheduled.map((entry) => [entry.meeting.id, entry.slot] as const),
    );

    // Three meetings placed for two people who need one each: prep is the
    // third, and it is free precisely because it counts for nobody.
    assert.equal(scheduled.length, 3);
    assert.equal(byId.has('dinner-out'), false);

    const prep = byId.get('prep');
    const meal = byId.get('dinner-home');

    assert.ok(prep && meal);
    assert.equal(meal.index - prep.index, 1);
  });

  test('still occupies its slot, so nobody else may use it', () => {
    const slotIdsUsed = solved(johnsEvening).map((entry) => entry.slot.id);

    assert.equal(new Set(slotIdsUsed).size, slotIdsUsed.length);
  });

  test('still blocks its attendee from being in two places at once', () => {
    // john's own meetings and the prep all belong to john, so the three slots
    // of the day are exactly consumed and ana has nowhere left to go.
    const outcome = solvePlanRouted(
      {
        ...johnsEvening,
        slots: createDailySlots(['mon'], 2),
        meetings: johnsEvening.meetings.filter(
          (meeting) => meeting.id !== 'dinner-out',
        ),
        rules: (johnsEvening.rules ?? []).filter(
          (rule) => rule.kind !== 'avoid',
        ),
      },
      { seed: 5, populationSize: 40, maxGenerations: 40 },
    );

    assert.equal(outcome.scheduled, false);
    assert.equal(outcome.certainty, 'not-found');
  });

  test('does not count as one of the meetings a person could be given', () => {
    assert.throws(() => {
      validatePlanSpec({
        slots: oneDay,
        needs: { john: 1 },
        meetings: [
          { id: 'prep', attendees: ['john'], countsTowardNeeds: false },
        ],
      });
    }, RangeError);
  });

  test('gives up the exact route, since an optional meeting may be dropped', () => {
    assert.equal(
      planIsExactlySolvable({
        slots: oneDay,
        needs: { john: 1 },
        meetings: [
          { id: 'prep', attendees: ['john'], countsTowardNeeds: false },
          { id: 'dinner-home', attendees: ['john'] },
        ],
      }),
      false,
    );
  });
});

describe('describePlan', () => {
  test('reports scheduled meetings in slot order and names the dropped ones', () => {
    const spec: MeetingPlanSpec = {
      slots,
      needs: { ana: 1 },
      meetings: [
        { id: 'late', attendees: ['ana'], allowedSlotIds: ['Tue#0'] },
        { id: 'early', attendees: ['ana'], allowedSlotIds: ['Mon#0'] },
      ],
    };

    // Schedule only "early"; "late" takes the unscheduled sentinel.
    const description = describePlan(spec, [slots.length, 0]);

    assert.deepEqual(
      description.scheduled.map((entry) => entry.meeting.id),
      ['early'],
    );
    assert.deepEqual(
      description.dropped.map((meeting) => meeting.id),
      ['late'],
    );
    assert.deepEqual(description.days, ['Mon']);
  });
});

/**
 * Duration, which is an encoding change rather than a rule.
 *
 * The alternative — declaring one meeting per slot and chaining them with
 * `consecutive` — was measured and abandoned: a chained block has no single
 * move that shifts it, so the search stopped finding feasible plans at all on
 * problems that plainly had one.
 */
describe('meetings that last more than one slot', () => {
  const day = createDailySlots(['mon'], 6);

  const blockSpec = (
    meetings: MeetingPlanSpec['meetings'],
    needs: MeetingPlanSpec['needs'],
    extra: Partial<MeetingPlanSpec> = {},
  ): MeetingPlanSpec => ({ slots: day, meetings, needs, ...extra });

  const placedBlocks = (spec: MeetingPlanSpec) => {
    const outcome = solvePlanRouted(spec, { seed: 5 });

    assert.equal(outcome.scheduled, true);

    return describePlan(spec, outcome.candidate ?? []).scheduled;
  };

  test('occupies every slot of its block, not only the first', () => {
    // A three-slot block and a one-slot meeting on a six-slot day: the short
    // one has to sit clear of all three, so only mon#3 onwards is left once the
    // block takes the front.
    const spec = blockSpec(
      [
        { id: 'long', attendees: ['ana'], durationSlots: 3 },
        { id: 'short', attendees: ['bo'] },
      ],
      { ana: 1, bo: 1 },
      { slotCapacity: 1 },
    );

    const scheduled = placedBlocks(spec);
    const long = scheduled.find((entry) => entry.meeting.id === 'long');
    const short = scheduled.find((entry) => entry.meeting.id === 'short');

    assert.ok(long && short);
    assert.equal(long.end.index - long.slot.index, 2);
    assert.ok(
      short.slot.index < long.slot.index || short.slot.index > long.end.index,
      `short at ${String(short.slot.index)} overlaps the block ${String(long.slot.index)}-${String(long.end.index)}`,
    );
  });

  test('keeps one attendee out of two overlapping blocks', () => {
    // Both belong to ana, and two three-slot blocks exactly fill the day, so
    // the only feasible arrangement is back to back.
    const spec = blockSpec(
      [
        { id: 'first', attendees: ['ana'], durationSlots: 3 },
        { id: 'second', attendees: ['ana'], durationSlots: 3 },
      ],
      { ana: 2 },
    );

    const scheduled = placedBlocks(spec);
    const starts = scheduled
      .map((entry) => entry.slot.index)
      .sort((left, right) => left - right);

    assert.deepEqual(starts, [0, 3]);
  });

  test('reports an interval, ending on the last slot it occupies', () => {
    const spec = blockSpec(
      [{ id: 'long', attendees: ['ana'], durationSlots: 4 }],
      { ana: 1 },
    );

    const [entry] = placedBlocks(spec);

    assert.equal(entry.end.index - entry.slot.index, 3);
    assert.equal(entry.slot.day, entry.end.day);
  });

  test('a meeting of one slot ends where it starts', () => {
    const spec = blockSpec([{ id: 'solo', attendees: ['ana'] }], { ana: 1 });
    const [entry] = placedBlocks(spec);

    assert.deepEqual(entry.end, entry.slot);
  });

  test('never runs past the end of its day', () => {
    // Two days of three slots. A three-slot block fits either day exactly, so
    // both legal starts are day openings and neither spills into the next day.
    const twoDays = createDailySlots(['mon', 'tue'], 3);
    const spec: MeetingPlanSpec = {
      slots: twoDays,
      needs: { ana: 1 },
      meetings: [{ id: 'long', attendees: ['ana'], durationSlots: 3 }],
    };

    const outcome = solvePlanRouted(spec, { seed: 5 });
    const [entry] = describePlan(spec, outcome.candidate ?? []).scheduled;

    assert.equal(entry.slot.day, entry.end.day);
    assert.equal(entry.slot.index % 3, 0);
  });

  test('needs its whole block allowed, not just its start', () => {
    // mon#2 is withheld, so a three-slot block may only start at mon#3.
    const spec = blockSpec(
      [
        {
          id: 'long',
          attendees: ['ana'],
          durationSlots: 3,
          allowedSlotIds: ['mon#0', 'mon#1', 'mon#3', 'mon#4', 'mon#5'],
        },
      ],
      { ana: 1 },
    );

    const [entry] = placedBlocks(spec);

    assert.equal(entry.slot.id, 'mon#3');
  });

  test('consecutive measures from the end of the block, not its start', () => {
    const spec = blockSpec(
      [
        { id: 'prep', attendees: ['john'], durationSlots: 2 },
        { id: 'dinner', attendees: ['john'] },
      ],
      { john: 2 },
      { rules: [{ kind: 'consecutive', first: 'prep', second: 'dinner' }] },
    );

    const scheduled = placedBlocks(spec);
    const prep = scheduled.find((entry) => entry.meeting.id === 'prep');
    const dinner = scheduled.find((entry) => entry.meeting.id === 'dinner');

    assert.ok(prep && dinner);
    assert.equal(dinner.slot.index - prep.end.index, 1);
  });

  test('rejects a duration no start on any day can hold', () => {
    assert.throws(
      () =>
        validatePlanSpec(
          blockSpec([{ id: 'long', attendees: ['ana'], durationSlots: 7 }], {
            ana: 1,
          }),
        ),
      RangeError,
    );
  });

  test('rejects a duration that is not a positive integer', () => {
    for (const durationSlots of [0, -1, 1.5]) {
      assert.throws(
        () =>
          validatePlanSpec(
            blockSpec([{ id: 'long', attendees: ['ana'], durationSlots }], {
              ana: 1,
            }),
          ),
        RangeError,
      );
    }
  });

  test('rejects an allowed set with no room for the block anywhere in it', () => {
    assert.throws(
      () =>
        validatePlanSpec(
          blockSpec(
            [
              {
                id: 'long',
                attendees: ['ana'],
                durationSlots: 3,
                allowedSlotIds: ['mon#0', 'mon#2', 'mon#4'],
              },
            ],
            { ana: 1 },
          ),
        ),
      RangeError,
    );
  });

  test('gives up the exact route, since an interval is not a matching', () => {
    assert.equal(
      planIsExactlySolvable(
        blockSpec([{ id: 'long', attendees: ['ana'], durationSlots: 2 }], {
          ana: 1,
        }),
      ),
      false,
    );

    assert.equal(
      planIsExactlySolvable(
        blockSpec([{ id: 'solo', attendees: ['ana'], durationSlots: 1 }], {
          ana: 1,
        }),
      ),
      true,
    );
  });
});

/**
 * The oracle the plan hands to local search.
 *
 * Measured on a seven-day grid at 91% occupancy, 27 meetings with durations of
 * two to six slots: the directed move found a feasible plan on every seed, and
 * the same problem with the oracle removed found none on any of them, stopping
 * one hard violation short each time. That is the failure the README already
 * warns about — a repair needing a relocation no random move happens to try.
 */
describe('local search aims at meetings that collide', () => {
  const day = createDailySlots(['mon'], 6);
  const rng = createRng(31);

  const moved = (
    spec: MeetingPlanSpec,
    candidate: number[],
    draws = 200,
  ): Set<number> => {
    const { encoding } = createPlanProblem(spec);
    const touched = new Set<number>();

    for (let draw = 0; draw < draws; draw += 1) {
      encoding.neighbour?.(candidate, rng).forEach((value, position) => {
        if (value !== candidate[position]) {
          touched.add(position);
        }
      });
    }

    return touched;
  };

  test('redraws a clashing block and leaves the settled ones alone', () => {
    const spec: MeetingPlanSpec = {
      slots: day,
      needs: { ana: 2, bo: 1 },
      meetings: [
        { id: 'ana-1', attendees: ['ana'], durationSlots: 2 },
        { id: 'ana-2', attendees: ['ana'], durationSlots: 2 },
        { id: 'bo-1', attendees: ['bo'], durationSlots: 2 },
      ],
    };

    // ana-1 and ana-2 both start at mon#0; bo-1 sits clear at mon#4.
    assert.deepEqual([...moved(spec, [0, 0, 4])].sort(), [0, 1]);
  });

  test('names a block that overlaps another only part way', () => {
    const spec: MeetingPlanSpec = {
      slots: day,
      needs: { ana: 2 },
      meetings: [
        { id: 'long', attendees: ['ana'], durationSlots: 4 },
        { id: 'short', attendees: ['ana'] },
      ],
    };

    // long covers mon#0..mon#3 and short sits at mon#3, inside its tail.
    assert.deepEqual([...moved(spec, [0, 3])].sort(), [0, 1]);
  });

  test('a slot with room for both is not a collision', () => {
    // Capacity 2, different attendees: sharing the slot is allowed, so there is
    // nothing to repair and the move falls back to an ordinary mutation. The
    // third meeting is the tell — a repair would never touch it, a random move
    // reaches it like any other position.
    const spec: MeetingPlanSpec = {
      slots: day,
      needs: { ana: 1, bo: 1, cai: 1 },
      meetings: [
        { id: 'ana-1', attendees: ['ana'], durationSlots: 2 },
        { id: 'bo-1', attendees: ['bo'], durationSlots: 2 },
        { id: 'cai-1', attendees: ['cai'], durationSlots: 2 },
      ],
      slotCapacity: 2,
    };

    assert.deepEqual([...moved(spec, [0, 0, 4])].sort(), [0, 1, 2]);
  });

  test('shared attendees collide even when the slot has room', () => {
    const spec: MeetingPlanSpec = {
      slots: day,
      needs: { ana: 2, bo: 1 },
      meetings: [
        { id: 'ana-1', attendees: ['ana'], durationSlots: 2 },
        { id: 'ana-2', attendees: ['ana'], durationSlots: 2 },
        { id: 'bo-1', attendees: ['bo'], durationSlots: 2 },
      ],
      slotCapacity: 3,
    };

    // All three start at mon#0. Capacity allows it; ana being in two places
    // does not, so only her pair is named.
    assert.deepEqual([...moved(spec, [0, 0, 0])].sort(), [0, 1]);
  });

  test('an unscheduled meeting collides with nothing', () => {
    const spec: MeetingPlanSpec = {
      slots: day,
      needs: { ana: 1, bo: 1 },
      meetings: [
        { id: 'ana-1', attendees: ['ana'], durationSlots: 2 },
        { id: 'ana-2', attendees: ['ana'], durationSlots: 2 },
        { id: 'bo-1', attendees: ['bo'], durationSlots: 2 },
      ],
    };

    // ana-2 takes the unscheduled sentinel. It occupies nothing, so it cannot
    // clash with ana-1 sitting at mon#0, and the whole candidate is clean —
    // which shows as bo-1 moving too, since only a fallback reaches it.
    assert.deepEqual([...moved(spec, [0, day.length, 4])].sort(), [0, 1, 2]);
  });
});
