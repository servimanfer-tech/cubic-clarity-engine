import type { FeatureDescriptor } from "../types";

export const feature: FeatureDescriptor = {
  id: "extended-precision",
  title: "Extended precision mode",
  summary:
    "Optional arbitrary / extended-precision back-end for cases where IEEE-754 double precision is insufficient (e.g. the Z and V cases of the Patel–Teja benchmark).",
  status: "planned",
  notes:
    "Implementation hook: src/features/extended-precision/solver.ts. Should expose the same SolveResult shape as src/lib/cubicSolvers.ts so it can be swapped in transparently.",
};
