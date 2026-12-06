import type { Rng } from "./rng";

// Samples a goal count from a Poisson distribution with mean `lambda`
// (Knuth's method; fine for football-sized lambdas of 0-5).
export function samplePoisson(rng: Rng, lambda: number): number {
  if (lambda <= 0) return 0;
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = rng();
  while (p > limit) {
    k++;
    p *= rng();
  }
  return k;
}

// Inverse CDF: the smallest k with P(X <= k) >= u, for u in [0, 1).
// Used with a "squeezed" u to get low-variance scorelines (see GAME_TUNING.luck).
export function poissonQuantile(lambda: number, u: number): number {
  if (lambda <= 0) return 0;
  let k = 0;
  let p = Math.exp(-lambda);
  let cdf = p;
  while (u > cdf && k < 30) {
    k++;
    p *= lambda / k;
    cdf += p;
  }
  return k;
}
