import type { Encoding, Rng } from './types.ts';

/**
 * An assignment candidate: one integer choice per slot-taking item.
 *
 * `assignment[i]` is the value chosen for item `i`, drawn from `[0, domainSizes[i])`.
 * This covers any "pick one option per thing" problem — meeting scheduling,
 * shift rostering, bin packing by index — which is most of what a constraint
 * solver gets pointed at.
 */
export type Assignment = readonly number[];

export interface AssignmentEncodingOptions {
  /** Number of choices available to each item, positionally. */
  readonly domainSizes: readonly number[];
  /**
   * Values each item is allowed to take. When omitted, an item may take any
   * value in its full domain. Used to seed the search inside the feasible
   * region rather than making it discover feasibility by luck.
   */
  readonly allowedValues?: readonly (readonly number[] | undefined)[];
  /** Expected number of mutated positions per mutation. Default 1. */
  readonly mutationStrength?: number;
  /**
   * Positions currently implicated in something broken, for local search to aim
   * at. Omit it and local search keeps its generic behaviour.
   *
   * The encoding cannot work this out — it knows the shape of a candidate and
   * nothing about what makes one wrong — so the caller supplies it. Which
   * positions count is deliberately loose: return the ones a repair would have
   * to touch. Two items sharing a slot, two boxes over a bin's capacity, a shift
   * nobody can staff.
   *
   * The payoff is the difference between a lottery and a repair. A random move
   * on a candidate with three faults among two hundred positions is wasted
   * ninety-eight times in a hundred, and hill climbing keeps only strict
   * improvements, so those steps buy nothing at all.
   *
   * Order does not matter and duplicates are harmless: one position is drawn at
   * random, so repeating an item only weights it. Returning nothing means
   * nothing is broken, and the move falls back to an ordinary mutation.
   */
  readonly conflicts?: (candidate: Assignment) => readonly number[];
}

const valuesFor = (
  index: number,
  options: AssignmentEncodingOptions,
): readonly number[] | undefined => options.allowedValues?.[index];

const drawValue = (
  index: number,
  options: AssignmentEncodingOptions,
  rng: Rng,
): number => {
  const allowed = valuesFor(index, options);
  if (allowed && allowed.length > 0) {
    return rng.pick(allowed);
  }
  return rng.int(options.domainSizes[index]);
};

/**
 * Encoding for fixed-length integer assignments.
 *
 * - `create` draws each position independently.
 * - `mutate` re-draws a small number of positions, so a child stays close to its
 *   parent; large jumps are what crossover is for.
 * - `crossover` is uniform — each position comes from either parent with equal
 *   probability. Uniform beats single-point here because positions are
 *   independent, so there is no locality for a cut point to preserve.
 */
export const createAssignmentEncoding = (
  options: AssignmentEncodingOptions,
): Encoding<Assignment> => {
  const { domainSizes } = options;

  if (domainSizes.length === 0) {
    throw new RangeError('An assignment encoding needs at least one position');
  }

  domainSizes.forEach((size, index) => {
    if (!Number.isInteger(size) || size <= 0) {
      throw new RangeError(
        `domainSizes[${String(index)}] must be a positive integer, received ${String(size)}`,
      );
    }
  });

  const mutationStrength = options.mutationStrength ?? 1;
  const { conflicts } = options;

  const mutate = (candidate: Assignment, rng: Rng): Assignment => {
    const mutated = [...candidate];
    // At least one position always changes, so mutate() is never a no-op.
    const positions = Math.max(1, Math.round(mutationStrength));

    for (let step = 0; step < positions; step += 1) {
      const index = rng.int(domainSizes.length);
      mutated[index] = drawValue(index, options, rng);
    }

    return mutated;
  };

  /**
   * Redraw one position that the caller says is in trouble.
   *
   * One position, not several: local search keeps a step only when it strictly
   * improves, and moving two things at once means a repair can be masked by the
   * damage done elsewhere. Repeated single moves reach the same place, one
   * accepted improvement at a time.
   */
  const repair = (candidate: Assignment, rng: Rng): Assignment => {
    const broken = conflicts?.(candidate) ?? [];

    if (broken.length === 0) {
      return mutate(candidate, rng);
    }

    const index = rng.pick(broken);
    const repaired = [...candidate];
    repaired[index] = drawValue(index, options, rng);

    return repaired;
  };

  return {
    create: (rng) =>
      domainSizes.map((_size, index) => drawValue(index, options, rng)),

    mutate,

    crossover: (first, second, rng) =>
      domainSizes.map((_size, index) =>
        rng.next() < 0.5 ? first[index] : second[index],
      ),

    // Left undefined without a conflict oracle, so the solver falls back to
    // `mutate` rather than paying for a call that can only answer "no idea".
    ...(conflicts && { neighbour: repair }),
  };
};
