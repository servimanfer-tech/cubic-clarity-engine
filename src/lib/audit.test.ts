// Regression tests for the independent audit of 2026-12-05.
import { describe, expect, it } from "vitest";
import {
  classifyStability,
  isReal,
  maxRelRootDifference,
  solveCardano,
  solveFernandezMolina,
  solveNewton,
  type Complex,
} from "@/lib/cubicSolvers";
import { solveQuartic } from "@/lib/quarticSolver";
import { runPatelTejaValidation } from "@/lib/patelTejaBenchmark";
import ref from "@/lib/__fixtures__/mpmath_reference.json";

type Q3 = [number, number, number, number];
type Q4 = [number, number, number, number, number];
const toC = (r: number[][]): Complex[] => r.map(([re, im]) => ({ re, im }));
const realRoots = (rs: Complex[]) => rs.filter((z) => z.im === 0).map((z) => z.re).sort((a, b) => a - b);

describe("audit 1: a small root next to much larger ones", () => {
  it("x³ + 1e10x² + 1e20x − 1e20 → 0.9999999999", () => {
    const r = realRoots(solveFernandezMolina(1, 1e10, 1e20, -1e20).roots);
    expect(r).toHaveLength(1);
    expect(Math.abs(r[0] - 0.9999999999) / 0.9999999999).toBeLessThan(1e-14);
  });
  it("keeps the sign of a 1e−12 root", () => {
    const r = realRoots(solveFernandezMolina(1, 41720492453.14916, 1.1281785904126778e21, -1183280239.7557747).roots);
    expect(Math.abs(r[0] - 1.0488412471317517e-12) / 1.0488412471317517e-12).toBeLessThan(1e-13);
  });
  it("full precision on an ordinary cubic (3x³ − 9x² + 20x − 1)", () => {
    const r = realRoots(solveFernandezMolina(3, -9, 20, -1).roots);
    expect(Math.abs(r[0] - 0.05115761291277911) / 0.05115761291277911).toBeLessThan(1e-14);
  });
});

describe("audit 2: huge or tiny coefficients", () => {
  for (const f of [1e110, 1e-150, 1e-105, 1e300, 1e-300]) {
    it(`(x−1)(x−2)(x−3)·${f}`, () => {
      const r = realRoots(solveFernandezMolina(f, -6 * f, 11 * f, -6 * f).roots);
      expect(r).toHaveLength(3);
      [1, 2, 3].forEach((want, i) => expect(Math.abs(r[i] - want)).toBeLessThan(1e-13));
    });
  }
});

describe("audit 3 and 9: the comparator", () => {
  it("flags Cardano when it is wrong and FM is right", () => {
    const co: Q3 = [1, 2685300229.824737, 2.6078366627310805e21, 4920155518216.388];
    const fm = solveFernandezMolina(...co).roots;
    expect(realRoots(fm)[0]).toBeCloseTo(-1.8866808602436436e-09, 20);
    expect(maxRelRootDifference(solveCardano(...co).roots, fm)).toBeGreaterThan(1e-5);
  });
  it("does not blame an exact Newton", () => {
    const co: Q3 = [1, -4048.63851248159, -319999105.9825315, -2875.092266072126];
    expect(maxRelRootDifference(solveNewton(...co).roots, solveFernandezMolina(...co).roots)).toBeLessThan(1e-12);
  });
  it("pairs the roots correctly next to an exact zero root", () => {
    const co: Q3 = [1, -0.16827256408000263, -0.04156613549924989, 0];
    const fm = solveFernandezMolina(...co).roots;
    expect(maxRelRootDifference(solveNewton(...co).roots, fm)).toBeLessThan(1e-12);
    expect(maxRelRootDifference(solveCardano(...co).roots, fm)).toBeLessThan(1e-12);
  });
  it("agrees with a 60-digit reference on every fixture", () => {
    for (const c of ref.cubic) {
      const fm = solveFernandezMolina(...(c.co as Q3)).roots;
      const want = toC(c.ref);
      expect(maxRelRootDifference(fm, want), JSON.stringify(c.co)).toBeLessThan(1e-11);
      // The comparator's verdict for Cardano/Newton matches the reference's.
      for (const other of [solveCardano(...(c.co as Q3)).roots, solveNewton(...(c.co as Q3)).roots]) {
        const vsRef = maxRelRootDifference(other, want);
        const shown = maxRelRootDifference(other, fm);
        if (vsRef > 1e-4) expect(shown, JSON.stringify(c.co)).toBeGreaterThan(1e-5);
        if (vsRef < 1e-7) expect(shown, JSON.stringify(c.co)).toBeLessThan(1e-5);
      }
    }
  });
});

