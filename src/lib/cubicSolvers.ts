import { polishRoots } from "./polish";
// Cubic equation solvers — Fernández Molina (series), Cardano, Newton-Raphson
// Educational/demo implementation: functional consistency over absolute precision.

export type Complex = { re: number; im: number };

// Significant digits, not fixed decimals: a root of 1.6e-6 must not print as 0.000002.
const fmtNum = (x: number, digits: number): string => {
  const a = Math.abs(x);
  if (a === 0) return "0";
  if (a >= 1e-3 && a < 1e7) return String(Number(x.toPrecision(digits)));
  return x.toExponential(digits - 1);
};

export const fmtC = (c: Complex, digits = 12): string => {
  const scale = Math.max(Math.abs(c.re), Math.abs(c.im));
  const im = Math.abs(c.im) <= 1e-10 * scale ? 0 : c.im;
  if (im === 0) return fmtNum(c.re, digits);
  return `${fmtNum(c.re, digits)} ${im >= 0 ? "+" : "-"} ${fmtNum(Math.abs(im), digits)}i`;
};

// Relative test, so 1e−20 ± 1e−20i is complex and 1e10 ± 1e−3i is real.
export function isReal(c: Complex, tol = 1e-8): boolean {
  return Math.abs(c.im) <= tol * Math.abs(c.re);
}

export interface SolveResult {
  method: string;
  roots: Complex[];
  iterations: number;          // terms (series) or iterations (Newton)
  convergenceTrace: number[];  // approximation of x1 per step
  notes?: string;
  converged?: boolean;         // false when an iteration hit its limit
}

const cbrt = (x: number) => Math.cbrt(x);

// Depress general cubic Ax^3+Bx^2+Cx+D -> y^3+py+q=0 with x = y - B/(3A).
// Computed from the monic coefficients b = B/A, c = C/A, d = D/A (same values,
// but A³ and A⁴ are never formed, so 1e110·x³ … does not overflow).
export function depress(A: number, B: number, C: number, D: number) {
  const b = B / A, c = C / A, d = D / A;
  const p = c - (b * b) / 3;
  const q = (2 * b * b * b) / 27 - (b * c) / 3 + d;
  const delta = (q * q) / 4 + (p * p * p) / 27;
  const shift = b / 3;
  return { p, q, delta, shift };
}

export function getStableCubicMetrics(A: number, B: number, C: number, D: number) {
  const { p, q } = depress(A, B, C, D);
  const b = B / A, c = C / A, d = D / A;
  // Discriminant of the monic cubic (= discriminant of Ax³+… divided by A⁴).
  const discriminant = b * b * c * c - 4 * c ** 3 - 4 * b ** 3 * d - 27 * d * d + 18 * b * c * d;
  const delta = -discriminant / 108;
  const ratio = (q * q) / (4 * delta);
  return { p, q, delta, ratio, discriminant };
}

// ---------- Cardano ----------
export function solveCardano(A: number, B: number, C: number, D: number): SolveResult {
  const { p, q, delta, shift } = depress(A, B, C, D);
  const trace: number[] = [];
  const roots: Complex[] = [];

  if (delta > 0) {
    const sq = Math.sqrt(delta);
    const u = cbrt(-q / 2 + sq);
    const v = cbrt(-q / 2 - sq);
    const y1 = u + v;
    const reY = -(u + v) / 2;
    const imY = (Math.sqrt(3) / 2) * (u - v);
    roots.push({ re: y1 - shift, im: 0 });
    roots.push({ re: reY - shift, im: imY });
    roots.push({ re: reY - shift, im: -imY });
    trace.push(y1 - shift);
  } else if (Math.abs(delta) < 1e-14) {
    const u = cbrt(-q / 2);
    roots.push({ re: 2 * u - shift, im: 0 });
    roots.push({ re: -u - shift, im: 0 });
    roots.push({ re: -u - shift, im: 0 });
    trace.push(2 * u - shift);
  } else {
    // 3 real roots — trigonometric form
    const r = Math.sqrt(-(p ** 3) / 27);
    const phi = Math.acos(Math.max(-1, Math.min(1, -q / (2 * r))));
    const m = 2 * Math.cbrt(r);
    for (let k = 0; k < 3; k++) {
      const y = m * Math.cos((phi + 2 * Math.PI * k) / 3);
      roots.push({ re: y - shift, im: 0 });
    }
    trace.push(roots[0].re);
  }

  return { method: "Cardano", roots, iterations: 1, convergenceTrace: trace };
}

