import { describe, it, expect } from 'vitest';
import {
  computeMedian,
  computeStdDev,
  computeLowScoreRatio,
  computeRefinementEffectiveness,
  countSilentFallbacks,
  printMetricsSummary,
  type MetricSummary,
} from './metrics.js';

// Group 1: computeMedian
describe('computeMedian', () => {
  it('returns 0 for empty array', () => {
    expect(computeMedian([])).toBe(0);
  });

  it('returns the single value for length-1 array', () => {
    expect(computeMedian([42])).toBe(42);
  });

  it('returns middle value for odd-length array', () => {
    expect(computeMedian([10, 50, 90])).toBe(50);
  });

  it('returns average of two middle values for even-length array', () => {
    expect(computeMedian([10, 20, 30, 40])).toBe(25);
  });

  it('handles unsorted input', () => {
    expect(computeMedian([90, 10, 50])).toBe(50);
  });
});

// Group 2: computeStdDev
describe('computeStdDev', () => {
  it('returns 0 for empty array', () => {
    expect(computeStdDev([])).toBe(0);
  });

  it('returns 0 for single-element array', () => {
    expect(computeStdDev([50])).toBe(0);
  });

  it('returns 0 for identical values', () => {
    expect(computeStdDev([50, 50, 50])).toBe(0);
  });

  it('computes correct stddev for known values', () => {
    // [2, 4, 4, 4, 5, 5, 7, 9] → mean=5, variance=4, stddev=2
    expect(computeStdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
  });

  it('computes stddev for two values', () => {
    // [0, 10] → mean=5, variance=25, stddev=5
    expect(computeStdDev([0, 10])).toBe(5);
  });
});

// Group 3: computeLowScoreRatio
describe('computeLowScoreRatio', () => {
  it('returns 0 for empty array', () => {
    expect(computeLowScoreRatio([])).toBe(0);
  });

  it('returns 0 when all scores above threshold', () => {
    expect(computeLowScoreRatio([80, 90, 100])).toBe(0);
  });

  it('returns 1 when all scores at or below threshold', () => {
    expect(computeLowScoreRatio([10, 20, 30, 40])).toBe(1);
  });

  it('returns correct ratio for mixed scores', () => {
    // 2 out of 4 scores <= 40
    expect(computeLowScoreRatio([30, 40, 60, 80])).toBe(0.5);
  });

  it('respects custom threshold', () => {
    expect(computeLowScoreRatio([10, 20, 30], 15)).toBeCloseTo(1 / 3);
  });
});

// Group 4: computeRefinementEffectiveness
describe('computeRefinementEffectiveness', () => {
  it('returns 0 for empty input', () => {
    expect(computeRefinementEffectiveness([])).toBe(0);
  });

  it('returns 0 for single-iteration runs only', () => {
    expect(computeRefinementEffectiveness([[70], [80]])).toBe(0);
  });

  it('returns 1 when all iterations improve by >= minDelta', () => {
    expect(computeRefinementEffectiveness([[50, 60, 70]])).toBe(1);
  });

  it('returns 0 when no iterations improve by >= minDelta', () => {
    expect(computeRefinementEffectiveness([[50, 52, 54]])).toBe(0);
  });

  it('returns correct ratio for mixed improvements', () => {
    // Run 1: [50, 60] → improved (1/1)
    // Run 2: [70, 72, 80] → not improved, improved (1/2)
    // Total: 2/3
    expect(computeRefinementEffectiveness([[50, 60], [70, 72, 80]])).toBeCloseTo(2 / 3);
  });

  it('respects custom minDelta', () => {
    // With minDelta=3: [50, 52] doesn't qualify, [50, 53] does
    expect(computeRefinementEffectiveness([[50, 52]], 3)).toBe(0);
    expect(computeRefinementEffectiveness([[50, 53]], 3)).toBe(1);
  });
});

// Group 5: countSilentFallbacks
describe('countSilentFallbacks', () => {
  it('returns 0 for empty array', () => {
    expect(countSilentFallbacks([])).toBe(0);
  });

  it('returns 0 when no defaults', () => {
    expect(countSilentFallbacks([
      { method: 'exact' },
      { method: 'alias' },
      { method: 'levenshtein' },
    ])).toBe(0);
  });

  it('counts default methods', () => {
    expect(countSilentFallbacks([
      { method: 'exact' },
      { method: 'default' },
      { method: 'alias' },
      { method: 'default' },
    ])).toBe(2);
  });
});

// Group 6: printMetricsSummary
describe('printMetricsSummary', () => {
  it('formats summary with all status types', () => {
    const summary: MetricSummary = {
      sessionId: 'test-123',
      timestamp: '2026-01-01T00:00:00Z',
      metrics: [
        { name: 'Median Score', value: 82, unit: '/100', status: 'ok' },
        { name: 'Cost Ratio', value: 1.6, unit: 'x', threshold: 1.5, status: 'warn' },
        { name: 'Fallbacks', value: 3, unit: '', status: 'fail' },
      ],
    };

    const output = printMetricsSummary(summary);
    expect(output).toContain('test-123');
    expect(output).toContain('[PASS] Median Score: 82/100');
    expect(output).toContain('[WARN] Cost Ratio: 1.6x (threshold: 1.5)');
    expect(output).toContain('[FAIL] Fallbacks: 3');
  });
});

// Group 7: Edge cases and integration
describe('metric edge cases', () => {
  it('computeMedian does not mutate input', () => {
    const input = [90, 10, 50];
    computeMedian(input);
    expect(input).toEqual([90, 10, 50]);
  });

  it('computeStdDev handles negative values', () => {
    // [-10, 10] → mean=0, variance=100, stddev=10
    expect(computeStdDev([-10, 10])).toBe(10);
  });

  it('computeLowScoreRatio boundary: score exactly at threshold', () => {
    expect(computeLowScoreRatio([40], 40)).toBe(1);
    expect(computeLowScoreRatio([41], 40)).toBe(0);
  });

  it('computeRefinementEffectiveness boundary: exact minDelta improvement', () => {
    // Exactly 5-point improvement → counts as effective
    expect(computeRefinementEffectiveness([[50, 55]])).toBe(1);
    // 4-point improvement → does not count
    expect(computeRefinementEffectiveness([[50, 54]])).toBe(0);
  });
});
