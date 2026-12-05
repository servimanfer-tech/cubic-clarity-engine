// Quartic (fourth-degree) solver built on the Fernández Molina cubic method.
//
// Modern version of Ramón A. Fernández Molina's QuickBASIC program
// "PROGRAMAS PARA POLINOMIOS DE 4TO GRADO" (2006). The quartic is split into
// two quadratics through an auxiliary (resolvent) cubic. In 2006 the program
// found the resolvent's root by a digit-by-digit sign search; here it is
// solved with solveFernandezMolina, i.e. the series of the 2022 paper.
// Same algorithm as fmcubic.solve_quartic (Python).
//
// Normalise to x⁴ + b x³ + c x² + d x + e = 0 and look for
//   (x² + p₁x + q₁)(x² + p₂x + q₂),  p₁+p₂ = b, q₁+q₂ = c − L, q₁q₂ = e, L = p₁p₂.
// Then (p₁−p₂)² = b² − 4L (program: Z6) and (q₁−q₂)² = (c−L)² − 4e (Z7), and
// p₁q₂ + p₂q₁ = d gives the resolvent of the program (lines 200–330):
//   L³ − 2c L² + (c² + bd − 4e) L + (d² + b²e − bcd) = 0.
// A real root with Z6 ≥ 0 and Z7 ≥ 0 always exists for real coefficients.
//
// Practical additions over the 2006 program: sign pairing chosen by the
// residual of p₁q₂ + p₂q₁ = d; p₂ = L/p₁ and q₂ = e/q₁ to avoid cancellation;
// up to two Newton steps per root, kept only if |f| drops.

import { type Complex, type SolveResult, solveFernandezMolina, isReal } from "./cubicSolvers";

export interface QuarticResult {
  roots: Complex[];
  resolvent: SolveResult;
  /** Resolvent coefficients [1, −2c, c²+bd−4e, d²+b²e−bcd]. */
  resolventCoeffs: [number, number, number, number];
  L: number;
  factors: [[number, number], [number, number]]; // [p, q] of x² + p x + q
}

type C = { re: number; im: number };
const cadd = (a: C, b: C): C => ({ re: a.re + b.re, im: a.im + b.im });
const cmul = (a: C, b: C): C => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const cdiv = (a: C, b: C): C => {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};
const cabs = (a: C) => Math.hypot(a.re, a.im);
const real = (x: number): C => ({ re: x, im: 0 });

function quadraticRoots(p: number, q: number): C[] {
  const disc = p * p - 4 * q;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    if (p === 0 && s === 0) return [real(0), real(0)];
    const big = -0.5 * (p + (p >= 0 ? s : -s));
    if (big === 0) return [real(0), real(0)];
    return [real(big), real(q / big)];
  }
  const s = Math.sqrt(-disc);
  return [{ re: -p / 2, im: s / 2 }, { re: -p / 2, im: -s / 2 }];
}

function polish(co: number[], z0: C, steps = 2): C {
  const [a, b, c, d, e] = co;
  const f = (x: C) => cadd(cmul(cadd(cmul(cadd(cmul(cadd(cmul(real(a), x), real(b)), x), real(c)), x), real(d)), x), real(e));
  const fp = (x: C) => cadd(cmul(cadd(cmul(cadd(cmul(real(4 * a), x), real(3 * b)), x), real(2 * c)), x), real(d));
  let z = z0;
  let fz = cabs(f(z));
  for (let i = 0; i < steps; i++) {
    const der = fp(z);
    if (cabs(der) === 0 || fz === 0) break;
    const step = cdiv(f(z), der);
    const nz = { re: z.re - step.re, im: z.im - step.im };
    const fn = cabs(f(nz));
    if (!(fn < fz)) break;
    z = nz;
    fz = fn;
  }
  return z;
}

