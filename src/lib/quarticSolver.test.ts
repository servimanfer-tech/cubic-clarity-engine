import { describe, it, expect } from "vitest";
import { solveQuartic } from "./quarticSolver";

type C = { re: number; im: number };
const evalQ = (co: number[], z: C) => {
  let re = 0, im = 0;
  for (const a of co) {
    const nr = re * z.re - im * z.im + a;
    im = re * z.im + im * z.re;
    re = nr;
  }
  return Math.hypot(re, im);
};
const sortRe = (r: C[]) => r.map((z) => z.re).sort((a, b) => a - b);

describe("solveQuartic (Ramón 2006 method + Fernández Molina resolvent)", () => {
  it("finds 1, 2, 3, 4", () => {
    const r = solveQuartic(1, -10, 35, -50, 24);
    sortRe(r.roots).forEach((x, i) => expect(x).toBeCloseTo(i + 1, 10));
    r.roots.forEach((z) => expect(z.im).toBe(0));
  });

  it("x⁴ − 1 and x⁴ + 1", () => {
    for (const E of [-1, 1]) {
      const r = solveQuartic(1, 0, 0, 0, E);
      r.roots.forEach((z) => {
        expect(evalQ([1, 0, 0, 0, E], z)).toBeLessThan(1e-12);
        expect(Math.hypot(z.re, z.im)).toBeCloseTo(1, 12);
      });
    }
  });

  it("repeated root (x − 1)⁴", () => {
    const r = solveQuartic(1, -4, 6, -4, 1);
    r.roots.forEach((z) => expect(Math.hypot(z.re - 1, z.im)).toBeLessThan(1e-3));
  });

  it("non-monic input", () => {
    const r = solveQuartic(2, -20, 70, -100, 48);
    sortRe(r.roots).forEach((x, i) => expect(x).toBeCloseTo(i + 1, 10));
  });

  it("L satisfies the resolvent and factors multiply back", () => {
    const r = solveQuartic(1, 3, -5, 7, -2);
    const [a, b, c, d] = r.resolventCoeffs;
    const L = r.L;
    expect(Math.abs(((a * L + b) * L + c) * L + d)).toBeLessThan(1e-8);
    const [[p1, q1], [p2, q2]] = r.factors;
    expect(p1 + p2).toBeCloseTo(3, 9);
    expect(q1 * q2).toBeCloseTo(-2, 9);
  });

  it("rejects A = 0", () => {
    expect(() => solveQuartic(0, 1, 1, 1, 1)).toThrow();
  });

  it("2000 random quartics: small residuals", () => {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31) * 20 - 10;
    let bad = 0;
    for (let k = 0; k < 2000; k++) {
      const co = [rnd() || 1, rnd(), rnd(), rnd(), rnd()];
      const r = solveQuartic(co[0], co[1], co[2], co[3], co[4]);
      const mono = co.map((x) => x / co[0]);
      for (const z of r.roots) {
        const scale = 1 + mono.reduce((s, a, i) => s + Math.abs(a) * Math.hypot(z.re, z.im) ** (4 - i), 0);
        if (evalQ(mono, z) / scale > 1e-10) bad++;
      }
    }
    expect(bad).toBe(0);
  });
});

describe("zero roots and extreme scales", () => {
  it("x⁴ + 1e-12 has four roots of modulus 1e-3", () => {
    for (const e of [1e-12, 1e-20, 1e20]) {
      solveQuartic(1, 0, 0, 0, e).roots.forEach((z) =>
        expect(Math.abs(Math.hypot(z.re, z.im) - e ** 0.25)).toBeLessThan(1e-9 * e ** 0.25));
    }
  });

  it("2000 random quartics at scales 1e-12…1e12", () => {
    let seed = 99;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    let bad = 0;
    for (let k = 0; k < 2000; k++) {
      const s = 10 ** (rnd() * 24 - 12);
      const co = [0, 1, 2, 3, 4].map((i) => (rnd() * 2 - 1) * s ** i);
      if (co[0] === 0) co[0] = 1;
      const roots = solveQuartic(co[0], co[1], co[2], co[3], co[4]).roots;
      const R = Math.max(...roots.map((z) => Math.hypot(z.re, z.im))) || 1;
      const scale = co.reduce((acc, a, i) => acc + Math.abs(a) * R ** (4 - i), 0);
      for (const z of roots) if (evalQ(co, z) > 1e-9 * scale) bad++;
    }
    expect(bad).toBe(0);
  });
});
