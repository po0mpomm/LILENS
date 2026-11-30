/**
 * Centralized spatial, rendering, and telemetry heuristic constants.
 * Keeping these documented in one module avoids scattered magic numbers.
 */

/** Minimum screen-space pixel separation between 2D semantic hotspot clusters. */
export const CLUSTER_RADIUS_PX = 46;

/** Spatial radius in normalized UV space used to merge inferred exfil end-points. */
export const EXFIL_RADIUS_UV = 0.08;

/** GPU instancing cap for 3D Explore-mode event crystals (keeps frame time <16ms). */
export const MAX_BEACONS_3D = 4000;

/** Local UV neighborhood radius queried via PackedHilbertRTree on 3D pillar hover. */
export const PILLAR_BREAKDOWN_RADIUS_UV = 0.035;

/** Angular ray count and max world-unit reach for 360-deg BVH terrain sightline. */
export const SIGHTLINE_RAY_COUNT = 120;
export const SIGHTLINE_MAX_WORLD_RADIUS = 28;

/** Heuristic weights used in Map Health Scorecard (src/lib/mapHealthAudit.ts). */
export const AUDIT_SCORE_WEIGHTS = {
  giniPenalty: 40,
  deadGeometryPenalty: 0.6,
  stormPenalty: 2.2,
  correlationBonus: 10,
} as const;
