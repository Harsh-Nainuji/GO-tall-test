import { buildSegmentedArcs, computeDailyRingSegments } from '../lib/gauge-geometry';

describe('Home 8-segment gauge geometry & daily pillar sync', () => {
  it('generates 8 strictly separated arcs with identical visual gaps including across 12 o clock', () => {
    const arcs = buildSegmentedArcs({ count: 8, radius: 82, gapDeg: 13 });
    expect(arcs).toHaveLength(8);

    // Every adjacent gap including wrap-around (7 -> 0) must equal exactly 13 degrees
    for (let i = 0; i < 8; i++) {
      const cur = arcs[i];
      const next = arcs[(i + 1) % 8];
      const gap =
        i === 7
          ? 360 - cur.endAngleDeg + next.startAngleDeg
          : next.startAngleDeg - cur.endAngleDeg;
      expect(gap).toBeCloseTo(13, 4);
      // Round cap of strokeWidth=11 extends ~3.8° on each end => 7.6° total < 13° gap
      expect(gap).toBeGreaterThan(7.6);
    }
  });

  it('fills 0-8 segments dynamically from the 4 real daily pillars', () => {
    expect(
      computeDailyRingSegments({ sleepPct: 0, nutritionPct: 0, stretchPct: 0, waterPct: 0 }).filledCount
    ).toBe(0);

    const partial = computeDailyRingSegments({
      sleepPct: 100, // 2
      nutritionPct: 50, // 1
      stretchPct: 0, // 0
      waterPct: 80, // 2
    });
    expect(partial.filledCount).toBe(5);
    expect(partial.filledMask).toEqual([true, true, true, false, false, false, true, true]);

    expect(
      computeDailyRingSegments({ sleepPct: 100, nutritionPct: 100, stretchPct: 100, waterPct: 100 }).filledCount
    ).toBe(8);
  });
});
