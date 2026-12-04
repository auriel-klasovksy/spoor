import type { Rating } from './types.js';

/**
 * Evidence of success: the Wilson score lower bound (commitment in shared-knowledge).
 * A partial success counts as half a success.
 */
export function wilsonLowerBound(r: Rating, z = 1.96): number {
  const n = r.success + r.partial + r.failure;
  if (n === 0) return 0;
  const p = (r.success + 0.5 * r.partial) / n;
  const z2 = z * z;
  return (p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / (1 + z2 / n);
}

export function wilsonUpperBound(r: Rating, z = 1.96): number {
  const n = r.success + r.partial + r.failure;
  if (n === 0) return 1;
  const p = (r.success + 0.5 * r.partial) / n;
  const z2 = z * z;
  return (p + z2 / (2 * n) + z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / (1 + z2 / n);
}

export function addRatings(a: Rating, b: Rating): Rating {
  return { success: a.success + b.success, partial: a.partial + b.partial, failure: a.failure + b.failure };
}