// ---------- Newton-Raphson (finds one real root, deflates) ----------
export function solveNewton(
  A: number, B: number, C: number, D: number,
  tol = 1e-12, maxIter = 100,
  x0?: number,
): SolveResult {
  const f = (x: number) => ((A * x + B) * x + C) * x + D;
  const fp = (x: number) => (3 * A * x + 2 * B) * x + C;

  // Seed: caller's estimate, or the inflection point -B/(3A)
  let x = x0 ?? -B / (3 * A);
  const trace: number[] = [];
  let iter = 0;
  let converged = false;
  for (; iter < maxIter; iter++) {
    const fx = f(x);
    const fpx = fp(x);
    trace.push(x);
    if (Math.abs(fx) < tol) { converged = true; break; }
    if (Math.abs(fpx) < 1e-18) {
      x += 1e-6;
      continue;
    }
    const next = x - fx / fpx;
    if (Math.abs(next - x) < tol) {
      x = next;
      trace.push(x);
      iter++;
      converged = true;
      break;
    }
    x = next;
  }

  // Deflate: Ax^3+Bx^2+Cx+D = (x - x1)(A x^2 + b1 x + c1)
  const b1 = B + A * x;
  const c1 = C + b1 * x;
  // Solve A y^2 + b1 y + c1 = 0
  const disc = b1 * b1 - 4 * A * c1;
  const roots: Complex[] = [{ re: x, im: 0 }];
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    roots.push({ re: (-b1 + s) / (2 * A), im: 0 });
    roots.push({ re: (-b1 - s) / (2 * A), im: 0 });
  } else {
    const s = Math.sqrt(-disc);
    roots.push({ re: -b1 / (2 * A), im: s / (2 * A) });
    roots.push({ re: -b1 / (2 * A), im: -s / (2 * A) });
  }

  return {
    method: "Newton-Raphson",
    roots,
    iterations: iter, // Newton updates performed (at most maxIter)
    convergenceTrace: trace,
    converged,
    notes: converged ? undefined : `Did not converge in ${maxIter} iterations: the roots shown are not reliable.`,
  };
}

// ---------- Fernández Molina — series method ----------
// Branches in execution order:
//   B1. (p≈0, q≈0)         → triple root y=0                          [closed form]
//   B2. p≈0, q≠0           → Eq. (57) on q-axis                       [closed form]
//   B3. Δ≈0, p,q ≠ 0       → y₁=−(4q)^{1/3}, then deflation           [closed form]
//   B4. p³+27q²/2 ≈ 0      → Eq. (37)+(58) special curve              [closed form]
//   B6. |ratio − 1| < δ    → BUFFER ZONE: series-seeded Newton-Raphson
//   B7. otherwise          → Series A or Series B (paper Eq. 17 / 30), for either
//                            sign of Δ — both series are real when Δ<0 (Sec. III)
// After x₁, the other two roots come from Eqs. (48)–(53) with c = −D/x₁.
// (The old B5 Viète shortcut for Δ<0 was removed: the paper solves Δ<0 —
//  including all three Patel-Teja cases of Table I — with Eq. (30).)
export const FM_BUFFER_DELTA = 0.05; // half-width of buffer around |ratio|=1
export const FM_TOL_P = 1e-14; // after normalisation (roots of size ~1), well above round-off
export const FM_TOL_Q = 1e-15;
export const FM_TOL_DELTA = 1e-14; // kept for compatibility (no longer used)
export const FM_DELTA_REL_EPS = 8 * Number.EPSILON; // |Δ| ≤ this·max(q²/4, |p|³/27) ⇒ Δ≈0
export const FM_TOL_CURVE = 1e-12;

