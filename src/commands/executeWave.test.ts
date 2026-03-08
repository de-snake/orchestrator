import { describe, it, expect } from 'vitest';
import {
  determineWaveStatus,
  determineOverallStatus,
  identifyFailedPlans,
  extractPlanFeedback,
  buildToolConstraints,
} from './executeWave.js';
import type {
  PlanExecutionRecord,
  WaveResult,
  AnalysisOutput,
} from '../core/agent-formats.js';

// ── Status helpers ───────────────────────────────────────────────────

function makePlanResult(overrides: Partial<PlanExecutionRecord> = {}): PlanExecutionRecord {
  return {
    planId: 'p1',
    title: 'Test plan',
    executorType: 'writer',
    status: 'completed',
    artifactName: 'exec-p1',
    retries: 0,
    evaluations: [],
    costUsd: 0,
    durationMs: 0,
    ...overrides,
  };
}

describe('determineWaveStatus', () => {
  it('returns completed when all plans completed', () => {
    const results = [
      makePlanResult({ planId: 'p1', status: 'completed' }),
      makePlanResult({ planId: 'p2', status: 'completed' }),
    ];
    expect(determineWaveStatus(results)).toBe('completed');
  });

  it('returns failed when all plans failed', () => {
    const results = [
      makePlanResult({ planId: 'p1', status: 'failed' }),
      makePlanResult({ planId: 'p2', status: 'failed' }),
    ];
    expect(determineWaveStatus(results)).toBe('failed');
  });

  it('returns partial when some completed and some failed', () => {
    const results = [
      makePlanResult({ planId: 'p1', status: 'completed' }),
      makePlanResult({ planId: 'p2', status: 'failed' }),
    ];
    expect(determineWaveStatus(results)).toBe('partial');
  });

  it('returns failed for single failed plan', () => {
    const results = [
      makePlanResult({ planId: 'p1', status: 'failed' }),
    ];
    expect(determineWaveStatus(results)).toBe('failed');
  });

  it('returns completed for single completed plan', () => {
    const results = [
      makePlanResult({ planId: 'p1', status: 'completed' }),
    ];
    expect(determineWaveStatus(results)).toBe('completed');
  });
});

describe('determineOverallStatus', () => {
  it('returns success when all waves completed', () => {
    const waves: WaveResult[] = [
      { wave: 0, status: 'completed', planResults: [] },
      { wave: 1, status: 'completed', planResults: [] },
    ];
    expect(determineOverallStatus(waves)).toBe('success');
  });

  it('returns failed when all waves failed', () => {
    const waves: WaveResult[] = [
      { wave: 0, status: 'failed', planResults: [] },
    ];
    expect(determineOverallStatus(waves)).toBe('failed');
  });

  it('returns partial when mixed wave statuses', () => {
    const waves: WaveResult[] = [
      { wave: 0, status: 'completed', planResults: [] },
      { wave: 1, status: 'partial', planResults: [] },
    ];
    expect(determineOverallStatus(waves)).toBe('partial');
  });

  it('returns partial when one wave completed and one failed', () => {
    const waves: WaveResult[] = [
      { wave: 0, status: 'completed', planResults: [] },
      { wave: 1, status: 'failed', planResults: [] },
    ];
    expect(determineOverallStatus(waves)).toBe('partial');
  });
});

// ── identifyFailedPlans ──────────────────────────────────────────────

