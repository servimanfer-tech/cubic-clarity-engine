/**
 * Shared types for the feature registry.
 *
 * A feature is a self-contained, optional capability of Cubic Solver Lab
 * (e.g. extended precision mode, additional benchmarks, educational content).
 *
 * Descriptors are intentionally lightweight: they declare *intent* and
 * *lifecycle*, not implementation. Concrete code lives inside each feature
 * folder and is only loaded when the feature graduates from `planned`.
 */

export type FeatureStatus = "planned" | "experimental" | "stable";

export type FeatureId =
  | "extended-precision"
  | "benchmarks"
  | "history"
  | "author-archive"
  | "education";

export interface FeatureDescriptor {
  /** Stable kebab-case identifier; also the folder name under `src/features/`. */
  id: FeatureId;
  /** Human-readable title for roadmap / UI surfaces. */
  title: string;
  /** One-sentence purpose. Keep it neutral and educational. */
  summary: string;
  /** Lifecycle state. Drives whether the feature appears in the main UI. */
  status: FeatureStatus;
  /** Optional notes for contributors (constraints, dependencies, scope limits). */
  notes?: string;
}