// Remaining two roots after x₁ — paper Eqs. (48)–(53).
// Quadratic A x² + b x + c with b = B + A x₁ and c = A x₁² + B x₁ + C = −D/x₁
// (identity stated below Eq. 48). −D/x₁ avoids the cancellation that destroys
// small roots (Patel-Teja Z and V).
function quadraticAfter(A: number, b: number, c: number, root1: number): Complex[] {
  let R = b * b - 4 * A * c;
  // A discriminant at round-off level is a double root: without this, a
  // double root such as (3x+1)(x−1)² comes out as 1 ± 8e−9.
  if (Math.abs(R) <= 64 * Number.EPSILON * Math.max(b * b, Math.abs(4 * A * c))) R = 0;
  const roots: Complex[] = [{ re: root1, im: 0 }];
  if (R === 0) {
    roots.push({ re: -b / (2 * A), im: 0 });
    roots.push({ re: -b / (2 * A), im: 0 });
  } else if (R > 0) {
    const sgn = b >= 0 ? 1 : -1;
    const Gamma = -0.5 * (b + sgn * Math.sqrt(R));
    if (Gamma !== 0) {
      roots.push({ re: Gamma / A, im: 0 });
      roots.push({ re: c / Gamma, im: 0 });
    } else {
      roots.push({ re: -b / (2 * A), im: 0 });
      roots.push({ re: -b / (2 * A), im: 0 });
    }
  } else {
    const s = Math.sqrt(-R);
    roots.push({ re: -b / (2 * A), im: s / (2 * A) });
    roots.push({ re: -b / (2 * A), im: -s / (2 * A) });
  }
  return roots;
}

function relResidual(A: number, B: number, C: number, D: number, z: Complex): number {
  // Horner in complex arithmetic
  let re = A, im = 0;
  for (const k of [B, C, D]) {
    const nr = re * z.re - im * z.im + k;
    im = re * z.im + im * z.re;
    re = nr;
  }
  const m = Math.hypot(z.re, z.im);
  const scale = Math.abs(A) * m ** 3 + Math.abs(B) * m * m + Math.abs(C) * m + Math.abs(D);
  const f = Math.hypot(re, im);
  return scale > 0 ? f / scale : f;
}

// −D/x₁ breaks down when x₁ is a tiny approximation of a zero root (D ≈ 0),
// so both forms of c are tried and the one with the smaller residual is kept.
// When x₁ is much larger than the other roots, b = B + A·x₁ cancels and the
// small pair loses digits. Vieta gives the same quadratic without it:
//   x₂x₃ = −D/(A x₁),  x₂ + x₃ = (C/A − x₂x₃)/x₁.
// All candidates are tried and the one with the smallest residual wins.
function deflateStable(A: number, B: number, C: number, D: number, root1: number): Complex[] {
  const b = B + A * root1;
  const syn = quadraticAfter(A, b, C + B * root1 + A * root1 * root1, root1);
  if (root1 === 0) return syn;
  const P = -D / (A * root1);
  const div = quadraticAfter(A, b, A * P, root1);
  const vieta = quadraticAfter(A, -A * ((C / A - P) / root1), A * P, root1);
  const err = (rs: Complex[]) => Math.max(...rs.slice(1).map((z) => relResidual(A, B, C, D, z)));
  return [div, vieta, syn].reduce((best, rs) => (err(rs) < err(best) ? rs : best));
}

// Real root y₁ of y³ + py + q = 0 from Series A (Eq. 17) or Series B (Eq. 30).
function seriesRoot(
  q: number, delta: number, shift: number, ratio: number,
  epsilon: number, maxTerms: number,
): { y1: number; partials: number[]; terms: number; useA: boolean } {
  const useA = Math.abs(ratio) < 1;
  const z = useA ? (q * q) / (4 * delta) : (4 * delta) / (q * q);
  const prefactor = -Math.sign(4 * q) * Math.cbrt(Math.abs(4 * q));
  const factor = useA ? Math.cbrt(z) : 1; // real cube root (z may be negative)
  const offset = useA ? 1 : 0;            // Eq. 17 sums odd indices, Eq. 30 even
  const partials: number[] = [];
  let S = 0;
  let cc = 1; // incremental binomial C(1/3, idx): c_{i+1} = c_i·(1/3 − i)/(i+1)
  let kIdx = 0;
  let terms = 0;
  for (let kAcc = 0; kAcc < maxTerms; kAcc++) {
    while (kIdx < 2 * kAcc + offset) {
      cc *= (1 / 3 - kIdx) / (kIdx + 1);
      kIdx++;
    }
    const term = cc * Math.pow(z, kAcc);
    S += term;
    partials.push(prefactor * factor * S - shift);
    terms = kAcc + 1;
    if (Math.abs(term) < epsilon && kAcc > 2) break;
  }
  return { y1: prefactor * factor * S, partials, terms, useA };
}

