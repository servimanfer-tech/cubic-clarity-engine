// Final polish of all roots of a real polynomial at once (Newton's method
// with the Aberth–Ehrlich correction, which keeps the roots apart so two of
// them cannot converge onto the same one).
//
// Why: the series gives x₁ = y₁ − B/(3A). When the roots have very different
// sizes, y₁ and B/(3A) nearly cancel and a small root can lose most of its
// digits (x³ + 1e10x² + 1e20x − 1e20 gave 0.9907 instead of 0.9999999999).
// A few Newton steps on the original polynomial recover full precision.
//
// A root whose |f| is already at round-off level is left alone, and a root
// keeps its new value only if |f| got smaller, so exact roots and double
// roots are never disturbed.
import type { Complex } from "./cubicSolvers";

const evalPoly = (co: number[], z: Complex): { f: Complex; df: Complex } => {
  let fr = co[0], fi = 0, dr = 0, di = 0;
  for (let k = 1; k < co.length; k++) {
    // df = df·z + f ; f = f·z + co[k]
    const ndr = dr * z.re - di * z.im + fr;
    const ndi = dr * z.im + di * z.re + fi;
    dr = ndr; di = ndi;
    const nfr = fr * z.re - fi * z.im + co[k];
    fi = fr * z.im + fi * z.re;
    fr = nfr;
  }
  return { f: { re: fr, im: fi }, df: { re: dr, im: di } };
};

const div = (a: Complex, b: Complex): Complex => {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};
const mul = (a: Complex, b: Complex): Complex => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const abs = (a: Complex) => Math.hypot(a.re, a.im);

// Σ|a_k|·|z|^k: the size of the terms whose rounding makes up |f(z)|.
const roundoffScale = (co: number[], z: Complex): number => {
  const m = abs(z);
  return co.reduce((acc, a) => acc * m + Math.abs(a), 0);
};

/** |f(z)| for the polynomial with coefficients co (highest degree first). */
export function residualAbs(co: number[], z: Complex): number {
  return abs(evalPoly(co, z).f);
}

export function polishRoots(co: number[], roots: Complex[], maxIter = 30): { roots: Complex[]; steps: number } {
  let z = roots.map((r) => ({ ...r }));
  let steps = 0;
  for (let it = 0; it < maxIter; it++) {
    let moved = 0;
    const next = z.map((zi, i) => {
      const { f, df } = evalPoly(co, zi);
      // Already at round-off level: nothing more to gain (and near a multiple
      // root further steps would only wander inside the noise).
      if (abs(f) <= 4 * Number.EPSILON * roundoffScale(co, zi)) return zi;
      if (df.re === 0 && df.im === 0) return zi;
      const N = div(f, df);
      let S: Complex = { re: 0, im: 0 };
      for (let j = 0; j < z.length; j++) {
        if (j === i) continue;
        const dz = { re: zi.re - z[j].re, im: zi.im - z[j].im };
        if (dz.re === 0 && dz.im === 0) continue; // repeated root: no repulsion
        const inv = div({ re: 1, im: 0 }, dz);
        S = { re: S.re + inv.re, im: S.im + inv.im };
      }
      const den = { re: 1 - mul(N, S).re, im: -mul(N, S).im };
      const w = den.re === 0 && den.im === 0 ? N : div(N, den);
      if (!Number.isFinite(w.re) || !Number.isFinite(w.im)) return zi;
      const nz = zi.im === 0 ? { re: zi.re - w.re, im: 0 } : { re: zi.re - w.re, im: zi.im - w.im };
      moved = Math.max(moved, abs({ re: nz.re - zi.re, im: nz.im - zi.im }) / Math.max(abs(nz), Number.MIN_VALUE));
      return nz;
    });
    z = next;
    steps = it + 1;
    if (moved <= 4 * Number.EPSILON) break;
  }
  // Keep a polished root only where it makes |f| smaller.
  const out = roots.map((r, i) => (residualAbs(co, z[i]) < residualAbs(co, r) ? z[i] : r));
  return { roots: out, steps };
}
