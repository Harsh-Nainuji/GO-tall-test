export interface SegmentArc {
  index: number;
  startAngleDeg: number;
  endAngleDeg: number;
  path: string;
}

/** Converts polar angle (0 deg = 12 o'clock, clockwise) to SVG Cartesian point */
export function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

/**
 * Generates N independent SVG arc paths evenly distributed around 360 degrees
 * with a guaranteed uniform gap between every adjacent pair (including at 12 o'clock).
 *
 * With radius=82 and strokeWidth=11 (round caps extend ~5.5px on each end ≈ 3.8° each side):
 * a 13° angular gap gives 13° - 7.6° = 5.4° (~7.7px) of crisp visible white space everywhere!
 */
export function buildSegmentedArcs({
  count = 8,
  cx = 100,
  cy = 100,
  radius = 82,
  gapDeg = 13,
}: {
  count?: number;
  cx?: number;
  cy?: number;
  radius?: number;
  gapDeg?: number;
} = {}): SegmentArc[] {
  const slotDeg = 360 / count;
  const arcSpan = slotDeg - gapDeg;
  const arcs: SegmentArc[] = [];

  for (let i = 0; i < count; i++) {
    const startAngleDeg = i * slotDeg + gapDeg / 2;
    const endAngleDeg = startAngleDeg + arcSpan;
    const start = polarToCartesian(cx, cy, radius, startAngleDeg);
    const end = polarToCartesian(cx, cy, radius, endAngleDeg);
    const largeArcFlag = arcSpan > 180 ? 1 : 0;

    arcs.push({
      index: i,
      startAngleDeg,
      endAngleDeg,
      path: `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    });
  }

  return arcs;
}

/**
 * Computes how many of the 8 Home gauge segments should fill from real daily habits.
 * Each of the 4 pillars owns 2 segments:
 * - Sleep:     1 seg if > 0%, 2 segs if >= 75%
 * - Nutrition: 1 seg if > 0%, 2 segs if >= 75%
 * - Stretches: 1 seg if > 0%, 2 segs if >= 75%
 * - Hydration: 1 seg if > 0%, 2 segs if >= 75%
 */
export function computeDailyRingSegments({
  sleepPct = 0,
  nutritionPct = 0,
  stretchPct = 0,
  waterPct = 0,
}: {
  sleepPct: number;
  nutritionPct: number;
  stretchPct: number;
  waterPct: number;
}): {
  filledCount: number;
  filledMask: boolean[];
} {
  const pillarCount = (pct: number) => (pct >= 75 ? 2 : pct > 0 ? 1 : 0);
  const s = pillarCount(sleepPct);
  const n = pillarCount(nutritionPct);
  const ex = pillarCount(stretchPct);
  const w = pillarCount(waterPct);

  const filledMask = [
    s >= 1, s >= 2,
    n >= 1, n >= 2,
    ex >= 1, ex >= 2,
    w >= 1, w >= 2,
  ];
  return {
    filledCount: filledMask.filter(Boolean).length,
    filledMask,
  };
}