function split(b: number, c: number, d: number, e: number, L: number) {
  const s = Math.sqrt(Math.max(b * b - 4 * L, 0));
  const t = Math.sqrt(Math.max((c - L) ** 2 - 4 * e, 0));
  let best: { err: number; f1: [number, number]; f2: [number, number] } | null = null;
  for (const sigma of [1, -1]) {
    const p1 = b !== 0 ? 0.5 * (b + Math.sign(b) * s) : 0.5 * s;
    const p2 = p1 !== 0 ? L / p1 : b - p1;
    const m = c - L;
    let q1 = 0.5 * (m + sigma * t);
    let q2 = 0.5 * (m - sigma * t);
    if (Math.abs(q1) >= Math.abs(q2) && q1 !== 0) q2 = e / q1;
    else if (q2 !== 0) q1 = e / q2;
    const err = Math.abs(p1 * q2 + p2 * q1 - d);
    if (!best || err < best.err) best = { err, f1: [p1, q1], f2: [p2, q2] };
  }
  return best!;
}

export function solveQuartic(
  A: number, B: number, C: number, D: number, E: number,
  options: { polish?: boolean } = {},
): QuarticResult {
  if (A === 0) throw new Error("A must be non-zero (quartic).");
  const b = B / A, c = C / A, d = D / A, e = E / A;
  const rc: [number, number, number, number] = [1, -2 * c, c * c + b * d - 4 * e, d * d + b * b * e - b * c * d];
  const resolvent = solveFernandezMolina(...rc);

  let cands = resolvent.roots
    .filter((r) => isReal(r, 1e-7 * Math.max(1, Math.abs(r.re))))
    .map((r) => r.re);
  if (cands.length === 0) {
    cands = [resolvent.roots.reduce((x, y) => (Math.abs(x.im) < Math.abs(y.im) ? x : y)).re];
  }

  let best: { key: [number, number]; L: number; f1: [number, number]; f2: [number, number] } | null = null;
  for (const L of cands) {
    const z6 = b * b - 4 * L;
    const z7 = (c - L) ** 2 - 4 * e;
    // Feasibility relative to each discriminant's own terms (no absolute floor).
    const neg6 = z6 < 0 ? -z6 / Math.max(b * b, 4 * Math.abs(L)) : 0;
    const neg7 = z7 < 0 ? -z7 / Math.max((c - L) ** 2, 4 * Math.abs(e)) : 0;
    const sp = split(b, c, d, e, L);
    const [[p1, q1], [p2, q2]] = [sp.f1, sp.f2];
    // Rebuild x⁴+bx³+cx²+dx+e from the factors and compare term by term.
    const rebuilt: [number, number, number][] = [
      [p1 + p2, b, Math.abs(p1) + Math.abs(p2)],
      [q1 + q2 + p1 * p2, c, Math.abs(q1) + Math.abs(q2) + Math.abs(p1 * p2)],
      [p1 * q2 + p2 * q1, d, Math.abs(p1 * q2) + Math.abs(p2 * q1)],
      [q1 * q2, e, Math.abs(q1 * q2)],
    ];
    const err = Math.max(...rebuilt.map(([got, want, mag]) => {
      const m = Math.max(Math.abs(want), mag);
      return m > 0 ? Math.abs(got - want) / m : 0;
    }));
    const key: [number, number] = [Math.max(neg6, neg7) > 1e-9 ? 1 : 0, err];
    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && key[1] < best.key[1])) {
      best = { key, L, f1: sp.f1, f2: sp.f2 };
    }
  }
  const { L, f1, f2 } = best!;
  const raw = [...quadraticRoots(f1[0], f1[1]), ...quadraticRoots(f2[0], f2[1])];
  const co = [1, b, c, d, e];
  const roots = raw.map((z) => {
    const w = options.polish === false ? z : polish(co, z);
    const im = Math.abs(w.im) > 1e-14 * Math.max(1, cabs(w)) ? w.im : 0;
    return { re: w.re, im };
  });
  return { roots, resolvent, resolventCoeffs: rc, L, factors: [f1, f2] };
}