describe("audit 4 and 7: presets and labels", () => {
  it("the Buffer zone preset really uses the buffer branch", () => {
    const fm = solveFernandezMolina(1, 0, 0.1, 1);
    expect(fm.method).toContain("BUFFER");
    expect(classifyStability(1, 0, 0.1, 1).reason).toContain("|r|≈1");
  });
  it("Newton reports when it does not converge, with at most maxIter iterations", () => {
    const nw = solveNewton(1, 0, -3, 2.0001);
    expect(nw.converged).toBe(false);
    expect(nw.iterations).toBe(100);
    const fm = solveFernandezMolina(1, 0, -3, 2.0001).roots;
    expect(fm.filter((z) => z.im !== 0)).toHaveLength(2); // a complex pair, not three real roots
  });
  it("x³ − 8 is not a critical zone (closed form, Eq. 57)", () => {
    expect(classifyStability(1, 0, 0, -8).level).toBe("green");
  });
  it("roots 1 and 1 ± 2⁻²⁰ are not merged into a triple root", () => {
    const r = realRoots(solveFernandezMolina(1, -3, 3 - 2 ** -40, -(1 - 2 ** -40)).roots);
    expect(r).toHaveLength(3);
    expect(r[0]).toBeCloseTo(1 - 2 ** -20, 14);
    expect(r[2]).toBeCloseTo(1 + 2 ** -20, 14);
  });
  it("an exact double root stays exact: (3x+1)(x−1)²", () => {
    const r = realRoots(solveFernandezMolina(3, -5, 1, 1).roots);
    expect(r[0]).toBeCloseTo(-1 / 3, 15);
    expect(r.slice(1)).toEqual([1, 1]);
  });
});

describe("audit 5: Patel-Teja ρ with the paper's full coefficient", () => {
  it("reproduces the published ρ to 14 digits and V/Z to a 60-digit solve", () => {
    const rep = runPatelTejaValidation();
    const fm = (id: string) => rep.cases.find((c) => c.case.id === id)!.methods[0].picked;
    expect(Math.abs(fm("rho") - 0.9410637546022087) / 0.9410637546022087).toBeLessThan(1e-14);
    expect(Math.abs(fm("V") - 1.062627002211862) / 1.062627002211862).toBeLessThan(1e-14);
    expect(Math.abs(fm("Z") - 8.765491034121678e-10) / 8.765491034121678e-10).toBeLessThan(1e-12);
    expect(rep.overallPass).toBe(true);
  });
});

describe("audit 10: quartics", () => {
  it("a tiny complex pair stays complex: 1e−20 ± 1e−20 i", () => {
    const r = solveQuartic(1, -3, 2, -4e-20, 4e-40).roots;
    const small = r.filter((z) => Math.abs(z.re) < 1);
    expect(small).toHaveLength(2);
    for (const z of small) {
      expect(Math.abs(z.re - 1e-20)).toBeLessThan(1e-33);
      expect(Math.abs(Math.abs(z.im) - 1e-20)).toBeLessThan(1e-33);
    }
  });
  it("agrees with a 60-digit reference on every fixture", () => {
    for (const c of ref.quartic) {
      expect(maxRelRootDifference(solveQuartic(...(c.co as Q4)).roots, toC(c.ref)), JSON.stringify(c.co)).toBeLessThan(1e-11);
    }
  });
});

describe("re-verification: extreme ranges", () => {
  it("coefficients up to 1e300 give finite roots", () => {
    for (const co of [[1, 0, -1e200, 0], [1, 1e200, 1, 1], [1e300, 1, 1, 1], [1, -1e300, 1, -1], [1, 1e308, 1, 1]] as Q3[]) {
      const r = solveFernandezMolina(...co).roots;
      expect(r.every((z) => Number.isFinite(z.re) && Number.isFinite(z.im)), JSON.stringify(co)).toBe(true);
    }
    expect(realRoots(solveFernandezMolina(1, 0, -1e200, 0).roots)).toEqual([-1e100, 0, 1e100]);
  });
  it("roots hundreds of orders of magnitude apart", () => {
    for (const rs of [[1e-150, 1e-50, 1e100], [1e-150, 1e-50, 1e150], [1e-300, 1, 1e300]]) {
      const [a, b, c] = rs;
      const r = realRoots(solveFernandezMolina(1, -(a + b + c), a * b + a * c + b * c, -a * b * c).roots);
      rs.forEach((want, i) => expect(Math.abs(r[i] - want) / want, JSON.stringify(rs)).toBeLessThan(1e-12));
    }
  });
  it("a complex pair far below a huge root stays complex", () => {
    const small = solveFernandezMolina(1, 1e200, 1, 1).roots.filter((z) => Math.abs(z.re) < 1);
    expect(small.filter((z) => !isReal(z))).toHaveLength(2);
    expect(Math.abs(Math.abs(small[0].im) - 1e-100) / 1e-100).toBeLessThan(1e-12);
  });
  it("x⁴ − 1e−300: four roots of size 1e−75, no NaN", () => {
    const r = solveQuartic(1, 0, 0, 0, -1e-300).roots;
    for (const z of r) expect(Math.abs(Math.hypot(z.re, z.im) - 1e-75) / 1e-75).toBeLessThan(1e-12);
    expect(r.filter((z) => isReal(z))).toHaveLength(2);
  });
  it("isReal is relative", () => {
    expect(isReal({ re: 1e-20, im: 1e-20 })).toBe(false);
    expect(isReal({ re: 1e10, im: 1e-3 })).toBe(true);
  });
});
