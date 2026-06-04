# Features module

This folder is the **future expansion area** for Cubic Solver Lab.

It is intentionally modular so new educational and academic capabilities can
be added without touching the core mathematical engine (`src/lib/cubicSolvers.ts`),
the existing benchmark panel (`src/components/PatelTejaPanel.tsx`),
or the main page composition (`src/pages/Index.tsx`).

## Conventions

Each feature lives in its own folder under `src/features/<feature-name>/`
and exports a single descriptor from its `index.ts`:

```ts
import type { FeatureDescriptor } from "../types";

export const feature: FeatureDescriptor = {
  id: "extended-precision",
  title: "Extended precision mode",
  status: "planned",
  summary: "Optional arbitrary / extended precision back-end for ill-conditioned cases.",
};
```

The aggregate registry in `src/features/registry.ts` lists all features and
their lifecycle status (`planned`, `experimental`, `stable`). UI surfaces
(roadmap page, settings, banners) can read from this registry instead of
hard-coding feature flags.

## Status lifecycle

| Status         | Meaning                                                                 |
|----------------|-------------------------------------------------------------------------|
| `planned`      | Reserved namespace, no implementation yet. Safe to import descriptor.   |
| `experimental` | Implementation present but gated behind a flag; API may change.         |
| `stable`       | Wired into the main UI; covered by tests; safe to depend on.            |

## Adding a new feature

1. Create `src/features/<name>/` with at minimum `index.ts` exporting a `FeatureDescriptor`.
2. Register it in `src/features/registry.ts`.
3. Keep all feature-local code (components, hooks, utilities, fixtures)
   inside the feature folder. Shared helpers belong in `src/lib/`.
4. Do **not** modify the core solver, benchmark panel, or attribution
   sections unless the feature explicitly requires it.

## Current placeholders

- `extended-precision/` — arbitrary / extended precision back-end
- `benchmarks/` — additional published benchmark cases beyond Patel–Teja
- `history/` — historical notes on cubic-equation methods (Cardano, Viète, etc.)
- `author-archive/` — extended author archive (publications, talks, materials)
- `education/` — guided tutorials and didactic content