describe('identifyFailedPlans', () => {
  const completedPlans: PlanExecutionRecord[] = [
    makePlanResult({ planId: 'p1' }),
    makePlanResult({ planId: 'p2' }),
    makePlanResult({ planId: 'p3' }),
  ];

  it('identifies plans mentioned in weaknesses (fallback)', () => {
    const analysis: AnalysisOutput = {
      overallScore: 60,
      verdict: 'fail',
      criteria: [],
      planFeedback: [],
      strengths: [],
      weaknesses: ['p1 did not meet acceptance criteria', 'p3 output was incomplete'],
      recommendations: [],
      summary: 'Two plans need improvement.',
    };

    const failed = identifyFailedPlans(analysis, completedPlans);
    expect(failed).toContain('p1');
    expect(failed).toContain('p3');
    expect(failed).not.toContain('p2');
  });

  it('identifies plans mentioned in summary (fallback)', () => {
    const analysis: AnalysisOutput = {
      overallScore: 60,
      verdict: 'fail',
      criteria: [],
      planFeedback: [],
      strengths: [],
      weaknesses: [],
      recommendations: [],
      summary: 'Plan p2 needs rework.',
    };

    const failed = identifyFailedPlans(analysis, completedPlans);
    expect(failed).toContain('p2');
  });

  it('identifies plans mentioned in recommendations (fallback)', () => {
    const analysis: AnalysisOutput = {
      overallScore: 60,
      verdict: 'fail',
      criteria: [],
      planFeedback: [],
      strengths: [],
      weaknesses: [],
      recommendations: ['Retry p1 with clearer instructions'],
      summary: 'Needs improvement.',
    };

    const failed = identifyFailedPlans(analysis, completedPlans);
    expect(failed).toContain('p1');
  });

  it('returns all plans when no specific IDs mentioned (fallback)', () => {
    const analysis: AnalysisOutput = {
      overallScore: 60,
      verdict: 'fail',
      criteria: [],
      planFeedback: [],
      strengths: [],
      weaknesses: ['Overall quality is low'],
      recommendations: [],
      summary: 'Needs improvement.',
    };

    const failed = identifyFailedPlans(analysis, completedPlans);
    expect(failed).toEqual(['p1', 'p2', 'p3']);
  });

  it('prefers structured planFeedback scores over string matching', () => {
    const analysis: AnalysisOutput = {
      overallScore: 60,
      verdict: 'fail',
      criteria: [],
      planFeedback: [
        { planId: 'p1', score: 90, strengths: [], weaknesses: [], recommendations: [], assessment: 'Good' },
        { planId: 'p2', score: 40, strengths: [], weaknesses: ['Bad'], recommendations: [], assessment: 'Fail' },
        { planId: 'p3', score: 50, strengths: [], weaknesses: ['Weak'], recommendations: [], assessment: 'Fail' },
      ],
      strengths: [],
      weaknesses: ['p1 mentioned here but should not be retried'],
      recommendations: [],
      summary: 'Mixed results.',
    };

    const failed = identifyFailedPlans(analysis, completedPlans);
    // p1 has score 90 (pass for output threshold 85), p2 and p3 are below
    expect(failed).toContain('p2');
    expect(failed).toContain('p3');
    expect(failed).not.toContain('p1');
  });

  it('falls back to string matching when all planFeedback scores pass', () => {
    const analysis: AnalysisOutput = {
      overallScore: 60,
      verdict: 'fail',
      criteria: [],
      planFeedback: [
        { planId: 'p1', score: 90, strengths: [], weaknesses: [], recommendations: [], assessment: 'OK' },
        { planId: 'p2', score: 88, strengths: [], weaknesses: [], recommendations: [], assessment: 'OK' },
      ],
      strengths: [],
      weaknesses: ['p3 was terrible'],
      recommendations: [],
      summary: 'Overall below threshold.',
    };

    const failed = identifyFailedPlans(analysis, completedPlans);
    // All planFeedback scores pass, so falls back to string matching
    expect(failed).toContain('p3');
  });
});

// ── extractPlanFeedback ──────────────────────────────────────────────

describe('extractPlanFeedback', () => {
  it('returns structured per-plan feedback when available', () => {
    const analysis: AnalysisOutput = {
      overallScore: 60,
      verdict: 'fail',
      criteria: [],
      planFeedback: [
        {
          planId: 'p1',
          score: 45,
          strengths: ['Good structure'],
          weaknesses: ['Missing content', 'Off-topic'],
          recommendations: ['Focus on requirements'],
          assessment: 'Needs significant rework.',
        },
      ],
      strengths: [],
      weaknesses: [],
      recommendations: [],
      summary: 'Overall poor.',
    };

    const feedback = extractPlanFeedback(analysis, 'p1');
    expect(feedback).toContain('Score: 45/100.');
    expect(feedback).toContain('Strengths: Good structure');
    expect(feedback).toContain('Weaknesses: Missing content; Off-topic');
    expect(feedback).toContain('Recommendations: Focus on requirements');
    expect(feedback).toContain('Needs significant rework.');
  });

  it('falls back to wave-level feedback when plan not in planFeedback', () => {
    const analysis: AnalysisOutput = {
      overallScore: 55,
      verdict: 'fail',
      criteria: [{ name: 'quality', score: 55, assessment: 'Below standard' }],
      planFeedback: [],
      strengths: ['Some good parts'],
      weaknesses: ['Major gaps'],
      recommendations: ['Try harder'],
      summary: 'Overall poor quality.',
    };

    const feedback = extractPlanFeedback(analysis, 'p1');
    expect(feedback).toContain('Score: 55/100.');
    expect(feedback).toContain('Assessments: quality (55/100): Below standard');
    expect(feedback).toContain('Strengths: Some good parts');
    expect(feedback).toContain('Weaknesses: Major gaps');
    expect(feedback).toContain('Recommendations: Try harder');
    expect(feedback).toContain('Overall poor quality.');
  });

  it('falls back when planFeedback exists but not for this plan', () => {
    const analysis: AnalysisOutput = {
      overallScore: 60,
      verdict: 'fail',
      criteria: [],
      planFeedback: [
        { planId: 'p2', score: 40, strengths: [], weaknesses: [], recommendations: [], assessment: 'Bad' },
      ],
      strengths: [],
      weaknesses: ['General weakness'],
      recommendations: [],
      summary: 'Not great.',
    };

    const feedback = extractPlanFeedback(analysis, 'p1');
    expect(feedback).toContain('Score: 60/100.');
    expect(feedback).toContain('Weaknesses: General weakness');
    expect(feedback).toContain('Not great.');
  });
});

