/**
 * Success metrics — pure-function module for computing quantitative
 * metrics that measure orchestrator quality.
 *
 * All functions are stateless and operate on pre-collected data.
 */

// ── Types ────────────────────────────────────────────────────────────

export interface MetricResult {
  name: string;
  value: number;
  unit: string;
  threshold?: number;
  status: 'ok' | 'warn' | 'fail';
}

export interface MetricSummary {
  sessionId: string;
  timestamp: string;
  metrics: MetricResult[];
}

// ── Pure functions ───────────────────────────────────────────────────

/**
 * Compute median of a sorted-ascending array of scores.
 * Returns 0 for empty arrays.
 */
export function computeMedian(scores: number[]): number {
  if (scores.length === 0) return 0;
  const sorted = [...scores].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

/**
 * Compute population standard deviation.
 * Returns 0 for arrays with fewer than 2 elements.
 */
export function computeStdDev(scores: number[]): number {
  if (scores.length < 2) return 0;
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance = scores.reduce((sum, s) => sum + (s - mean) ** 2, 0) / scores.length;
  return Math.sqrt(variance);
}

/**
 * Compute ratio of scores at or below a low threshold (default: 40 on 0-100 scale).
 * Returns a value between 0 and 1.
 */
export function computeLowScoreRatio(scores: number[], threshold = 40): number {
  if (scores.length === 0) return 0;
  const lowCount = scores.filter(s => s <= threshold).length;
  return lowCount / scores.length;
}

/**
 * Compute refinement effectiveness: fraction of iterations that improved
 * the score by at least `minDelta` points over the previous iteration.
 *
 * @param attempts - Array of score arrays (one per session/run), each sorted by iteration order.
 * @param minDelta - Minimum improvement to count as "effective" (default: 5).
 * @returns Effectiveness ratio (0-1). Returns 0 if no multi-iteration runs exist.
 */
export function computeRefinementEffectiveness(attempts: number[][], minDelta = 5): number {
  let improvementCount = 0;
  let totalComparisons = 0;

  for (const run of attempts) {
    for (let i = 1; i < run.length; i++) {
      totalComparisons++;
      if (run[i] - run[i - 1] >= minDelta) {
        improvementCount++;
      }
    }
  }

  if (totalComparisons === 0) return 0;
  return improvementCount / totalComparisons;
}

/**
 * Count resolutions that fell through to the default fallback.
 */
export function countSilentFallbacks(resolutions: Array<{ method: string }>): number {
  return resolutions.filter(r => r.method === 'default').length;
}

/**
 * Format a metrics summary as a human-readable string.
 */
export function printMetricsSummary(summary: MetricSummary): string {
  const lines: string[] = [
    `Metrics Summary — ${summary.sessionId}`,
    `Timestamp: ${summary.timestamp}`,
    '',
  ];

  for (const m of summary.metrics) {
    const statusIcon = m.status === 'ok' ? 'PASS' : m.status === 'warn' ? 'WARN' : 'FAIL';
    const thresholdStr = m.threshold !== undefined ? ` (threshold: ${m.threshold})` : '';
    lines.push(`  [${statusIcon}] ${m.name}: ${m.value}${m.unit}${thresholdStr}`);
  }

  return lines.join('\n');
}