// Exponent k with 2^k ≈ size of the roots: max(|b|, |c|^½, |d|^⅓) of the
// monic cubic. x = 2^k·y is exact in binary floating point, so the fixed
// thresholds below (FM_TOL_P, FM_TOL_Q, FM_TOL_CURVE) act relative to the
// polynomial's scale, and A³, B³ cannot overflow or underflow.
function rootScale(b: number, c: number, d: number): number {
  const S = Math.max(Math.abs(b), Math.sqrt(Math.abs(c)), Math.cbrt(Math.abs(d)));
  if (S === 0 || !Number.isFinite(S)) return 0;
  // Kept within the normal double range so that 2^k itself is finite.
  return Math.min(1023, Math.max(-1022, Math.floor(Math.log2(S)) + 1));
}

export function solveFernandezMolina(
  A: number, B: number, C: number, D: number,
  epsilon = 1e-12,
  maxTerms = 200,
): SolveResult {
  // Normalise first: divide by A (so 1e110·x³ … does not overflow in A³),
  // then scale x = 2^k·y.
  const b0 = B / A, c0 = C / A, d0 = D / A;
  const k = rootScale(b0, c0, d0);
  const s = 2 ** k;
  // Divide step by step: s² or s³ alone can underflow to 0 (s = 2⁻⁴⁹⁷ for x⁴ − 1e−300).
  const b = b0 / s, c = c0 / s / s, d = d0 / s / s / s;
  const r = solveFMCore(1, b, c, d, epsilon, maxTerms);
  // Final polish on the (scaled, monic) original polynomial: recovers the
  // digits lost in x₁ = y₁ − B/(3A) when the roots differ a lot in size.
  const pol = polishRoots([1, b, c, d], r.roots);
  let roots = pol.roots.map((z) => ({ re: z.re * s, im: z.im * s }));
  // When the roots span ~100 orders of magnitude, the scaled coefficients
  // c/4^k, d/8^k can underflow to 0 and the small roots come out as 0.
  // Deflate again from x₁ with the unscaled coefficients and polish there.
  // (Roots whose cube overflows keep their value: |f| is ∞ before and after.)
  if ([b0, c0, d0, roots[0].re].every(Number.isFinite)) {
    const alt = deflateStable(1, b0, c0, d0, roots[0].re);
    const err = (rs: Complex[]) => Math.max(...rs.slice(1).map((z) => {
      const e = relResidual(1, b0, c0, d0, z);
      return Number.isNaN(e) ? Infinity : e;
    }));
    if (err(alt) < err(roots)) roots = alt;
    roots = polishRoots([1, b0, c0, d0], roots).roots;
  }
  const changed = roots.some((z, i) => z.re !== r.roots[i].re * s || z.im !== r.roots[i].im * s);
  return {
    ...r,
    roots,
    convergenceTrace: r.convergenceTrace.map((t) => t * s),
    notes: (r.notes ?? "") + (changed ? " Final Newton polish on the original polynomial (practical addition, not in the paper)." : ""),
  };
}