// ── waveFeedback construction (mirrors executeWave.ts retry logic) ───

/**
 * This helper replicates the waveFeedback construction from executeWave.ts
 * so we can unit-test the formatting without mocking the full execution pipeline.
 */
function buildWaveFeedback(analysis: AnalysisOutput | null): string {
  return analysis
    ? [
        `Score: ${analysis.overallScore}/100.`,
        analysis.weaknesses?.length
          ? `Weaknesses: ${analysis.weaknesses.join('; ')}`
          : '',
        analysis.recommendations?.length
          ? `Fix: ${analysis.recommendations.join('; ')}`
          : '',
        analysis.strengths?.length
          ? `Preserve: ${analysis.strengths.join('; ')}`
          : '',
      ].filter(Boolean).join('\n')
    : 'Quality gate failed.';
}

describe('waveFeedback construction', () => {
  it('includes weaknesses, recommendations, and strengths', () => {
    const analysis: AnalysisOutput = {
      overallScore: 62,
      verdict: 'fail',
      criteria: [],
      planFeedback: [],
      strengths: ['Good structure', 'Clear headings'],
      weaknesses: ['Missing coverage', 'Inconsistent naming'],
      recommendations: ['Add unit tests', 'Follow naming convention'],
      summary: 'Plan has coverage gaps.',
    };

    const feedback = buildWaveFeedback(analysis);
    expect(feedback).toContain('Score: 62/100.');
    expect(feedback).toContain('Weaknesses: Missing coverage; Inconsistent naming');
    expect(feedback).toContain('Fix: Add unit tests; Follow naming convention');
    expect(feedback).toContain('Preserve: Good structure; Clear headings');
  });

  it('omits empty sections without blank lines', () => {
    const analysis: AnalysisOutput = {
      overallScore: 70,
      verdict: 'fail',
      criteria: [],
      planFeedback: [],
      strengths: [],
      weaknesses: ['Only weakness'],
      recommendations: [],
      summary: 'Needs work.',
    };

    const feedback = buildWaveFeedback(analysis);
    expect(feedback).toBe('Score: 70/100.\nWeaknesses: Only weakness');
    expect(feedback).not.toContain('Fix:');
    expect(feedback).not.toContain('Preserve:');
  });

  it('falls back to plain message when analysis is null', () => {
    const feedback = buildWaveFeedback(null);
    expect(feedback).toBe('Quality gate failed.');
  });

  it('produces only score when all arrays are empty', () => {
    const analysis: AnalysisOutput = {
      overallScore: 50,
      verdict: 'fail',
      criteria: [],
      planFeedback: [],
      strengths: [],
      weaknesses: [],
      recommendations: [],
      summary: 'Bad.',
    };

    const feedback = buildWaveFeedback(analysis);
    expect(feedback).toBe('Score: 50/100.');
  });
});

// ── buildToolConstraints ─────────────────────────────────────────────

describe('buildToolConstraints', () => {
  it('lists allowed tools and denied tools', () => {
    const result = buildToolConstraints(['Read', 'Grep', 'Glob']);
    expect(result).toContain('ONLY these tools: Read, Grep, Glob');
    expect(result).toContain('Do NOT attempt to use:');
    expect(result).toContain('Write');
    expect(result).toContain('Edit');
    expect(result).toContain('Bash');
  });

  it('includes gap documentation instruction', () => {
    const result = buildToolConstraints(['Read']);
    expect(result).toContain('document the gap and move on');
  });

  it('handles full tool set (no denied)', () => {
    const all = [
      'Read', 'Write', 'Edit', 'Grep', 'Glob', 'Bash', 'LS', 'WebSearch', 'WebFetch', 'Context7',
      'mcp__context7__resolve-library-id', 'mcp__context7__query-docs',
      'mcp__codealive_gearbox__codebase_search', 'mcp__codealive_gearbox__codebase_consultant', 'mcp__codealive_gearbox__get_data_sources',
    ];
    const result = buildToolConstraints(all);
    expect(result).toContain('ONLY these tools:');
    expect(result).not.toContain('Do NOT attempt to use:');
  });

  it('handles empty allowed list', () => {
    const result = buildToolConstraints([]);
    expect(result).toContain('ONLY these tools: ');
    expect(result).toContain('Do NOT attempt to use:');
    expect(result).toContain('Read');
    expect(result).toContain('Context7');
  });

  it('handles tools not in ALL_KNOWN_TOOLS', () => {
    const result = buildToolConstraints(['Read', 'CustomMcpTool']);
    expect(result).toContain('ONLY these tools: Read, CustomMcpTool');
    // CustomMcpTool is not in ALL_KNOWN_TOOLS so all known tools except Read are denied
    expect(result).toContain('Do NOT attempt to use:');
    expect(result).toContain('Write');
    expect(result).not.toContain('Do NOT attempt to use: Read');
  });
});
