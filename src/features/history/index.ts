import type { FeatureDescriptor } from "../types";

export const feature: FeatureDescriptor = {
  id: "history",
  title: "Historical notes",
  summary:
    "Short, sourced historical context on cubic-equation methods (del Ferro, Cardano, Viète, Newton, modern numerical work).",
  status: "planned",
  notes:
    "Content lives in src/features/history/entries/ as MDX or typed objects. Keep tone academic and avoid superlatives.",
};
