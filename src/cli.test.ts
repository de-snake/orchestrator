import { describe, it, expect } from 'vitest';
import { computeWaves, type PlanItem, type AnalysisOutput } from './core/agent-formats.js';
import { buildRefinementFeedback } from './constants/tuning.js';

function makePlan(id: string, prerequisites: string[] = [], complexity: 'low' | 'medium' | 'high' = 'low'): PlanItem {
  return {
    id,
    title: `Plan ${id}`,
    description: `Description for ${id}`,
    executorType: 'writer',
    prerequisites,
    complexity,
    acceptanceCriteria: ['Done'],
  };
}

describe('computeWaves', () => {
  it('assigns wave 0 to items with no prerequisites', () => {
    const plans = [makePlan('p1'), makePlan('p2'), makePlan('p3')];
    const result = computeWaves(plans);

    expect(result).toHaveLength(3);
    expect(result[0].wave).toBe(0);
    expect(result[1].wave).toBe(0);
    expect(result[2].wave).toBe(0);
  });

  it('assigns sequential waves to linear dependencies', () => {
    const plans = [
      makePlan('p1'),
      makePlan('p2', ['p1']),
      makePlan('p3', ['p2']),
    ];
    const result = computeWaves(plans);

    expect(result[0].wave).toBe(0);
    expect(result[1].wave).toBe(1);
    expect(result[2].wave).toBe(2);
  });

  it('handles diamond dependencies correctly', () => {
    //   p1
    //  / \
    // p2  p3
    //  \ /
    //   p4
    const plans = [
      makePlan('p1'),
      makePlan('p2', ['p1']),
      makePlan('p3', ['p1']),
      makePlan('p4', ['p2', 'p3']),
    ];
    const result = computeWaves(plans);

    expect(result[0].wave).toBe(0); // p1
    expect(result[1].wave).toBe(1); // p2
    expect(result[2].wave).toBe(1); // p3
    expect(result[3].wave).toBe(2); // p4
  });

  it('throws on cyclic dependencies', () => {
    const plans = [
      makePlan('p1', ['p2']),
      makePlan('p2', ['p1']),
    ];
    expect(() => computeWaves(plans)).toThrow('Cycle detected');
  });

  it('handles unknown prerequisites gracefully', () => {
    const plans = [
      makePlan('p1', ['unknown']),
    ];
    const result = computeWaves(plans);
    // Unknown prereq treated as wave -1, so p1 is wave 0
    expect(result[0].wave).toBe(0);
  });

  it('handles empty input', () => {
    const result = computeWaves([]);
    expect(result).toEqual([]);
  });

  it('preserves all original plan fields', () => {
    const plans = [makePlan('p1')];
    const result = computeWaves(plans);

    expect(result[0].id).toBe('p1');
    expect(result[0].title).toBe('Plan p1');
    expect(result[0].description).toBe('Description for p1');
    expect(result[0].executorType).toBe('writer');
    expect(result[0].acceptanceCriteria).toEqual(['Done']);
  });
});

// --- buildRefinementFeedback tests ---

function makeAnalysis(overrides: Partial<AnalysisOutput> = {}): AnalysisOutput {
  return {
    overallScore: 62,
    verdict: 'needs_revision',
    criteria: [
      { name: 'coverage', score: 45, assessment: 'Missing API integration aspects' },
      { name: 'granularity', score: 70, assessment: 'Items are reasonable size' },
    ],
    planFeedback: [],
    strengths: ['Good structure'],
    weaknesses: ['No error handling plan items', 'Missing integration tests'],
    recommendations: ['Add dedicated error handling items', 'Include integration test plan'],
    summary: 'Plan needs improvement',
    ...overrides,
  };
}

describe('buildRefinementFeedback', () => {
  it('includes per-criterion scores with name, score, and assessment', () => {
    const result = buildRefinementFeedback(1, makeAnalysis());

    expect(result).toContain('<criterion name="coverage" score="45">Missing API integration aspects</criterion>');
    expect(result).toContain('<criterion name="granularity" score="70">Items are reasonable size</criterion>');
  });

  it('includes all weaknesses', () => {
    const result = buildRefinementFeedback(1, makeAnalysis());

    expect(result).toContain('<weakness>No error handling plan items</weakness>');
    expect(result).toContain('<weakness>Missing integration tests</weakness>');
  });

  it('includes all recommendations', () => {
    const result = buildRefinementFeedback(1, makeAnalysis());

    expect(result).toContain('<recommendation>Add dedicated error handling items</recommendation>');
    expect(result).toContain('<recommendation>Include integration test plan</recommendation>');
  });

  it('shows iteration number and max iterations', () => {
    const result = buildRefinementFeedback(2, makeAnalysis());

    expect(result).toContain('iteration="2"');
    expect(result).toContain('max_iterations="3"');
  });

  it('shows overall score and verdict', () => {
    const result = buildRefinementFeedback(1, makeAnalysis());

    expect(result).toContain('<score>62</score>');
    expect(result).toContain('<verdict>needs_revision</verdict>');
  });

  it('includes revision instructions', () => {
    const result = buildRefinementFeedback(1, makeAnalysis());

    expect(result).toContain('Revise the execution plan');
    expect(result).toContain('lowest-scoring');
    expect(result).toContain('complete revised plan');
  });

  it('handles empty weaknesses and recommendations', () => {
    const result = buildRefinementFeedback(1, makeAnalysis({
      weaknesses: [],
      recommendations: [],
    }));

    expect(result).toContain('<weaknesses>');
    expect(result).toContain('</weaknesses>');
    expect(result).not.toContain('<weakness>');
    expect(result).toContain('<recommendations>');
    expect(result).toContain('</recommendations>');
    expect(result).not.toContain('<recommendation>');
  });

  it('handles empty criteria', () => {
    const result = buildRefinementFeedback(1, makeAnalysis({ criteria: [] }));

    expect(result).toContain('<criteria>');
    expect(result).toContain('</criteria>');
    expect(result).not.toContain('<criterion');
  });

  it('wraps everything in previous_evaluation tags', () => {
    const result = buildRefinementFeedback(1, makeAnalysis());

    expect(result).toContain('<previous_evaluation iteration="1" max_iterations="3">');
    expect(result).toContain('</previous_evaluation>');
  });

  it('starts with improvement context message', () => {
    const result = buildRefinementFeedback(1, makeAnalysis());

    expect(result.startsWith('You previously generated an execution plan that needs improvement.')).toBe(true);
  });
});
