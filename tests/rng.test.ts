import { describe, expect, it } from "vitest";
import { createRng, hashSeed, randInt } from "@/lib/engine/rng";
import { samplePoisson } from "@/lib/engine/poisson";

describe("createRng", () => {
  it("gives the same sequence for the same seed", () => {
    const a = createRng("daily-2026-12-06");
    const b = createRng("daily-2026-12-06");
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });

  it("gives different sequences for different seeds", () => {
    const a = createRng("seed-a");
    const b = createRng("seed-b");
    const sa = Array.from({ length: 5 }, a);
    const sb = Array.from({ length: 5 }, b);
    expect(sa).not.toEqual(sb);
  });

  it("stays in [0, 1)", () => {
    const r = createRng(42);
    for (let i = 0; i < 10_000; i++) {
      const x = r();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it("hashSeed is stable", () => {
    expect(hashSeed("abc")).toBe(hashSeed("abc"));
  });

  it("randInt covers the full inclusive range", () => {
    const r = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) seen.add(randInt(r, 1, 6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("samplePoisson", () => {
  it("has a mean close to lambda", () => {
    const r = createRng("poisson");
    const n = 20_000;
    let total = 0;
    for (let i = 0; i < n; i++) total += samplePoisson(r, 1.4);
    expect(total / n).toBeGreaterThan(1.35);
    expect(total / n).toBeLessThan(1.45);
  });

  it("returns 0 for lambda <= 0", () => {
    expect(samplePoisson(createRng(1), 0)).toBe(0);
  });
});
