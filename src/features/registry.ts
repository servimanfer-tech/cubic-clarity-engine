import type { FeatureDescriptor } from "./types";
import { feature as extendedPrecision } from "./extended-precision";
import { feature as benchmarks } from "./benchmarks";
import { feature as history } from "./history";
import { feature as authorArchive } from "./author-archive";
import { feature as education } from "./education";

/**
 * Central registry of planned / experimental / stable features.
 *
 * Read this list from UI surfaces (roadmap, settings, info banners) instead
 * of hard-coding feature flags. New features must be appended here and have
 * a matching folder under `src/features/`.
 */
export const featureRegistry: FeatureDescriptor[] = [
  extendedPrecision,
  benchmarks,
  history,
  authorArchive,
  education,
];

export const getFeature = (id: FeatureDescriptor["id"]) =>
  featureRegistry.find((f) => f.id === id);

export type { FeatureDescriptor, FeatureId, FeatureStatus } from "./types";
