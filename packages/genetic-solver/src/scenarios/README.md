# Meeting scheduling

Two scheduling models built on the solver in this package, and an honest account of what they can
and cannot express. If you are trying to decide whether this will handle your problem, the
[What it cannot do](#what-it-cannot-do) section is the one to read.

For the solver itself — options, the exact route, how to write your own scenario — see the
[package README](../../README.md).

## The two models

| File | Unit | Use it when |
| --- | --- | --- |
| `meeting-scheduling.ts` | one person | Everyone needs exactly one slot of their own, nothing else. Solvable *exactly*, with a proof either way. |
| `meeting-plan.ts` | one declared meeting | Anything harder: attendee sets, several meetings per person, meetings that may not happen, rules relating meetings, durations. |

`meeting-request.ts` sits in front of both. It takes JSON, works out which model the input describes,
compiles selectors into slot lists, and routes to the right solver. The CLI and the web page both go
through it, so neither owns any scheduling logic.

## Quick start

```sh
node packages/genetic-solver/src/cli.ts plan.json
```

A plan that exercises most of what the model offers:

```json
{
  "days": ["mon", "tue", "wed"],
  "slotsPerDay": 16,
  "needs": { "ana": 2, "bo": 1 },
  "slotCapacity": 1,
  "meetings": [
    { "id": "ana-lunch", "attendees": ["ana"], "durationSlots": 3 },
    { "id": "ana-catchup", "attendees": ["ana"], "allowedDays": ["wed"] },
    { "id": "joint", "attendees": ["ana", "bo"], "allowedSlotOfDay": [8] },
    { "id": "prep", "attendees": ["bo"], "countsTowardNeeds": false }
  ],
  "availability": [{ "kind": "busy", "person": "bo", "days": ["mon"] }],
  "rules": [
    { "kind": "spacing", "person": "ana", "minDays": 1 },
    { "kind": "together", "meetings": ["prep", "joint"] },
    { "kind": "consecutive", "first": "prep", "second": "joint" },
    { "kind": "prefer", "person": "ana", "days": ["mon"], "weight": 2 }
  ]
}
```

It prints the plan, an interval per meeting, and what the preferences cost:

```
Scheduled 3 meetings across 2 days via genetic.

  ana      mon#7 -> mon#9
  bo       tue#7
  ana, bo  tue#8

Not scheduled: ana-catchup

Preference cost: 2.0000
```

Worth reading that output closely, because three things in it are the model working rather than
failing. `ana-catchup` was **dropped**: ana needed two meetings, the lunch and the joint one are two,
and a third was never required — that is optionality, not an error. `prep` and `joint` landed
back to back on Tuesday because `together` made them all-or-nothing and `consecutive` ordered them,
while `bo` being busy on Monday pushed the pair off it. And the cost of 2 is exactly one of ana's
meetings sitting outside her preferred Monday, which is a preference bending rather than breaking.

## What it can do

### Shape of a plan

- **Attendee sets.** A meeting names everyone required at it, not just one person.
- **Several meetings per person.** `needs` says how many each person must end up with.
- **Meetings that may not happen.** Every meeting carries an "unscheduled" option, so alternatives
  can compete: declare a solo meeting and a joint one, require one meeting, discourage the joint one,
  and the search takes the solo unless it cannot be placed.
- **Duration.** `durationSlots` makes a meeting occupy a contiguous block. A three-hour lunch is one
  meeting, not six chained together.
- **Occupancy without obligation.** `countsTowardNeeds: false` takes a person's time without counting
  as one of their meetings — cooking the dinner, travelling to the appointment.
- **Slot capacity.** `slotCapacity` above 1 lets a slot hold several meetings, as long as they do not
  share a person.

### Saying when something may happen

Availability is stated as rules and compiled into per-meeting slot lists, so nobody writes out a
complement by hand:

```json
"availability": [
  { "kind": "busy", "person": "sally", "days": ["tue"] },
  { "kind": "busy", "person": "paul", "days": ["wed"], "slotOfDay": [1] },
  { "kind": "free", "person": "bo", "days": ["mon", "fri"] }
]
```

Selectors within one rule are ANDed, `busy` beats `free` on overlap so order never matters, and a
meeting can carry the same selectors under its own names (`allowedDays`, `allowedSlotOfDay`,
`allowedSlotIds`) for a limit that belongs to the meeting rather than to a person.

### Rules

Eight, and that is the complete list:

| Rule | Hard or soft | What it says |
| --- | --- | --- |
| `spacing` | hard | One person's meetings are at least `minDays` apart. |
| `not-same-day` | hard | These people never share a day. |
| `together` | hard | These meetings all happen or none does. |
| `consecutive` | hard | `second` starts exactly `gap` slots after `first` ends, same day. |
| `avoid` | soft | Use this meeting only if the alternatives do not work out. |
| `prefer` | soft | Keep one person's meetings in these slots when the plan can afford it. |
| `compact-days` | soft | Pull the plan onto fewer days. |
| `earliness` | soft | Prefer earlier slots. |

### Knowing whether to believe the answer

This matters more than it sounds. A search that finds nothing looks exactly like an impossibility
unless something tells you which it was, so every outcome carries a `certainty`:

- `proof` — the exact solver settled it. A returned plan is valid by construction; a failure names
  the group that cannot fit and means **no plan exists**.
- `not-found` — the search gave up. It says nothing about whether a plan exists.

`planIsExactlySolvable` decides the route, and it is not a caller preference — it is a property of
the plan. The exact route survives only when every meeting has one attendee, capacity is 1, every
meeting counts towards `needs`, the counts match exactly, no hard rule relates two meetings, and no
duration exceeds one slot. Soft rules are fine; they do not affect feasibility.

In practice **anything with a duration loses the proof**, because matching pairs one meeting with one
slot and a block is interval scheduling — a different problem. The search still finds those plans.
It just cannot certify that a failure means impossible.

## What it cannot do

Every item here has been hit by a real scenario. None is hypothetical.

### Counting

- **No count ranges.** `needs` is exact equality over the whole horizon. "Two to three times a week"
  and "four to seven times" are unsayable; you pick a number and live with it.
- **No windowed counts.** "At most one a day", "at least one a meal" have no expression.
- **No history.** Pinning a past meeting works — give it a single allowed slot — but the counts must
  be decremented by hand. There is no "four of these, two already done".

### Composing and relating

- **No composition.** One meeting cannot discharge two obligations. "Lunch, which may include the
  shopping" becomes one declared variant per combination, chosen by a human. Attendee sets cover part
  of this and tags, which would cover the rest, do not exist.
- **No ordering against a set.** `consecutive` relates two *named* meetings. "The prep goes before
  every visit that day" cannot be said.
- **No maximum separation, and no precedence without adjacency.** `spacing` is a minimum in days;
  `consecutive` is an exact gap. "After, but no more than three days later" is neither.
- **`together` is biconditional.** It makes a set all-or-nothing, so an *optional* follow-up modelled
  with it becomes compulsory. There is no one-way implication.
- **No recurrence.** "Every day" is expanded by hand, one declared meeting per occurrence.

### Time and load

- **The library has no idea what a clock is.** Slots are abstract — an id, a day label, an ordering.
  There are no minutes, no named windows, no "must span dinner", no forbidden bands, and no day
  origin other than the one implied by how you cut the grid. All of that has to be computed by the
  caller into allowed slot lists.
- **No per-day load.** Nothing says "at most eight hours a day" or "keep Thursday free".
  `compact-days` exists and pulls the *opposite* way, and it is global rather than per day.
- **A block never crosses a day boundary.** If a real evening runs past midnight, cut the grid so the
  day starts at 05:00 rather than expecting the block to straddle.

### Wanting things

- **The objective only ever punishes.** A soft constraint returns a violation `>= 0` times a weight
  `>= 0`, and a negative weight is rejected on purpose, so "this would be good" has to be written as
  a penalty on its complement. That is exact for a fixed set of meetings but awkward, and it cannot
  express **diminishing returns** — a reward that decays when you see the same people too close
  together is a function of the whole *set* of placements, and nothing in this model decomposes that
  way.

### Two gotchas that will bite

- **`allowedSlotIds` means occupy, not start in.** Every slot of a block must be in the set. This is
  what makes availability mean anything for a long meeting, but it means `allowedSlotOfDay: [0]` on a
  four-slot meeting is an error rather than "may start at slot 0".
- **`prefer` looks at the start slot only.** A long block is judged by where it begins, not by whether
  the whole of it lands in the preferred window.

### Not tested

**Duration has never been exercised alongside `needs` pressure, `avoid`, `together`, or competing
alternatives.** The prototype that proved the duration encoding dropped all of that machinery —
every activity was required and happened exactly once. The combination is the known risk.

## The web page, and what it actually is

There is a route at `packages/main/src/app/meeting-scheduler/` — two files, about 260 lines. It is a
**JSON scratchpad**, and it is worth being precise about that because the name promises more.

What it does: a textarea holding a spec, a Solve button, four buttons that load worked examples
(roster, plan, availability, preference), and a rendered result. It calls the same `solveRequest`
this directory exports, so there is no second copy of any scheduling logic, and it gets the part that
matters most right — a proof and a failed search are worded differently, and an exact failure shows
the bottleneck.

What it is not:

- **It runs the solver in the browser, on the main thread, synchronously.** No worker, no server. It
  uses `defaultRunOptions`, which is about 2.4M evaluations. That is fine for the examples, which are
  three slots a day and a handful of people. Point it at a real fortnight and the tab freezes for as
  long as the solve takes — see the costs below.
- **No day grouping and no clock times.** Output is a flat list of `attendees → slot id`, which is
  unreadable past roughly fifteen entries.
- **No group tally, no history, no pinning, no diff against a previous plan.** The only editing is
  retyping the JSON.

> [!WARNING]
> **The page does not show how long a meeting is.** It renders the start slot only, so a block
> occupying five slots looks identical to a one-slot meeting. The CLI was updated to print
> `mon#3 -> mon#5` when duration landed; this was missed. It is a one-line change to render
> `entry.end` the same way, and until it is made the page actively misleads about any plan using
> `durationSlots`.

The route's `metadata.description` is also stale — it still describes only the one-person roster
model, from before the plan model existed.

Where this is going is not "more of the same page". The conclusion from driving a real calendar was
that planning is a loop — solve, read, correct, pin, re-solve — and that the page should **check** a
plan rather than replace it. That needs `Constraint.explain`, so a rule can name its offenders
instead of returning a bare number. Nothing in this directory offers that yet.

## What a solve costs

Per evaluation, 14-day grid at 70% occupancy:

| Meetings | Per evaluation |
| --- | --- |
| 10 | 2.3µs |
| 43 | 8.4µs |
| 84 | 16.1µs |
| 168 | 33.8µs |

Rules are close to free, around 0.5µs each. The total is set by your budget —
`populationSize × maxGenerations × localSearchSteps`, about 2.4M evaluations on the defaults in
`defaultPlanOptions`. A plan with no soft rules usually reaches zero and stops early; a plan with
preferences keeps finding small improvements and runs to the cap. **If a solve takes longer than you
want, lower the budget before optimising anything**, and read `stopReason` to see which limit you hit.

## Files

| File | Responsibility |
| --- | --- |
| `meeting-scheduling.ts` | One slot per person. The exact model, plus `createDailySlots`. |
| `meeting-plan.ts` | The general model: meetings, rules, duration, and the constraints. |
| `meeting-request.ts` | JSON in, plan out. Selector compilation, availability, routing. |
| `*.test.ts` | Behaviour, including the scenarios that motivated each rule. |

Two front ends consume those, and neither holds scheduling logic of its own:
`packages/genetic-solver/src/cli.ts` and `packages/main/src/app/meeting-scheduler/`.

### If you change the constraints

They are written for speed in a way that is easy to undo by accident. Index everything at
construction, walk the candidate directly, and do not build a `Map` or touch a string inside a
per-candidate loop — `placements()` is convenient and explicitly not for constraints. Two specific
traps, both nearly introduced during the last pass:

- `spacing` counts repeated days **on purpose**: two meetings on one day are a gap of zero and are
  charged. Deduplicating looks like a tidy-up and silently makes same-day pairs free.
- `earliness` divides each term rather than the sum. Same number in arithmetic, not in floating
  point, and the result feeds a comparison in selection.

Tests will not catch either. Compare against the previous implementation on random candidates.
