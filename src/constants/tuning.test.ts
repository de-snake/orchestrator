import { describe, it, expect } from 'vitest';
import {
  REFINEMENT_MAX_ITERATIONS,
  REFINEMENT_PASS_THRESHOLD,
  REFINEMENT_EARLY_EXIT_DELTA,
  DEFAULT_RESEARCH_DEPTH,
  MAX_RESEARCH_RETRIES,
  DEFAULT_AGENT_TIMEOUT_MS,
  TOOL_RESULT_TRUNCATE_LENGTH,
  OUTPUT_PREVIEW_LENGTH,
  buildRefinementFeedback,
} from './tuning.js';
import type { AnalysisOutput } from '../core/agent-formats.js';

describe('tuning constants', () => {
  it('REFINEMENT_MAX_ITERATIONS is a positive number', () => {
    expect(REFINEMENT_MAX_ITERATIONS).toBeGreaterThan(0);
    expect(typeof REFINEMENT_MAX_ITERATIONS).toBe('number');
  });

  it('REFINEMENT_PASS_THRESHOLD is between 0 and 100', () => {
    expect(REFINEMENT_PASS_THRESHOLD).toBeGreaterThan(0);
    expect(REFINEMENT_PASS_THRESHOLD).toBeLessThanOrEqual(100);
  });

  it('REFINEMENT_EARLY_EXIT_DELTA is a positive number', () => {
    expect(REFINEMENT_EARLY_EXIT_DELTA).toBeGreaterThan(0);
    expect(typeof REFINEMENT_EARLY_EXIT_DELTA).toBe('number');
  });

  it('DEFAULT_RESEARCH_DEPTH is non-negative', () => {
    expect(DEFAULT_RESEARCH_DEPTH).toBeGreaterThanOrEqual(0);
    expect(typeof DEFAULT_RESEARCH_DEPTH).toBe('number');
  });

  it('MAX_RESEARCH_RETRIES is a positive number', () => {
    expect(MAX_RESEARCH_RETRIES).toBeGreaterThan(0);
    expect(typeof MAX_RESEARCH_RETRIES).toBe('number');
  });

  it('DEFAULT_AGENT_TIMEOUT_MS is a positive number (at least 1 minute)', () => {
    expect(DEFAULT_AGENT_TIMEOUT_MS).toBeGreaterThanOrEqual(60000);
    expect(typeof DEFAULT_AGENT_TIMEOUT_MS).toBe('number');
  });

  it('TOOL_RESULT_TRUNCATE_LENGTH is a positive number', () => {
    expect(TOOL_RESULT_TRUNCATE_LENGTH).toBeGreaterThan(0);
    expect(typeof TOOL_RESULT_TRUNCATE_LENGTH).toBe('number');
  });

  it('OUTPUT_PREVIEW_LENGTH is a positive number', () => {
    expect(OUTPUT_PREVIEW_LENGTH).toBeGreaterThan(0);
    expect(typeof OUTPUT_PREVIEW_LENGTH).toBe('number');
  });
});

describe('buildRefinementFeedback', () => {
  const mockAnalysis: AnalysisOutput = {
    overallScore: 65,
    verdict: 'needs_revision',
    criteria: [
      { name: 'coverage', score: 70, assessment: 'Good coverage but missing edge cases' },
      { name: 'granularity', score: 60, assessment: 'Some items too large' },
    ],
    strengths: ['Clear acceptance criteria'],
    weaknesses: ['Too few plan items', 'Dependencies not clear'],
    recommendations: ['Split large items', 'Add missing dependencies'],
    summary: 'Plan needs improvement in structure',
    planFeedback: [],
  };

  it('includes iteration number', () => {
    const feedback = buildRefinementFeedback(1, mockAnalysis);
    expect(feedback).toContain('iteration="1"');
    expect(feedback).toContain(`max_iterations="${REFINEMENT_MAX_ITERATIONS}"`);
  });

  it('includes score and verdict', () => {
    const feedback = buildRefinementFeedback(1, mockAnalysis);
    expect(feedback).toContain('<score>65</score>');
    expect(feedback).toContain('<verdict>needs_revision</verdict>');
  });

  it('includes criteria assessments', () => {
    const feedback = buildRefinementFeedback(1, mockAnalysis);
    expect(feedback).toContain('criterion name="coverage"');
    expect(feedback).toContain('score="70"');
    expect(feedback).toContain('Good coverage but missing edge cases');
  });

  it('includes weaknesses', () => {
    const feedback = buildRefinementFeedback(1, mockAnalysis);
    expect(feedback).toContain('<weakness>Too few plan items</weakness>');
    expect(feedback).toContain('<weakness>Dependencies not clear</weakness>');
  });

  it('includes recommendations', () => {
    const feedback = buildRefinementFeedback(1, mockAnalysis);
    expect(feedback).toContain('<recommendation>Split large items</recommendation>');
    expect(feedback).toContain('<recommendation>Add missing dependencies</recommendation>');
  });

  it('includes revision instructions', () => {
    const feedback = buildRefinementFeedback(1, mockAnalysis);
    expect(feedback).toContain('Revise the execution plan');
    expect(feedback).toContain('lowest-scoring');
  });
});