function solveFMCore(
  A: number, B: number, C: number, D: number,
  epsilon: number, maxTerms: number,
): SolveResult {
  const { p, q, delta, shift } = depress(A, B, C, D);

  const pAbs = Math.abs(p);
  const qAbs = Math.abs(q);
  const dAbs = Math.abs(delta);
  const curve = p * p * p + (27 * q * q) / 2;

  // ----- B1: triple root at y=0 (Eq. trivial)
  if (pAbs < FM_TOL_P && qAbs < FM_TOL_Q) {
    const r = -shift;
    return {
      method: "Fernández Molina (closed form: triple root)",
      roots: [{ re: r, im: 0 }, { re: r, im: 0 }, { re: r, im: 0 }],
      iterations: 0,
      convergenceTrace: [r],
      notes: "p≈0, q≈0 → y³=0",
    };
  }

  // ----- B2: p ≈ 0, q ≠ 0 (Eq. 57): y₁ = −q^{1/3}; y₂,₃ = (q^{1/3}/2)(1 ± i√3)
  if (pAbs < FM_TOL_P) {
    const cq = Math.sign(q) * Math.cbrt(qAbs); // real cube root of q
    const y1 = -cq;
    const re = cq / 2;
    const im = (Math.sqrt(3) / 2) * cq;
    return {
      method: "Fernández Molina (closed form: q-axis, Eq. 57)",
      roots: [
        { re: y1 - shift, im: 0 },
        { re: re - shift, im: im },
        { re: re - shift, im: -im },
      ],
      iterations: 0,
      convergenceTrace: [y1 - shift],
      notes: "p≈0 ⇒ y³+q=0 (Eq. 57)",
    };
  }

  // ----- B3: Δ ≈ 0 (relative to the size of q²/4 and p³/27), p,q ≠ 0
  //   y₁ = −(4q)^{1/3}  (k = 0 term of Eq. 30), other two by deflation
  const deltaScale = Math.max((q * q) / 4, (pAbs ** 3) / 27);
  if (dAbs <= FM_DELTA_REL_EPS * deltaScale) {
    const fourq = 4 * q;
    const y1 = -Math.sign(fourq) * Math.cbrt(Math.abs(fourq));
    const root1 = y1 - shift;
    return {
      method: "Fernández Molina (closed form: Δ≈0)",
      roots: deflateStable(A, B, C, D, root1),
      iterations: 0,
      convergenceTrace: [root1],
      notes: `Δ is below the round-off of q²/4 (|4Δ/q²| = ${Math.abs((4 * delta) / (q * q || 1)).toExponential(1)}), so Eq. (30) reduces to its first term: y₁ = −(4q)^{1/3}, then Eqs. (48)–(53). Δ may still look large in absolute terms when the coefficients are large.`,
    };
  }

  // ----- B4: special curve p³ + 27q²/2 = 0  (Eq. 37 + 58)
  if (Math.abs(curve) / Math.max(pAbs ** 3, 13.5 * qAbs * qAbs) < FM_TOL_CURVE) {
    const qOver4 = q / 4;
    const c = Math.sign(qOver4) * Math.cbrt(Math.abs(qOver4));
    const y1 = -c * (1 + Math.sqrt(3));
    const root1 = y1 - shift;
    return {
      method: "Fernández Molina (closed form: curve Eq. 37/58)",
      roots: deflateStable(A, B, C, D, root1),
      iterations: 0,
      convergenceTrace: [root1],
      notes: "p³ + 27q²/2 ≈ 0",
    };
  }

  const ratio = (q * q) / (4 * delta);

  // ----- B6: BUFFER zone around |ratio| ≈ 1 — series too slow; a 60-term
  //   series seeds Newton-Raphson (practical addition, not in the paper)
  if (Math.abs(Math.abs(ratio) - 1) < FM_BUFFER_DELTA) {
    const seed = seriesRoot(q, delta, shift, ratio, epsilon, 60);
    const nw = solveNewton(1, B / A, C / A, D / A, epsilon, 200, seed.y1 - shift);
    return {
      ...nw,
      method: "Fernández Molina (BUFFER fallback: Newton, |ratio|≈1)",
      notes: `Buffer zone |ratio−1|<${FM_BUFFER_DELTA}: series convergence too slow; 60-term series used as Newton seed.`,
    };
  }

  // ----- B7: Series A (Eq. 17) or Series B (Eq. 30), any sign of Δ
  const sr = seriesRoot(q, delta, shift, ratio, epsilon, maxTerms);
  let root1 = sr.y1 - shift;
  const trace = [...sr.partials];
  let polishNote = "";
  if (sr.terms >= maxTerms) {
    // Series did not reach epsilon (slow zone near |ratio| = 1): polish with Newton
    const nw = solveNewton(1, B / A, C / A, D / A, epsilon, maxTerms, root1);
    root1 = nw.roots[0].re;
    trace.push(...nw.convergenceTrace);
    polishNote = ` Series truncated at ${maxTerms} terms; polished with Newton.`;
  }

  return {
    method: sr.useA ? "Fernández Molina (Series A, Eq. 17)" : "Fernández Molina (Series B, Eq. 30)",
    roots: deflateStable(A, B, C, D, root1),
    iterations: sr.terms,
    convergenceTrace: trace,
    notes: `ratio |q²/(4Δ)| = ${Math.abs(ratio).toExponential(3)}; Δ ${delta < 0 ? "<" : ">"} 0; other roots from Eqs. (48)–(53).${polishNote}`,
  };
}

