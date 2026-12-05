import { describe, it, expect } from "vitest";
import {
  runPatelTejaValidation,
  FM_TOLERANCE_PCT,
  FM_V_ROOT_TOLERANCE_PCT,
  PATEL_TEJA_CASES,
} from "@/lib/patelTejaBenchmark";

describe("Patel-Teja propylene benchmark — Fernández Molina et al. (2022), Tables I–II", () => {
  const report = runPatelTejaValidation();

  it("produces one result block per case (Z, ρ, V)", () => {
    expect(report.cases).toHaveLength(3);
    expect(report.cases.map((c) => c.case.id)).toEqual(["Z", "rho", "V"]);
  });

  for (const tc of PATEL_TEJA_CASES) {
    describe(`Case ${tc.id} — ${tc.label}`, () => {
      const cr = report.cases.find((c) => c.case.id === tc.id)!;
      const fm = cr.methods.find((m) => m.method === "Fernández Molina")!;
      const cd = cr.methods.find((m) => m.method === "Cardano")!;
      const nw = cr.methods.find((m) => m.method === "Newton-Raphson")!;

      it("Fernández Molina returns a real, finite root", () => {
        expect(fm.isReal).toBe(true);
        expect(Number.isFinite(fm.picked)).toBe(true);
      });

      it("FM uses the paper's Eq. (30) series (Δ<0, |4Δ/q²|<1)", () => {
        expect(cr.diagnostics.delta).toBeLessThan(0);
        expect(fm.raw.method).toMatch(/Series B, Eq\. 30/);
      });

      it("Newton-Raphson converges (informational)", () => {
        expect(Number.isFinite(nw.picked)).toBe(true);
      });

      it("FM reproduces the paper value", () => {
        const tol = tc.id === "V" ? FM_V_ROOT_TOLERANCE_PCT : FM_TOLERANCE_PCT;
        expect(fm.errorVsPaperFM_pct).toBeLessThan(tol);
        expect(fm.pass).toBe(true);
      });

      if (tc.cardanoFailsInPaper) {
        it("Cardano fails here, as reported in the paper (Table II)", () => {
          expect(cd.failExpected).toBe(true);
          expect(cd.errorVsPaperFM_pct).toBeGreaterThan(1);
        });
      }
    });
  }

  it("overall benchmark PASSES (all 3 FM cases meet their tolerance)", () => {
    expect(report.overallPass).toBe(true);
  });
});
