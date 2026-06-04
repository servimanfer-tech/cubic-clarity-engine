import type { FeatureDescriptor } from "../types";

export const feature: FeatureDescriptor = {
  id: "benchmarks",
  title: "Additional benchmark cases",
  summary:
    "Curated set of published benchmark polynomials beyond the Patel–Teja propylene cases, for comparative numerical study.",
  status: "planned",
  notes:
    "Place benchmark fixtures in src/features/benchmarks/cases/ and expose them through a typed manifest. Reuse the existing solvers from src/lib/cubicSolvers.ts.",
};