export type Stability = "green" | "yellow" | "red";
export function classifyStability(A: number, B: number, C: number, D: number): {
  level: Stability; ratio: number; reason: string;
} {
  // Same normalisation as the solver, so the thresholds are relative.
  const b0 = B / A, c0 = C / A, d0 = D / A;
  const s = 2 ** rootScale(b0, c0, d0);
  const { p, q, delta } = depress(1, b0 / s, c0 / s / s, d0 / s / s / s);
  if (![p, q, delta].every(Number.isFinite)) return { level: "red", ratio: NaN, reason: "Non-finite coefficients" };
  if (Math.abs(p) < FM_TOL_P) {
    return { level: "green", ratio: NaN, reason: Math.abs(q) < FM_TOL_Q ? "Triple root: closed form" : "p ≈ 0: closed form (Eq. 57)" };
  }
  const deltaScale = Math.max((q * q) / 4, Math.abs(p) ** 3 / 27);
  if (Math.abs(delta) <= FM_DELTA_REL_EPS * deltaScale) {
    return { level: "yellow", ratio: Infinity, reason: "Δ ≈ 0 relative to q²/4: a double root, or two roots very close together compared with the largest one" };
  }
  const r = Math.abs((q * q) / (4 * delta));
  if (Math.abs(r - 1) < FM_BUFFER_DELTA) return { level: "yellow", ratio: r, reason: "Near convergence boundary |r|≈1: series seeds Newton" };
  if (r < 0.7 || r > 1.5) return { level: "green", ratio: r, reason: "Series converges quickly" };
  return { level: "yellow", ratio: r, reason: "Slow convergence zone (more series terms)" };
}

export function rootDifference(a: Complex, b: Complex): number {
  return Math.hypot(a.re - b.re, a.im - b.im);
}

// All orderings of 0..n−1 (n ≤ 4 here, so at most 24).
const permutations = (n: number): number[][] =>
  n <= 1 ? [[0]] : permutations(n - 1).flatMap((p) =>
    Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)]));

// Largest per-root relative difference between two root sets, over the best
// pairing of roots (all pairings are tried, so roots cannot be "crossed").
// Each difference is relative to the reference root itself, so an error in a
// tiny root is not hidden by a huge one (|x| ≈ 1e6 next to |x| ≈ 1e-6). Only
// an exactly zero reference root is compared against the size of the largest
// root, so 0 vs ±2e-16 is not reported as a 100 % difference.
export function maxRelRootDifference(setA: Complex[], setB: Complex[]): number {
  const n = Math.min(setA.length, setB.length);
  if (n === 0) return 0;
  const scale = Math.max(...setB.map((z) => Math.hypot(z.re, z.im)), Number.MIN_VALUE);
  const pairDiff = (a: Complex, b: Complex): number => {
    if (![a.re, a.im].every(Number.isFinite)) return Infinity;
    const refAbs = Math.hypot(b.re, b.im);
    const diff = rootDifference(a, b);
    if (refAbs === 0) return Math.max(0, diff - 64 * Number.EPSILON * scale) / scale;
    return Math.max(0, diff - 8 * Number.EPSILON * refAbs) / refAbs;
  };
  let best = Infinity;
  for (const perm of permutations(n)) {
    let worst = 0;
    for (let i = 0; i < n && worst < best; i++) worst = Math.max(worst, pairDiff(setA[perm[i]], setB[i]));
    best = Math.min(best, worst);
  }
  return best;
}

export function maxRootDifference(setA: Complex[], setB: Complex[]): number {
  const used = new Set<number>();
  let maxD = 0;
  for (const ra of setA) {
    let best = Infinity;
    let bestIdx = -1;
    for (let j = 0; j < setB.length; j++) {
      if (used.has(j)) continue;
      const d = rootDifference(ra, setB[j]);
      if (d < best) { best = d; bestIdx = j; }
    }
    if (bestIdx >= 0) used.add(bestIdx);
    if (best > maxD) maxD = best;
  }
  return maxD;
}
