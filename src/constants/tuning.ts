/**
 * Tuning constants
 *
 * Consolidates magic numbers from across the codebase for easy adjustment.
 */

import type { AnalysisOutput } from '../core/agent-formats.js';

// ── Refinement loop tuning ──────────────────────────────────────────

/** Maximum iterations for the atomize refinement loop */
export const REFINEMENT_MAX_ITERATIONS = 3;

/** Score threshold to pass (out of 100) */
export const REFINEMENT_PASS_THRESHOLD = 75;

/** Minimum score improvement to continue refining */
export const REFINEMENT_EARLY_EXIT_DELTA = 5;

// ── Research tuning ─────────────────────────────────────────────────

/** Default research depth (0 = shallow, higher = deeper) */
export const DEFAULT_RESEARCH_DEPTH = 1;

/** Maximum retries when research doesn't meet tool usage requirements */
export const MAX_RESEARCH_RETRIES = 2;

// ── Agent defaults ──────────────────────────────────────────────────

/** Default agent timeout in milliseconds (5 minutes) */
export const DEFAULT_AGENT_TIMEOUT_MS = 300000;

/** Maximum length of tool result snippets stored in tool usage logs */
export const TOOL_RESULT_TRUNCATE_LENGTH = 500;

// ── UI/Display ──────────────────────────────────────────────────────

/** Length limit for output previews in console */
export const OUTPUT_PREVIEW_LENGTH = 500;

// ── Refinement helpers ──────────────────────────────────────────────

/**
 * Build structured feedback from a plan evaluation for the refinement loop.
 * Uses XML-tagged format consistent with atomizePrompt pattern.
 */
export function buildRefinementFeedback(iteration: number, analysis: AnalysisOutput): string {
  const lines: string[] = [];
  lines.push('You previously generated an execution plan that needs improvement.');
  lines.push('');
  lines.push(`<previous_evaluation iteration="${iteration}" max_iterations="${REFINEMENT_MAX_ITERATIONS}">`);
  lines.push(`  <score>${analysis.overallScore}</score>`);
  lines.push(`  <verdict>${analysis.verdict}</verdict>`);
  lines.push('  <criteria>');
  for (const c of analysis.criteria) {
    lines.push(`    <criterion name="${c.name}" score="${c.score}">${c.assessment}</criterion>`);
  }
  lines.push('  </criteria>');
  lines.push('  <weaknesses>');
  for (const w of analysis.weaknesses) {
    lines.push(`    <weakness>${w}</weakness>`);
  }
  lines.push('  </weaknesses>');
  lines.push('  <recommendations>');
  for (const r of analysis.recommendations) {
    lines.push(`    <recommendation>${r}</recommendation>`);
  }
  lines.push('  </recommendations>');
  lines.push('</previous_evaluation>');
  lines.push('');
  lines.push('Revise the execution plan to address the weaknesses above. Focus on the lowest-scoring');
  lines.push('criteria first. Produce a complete revised plan (not a diff). Retain aspects that scored well.');
  return lines.join('\n');
}
