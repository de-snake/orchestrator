import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/logger.js', () => ({
  globalLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: vi.fn() }),
}));

import {
  getCriteriaSet,
  formatCriteriaForPrompt,
  calculateWeightedScore,
  getVerdict,
  listCriteriaSets,
  CRITERIA_SETS,
  ATOMIZER_FEEDBACK_FORMAT,
  EVIDENCE_REQUIREMENTS,
  SCORE_INFLATION_MITIGATION,
} from './evaluation.js';

describe('getCriteriaSet', () => {
  it('returns criteria set by name', () => {
    const set = getCriteriaSet('research');
    expect(set).toBeDefined();
    expect(set?.name).toBe('Research Quality');
    expect(set?.passingScore).toBe(70);
  });

  it('returns undefined for unknown name', () => {
    const set = getCriteriaSet('nonexistent');
    expect(set).toBeUndefined();
  });
});

describe('formatCriteriaForPrompt', () => {
  it('formats criteria set for prompt inclusion', () => {
    const formatted = formatCriteriaForPrompt('research');

    expect(formatted).toContain('## Evaluation: Research Quality');
    expect(formatted).toContain('Passing Score: 70/100');
    expect(formatted).toContain('### relevance (30%)');
    expect(formatted).toContain('### completeness (25%)');
    expect(formatted).toContain('### accuracy (25%)');
    expect(formatted).toContain('### actionability (20%)');
    expect(formatted).toContain('## Scoring Methodology (G-Eval)');
    expect(formatted).toContain('3 = adequate');
  });

  it('returns empty string for unknown set', () => {
    const formatted = formatCriteriaForPrompt('nonexistent');
    expect(formatted).toBe('');
  });
});

describe('calculateWeightedScore', () => {
  it('calculates weighted average', () => {
    const scores = {
      relevance: 100, // 30% weight
      completeness: 80, // 25% weight
      accuracy: 80, // 25% weight
      actionability: 60, // 20% weight
    };

    // (100*30 + 80*25 + 80*25 + 60*20) / 100 = (3000 + 2000 + 2000 + 1200) / 100 = 82
    const score = calculateWeightedScore('research', scores);
    expect(score).toBe(82);
  });

  it('handles partial scores', () => {
    const scores = {
      relevance: 100, // 30% weight
      completeness: 80, // 25% weight
    };

    // (100*30 + 80*25) / (30 + 25) = (3000 + 2000) / 55 = 90.9...
    const score = calculateWeightedScore('research', scores);
    expect(score).toBeCloseTo(90.91, 1);
  });

  it('returns 0 for unknown criteria set', () => {
    const score = calculateWeightedScore('nonexistent', { foo: 100 });
    expect(score).toBe(0);
  });

  it('returns 0 for empty scores', () => {
    const score = calculateWeightedScore('research', {});
    expect(score).toBe(0);
  });
});

describe('getVerdict', () => {
  it('returns pass when score meets passing threshold', () => {
    expect(getVerdict('research', 70)).toBe('pass');
    expect(getVerdict('research', 85)).toBe('pass');
    expect(getVerdict('plan', 80)).toBe('pass');
  });

  it('returns needs_revision when score is within 15 of passing', () => {
    expect(getVerdict('research', 60)).toBe('needs_revision');
    expect(getVerdict('research', 55)).toBe('needs_revision');
    expect(getVerdict('plan', 70)).toBe('needs_revision');
  });

  it('returns fail when score is too low', () => {
    expect(getVerdict('research', 54)).toBe('fail');
    expect(getVerdict('research', 30)).toBe('fail');
    expect(getVerdict('plan', 64)).toBe('fail');
  });

  it('uses default threshold for unknown set', () => {
    expect(getVerdict('nonexistent', 70)).toBe('pass');
    expect(getVerdict('nonexistent', 69)).toBe('fail');
  });
});

describe('listCriteriaSets', () => {
  it('returns all criteria set names', () => {
    const names = listCriteriaSets();

    expect(names).toContain('research');
    expect(names).toContain('briefing');
    expect(names).toContain('plan');
    expect(names).toContain('output');
    expect(names).toContain('prompt');
    expect(names).toContain('execution_plan');
    expect(names).toContain('research_wave');
    expect(names).toContain('coding_wave');
    expect(names).toContain('mixed_wave');
  });
});

describe('CRITERIA_SETS', () => {
  it('all sets have weights that sum to 100', () => {
    for (const [name, set] of Object.entries(CRITERIA_SETS)) {
      const totalWeight = set.criteria.reduce((sum, c) => sum + c.weight, 0);
      expect(totalWeight, `${name} weights should sum to 100`).toBe(100);
    }
  });

  it('all sets have positive passing scores', () => {
    for (const [name, set] of Object.entries(CRITERIA_SETS)) {
      expect(set.passingScore, `${name} should have positive passing score`).toBeGreaterThan(0);
      expect(set.passingScore, `${name} passing score should be <= 100`).toBeLessThanOrEqual(100);
    }
  });

  it('all criteria have descriptions', () => {
    for (const [name, set] of Object.entries(CRITERIA_SETS)) {
      for (const criterion of set.criteria) {
        expect(criterion.description, `${name}.${criterion.name} should have description`).toBeTruthy();
      }
    }
  });
});

describe('execution_plan level descriptions', () => {
  it('all 5 criteria have levels with keys 1-5', () => {
    const set = CRITERIA_SETS.execution_plan;
    expect(set.criteria).toHaveLength(5);

    for (const criterion of set.criteria) {
      expect(criterion.levels, `${criterion.name} should have levels`).toBeDefined();
      for (const key of [1, 2, 3, 4, 5] as const) {
        expect(criterion.levels![key], `${criterion.name} level ${key} should be a non-empty string`).toBeTruthy();
      }
    }
  });
});

describe('level rendering in format output', () => {
  it('execution_plan format contains level descriptions', () => {
    const formatted = formatCriteriaForPrompt('execution_plan');

    expect(formatted).toContain('1/5:');
    expect(formatted).toContain('2/5:');
    expect(formatted).toContain('3/5:');
    expect(formatted).toContain('4/5:');
    expect(formatted).toContain('5/5:');
  });

  it('criteria without levels do not render level descriptions', () => {
    const formatted = formatCriteriaForPrompt('output');

    expect(formatted).not.toContain('1/5:');
    expect(formatted).toContain('### correctness (30%)');
  });
});

describe('ATOMIZER_FEEDBACK_FORMAT', () => {
  it('is non-empty and contains expected XML tags', () => {
    expect(ATOMIZER_FEEDBACK_FORMAT).toBeTruthy();
    expect(ATOMIZER_FEEDBACK_FORMAT).toContain('<analysis>');
    expect(ATOMIZER_FEEDBACK_FORMAT).toContain('<overall_score>');
    expect(ATOMIZER_FEEDBACK_FORMAT).toContain('<verdict>');
    expect(ATOMIZER_FEEDBACK_FORMAT).toContain('<criteria>');
    expect(ATOMIZER_FEEDBACK_FORMAT).toContain('<strengths>');
    expect(ATOMIZER_FEEDBACK_FORMAT).toContain('<weaknesses>');
    expect(ATOMIZER_FEEDBACK_FORMAT).toContain('<recommendations>');
    expect(ATOMIZER_FEEDBACK_FORMAT).toContain('<summary>');
  });
});

describe('wave-type criteria sets', () => {
  it('research_wave exists with passing score 70', () => {
    const set = CRITERIA_SETS.research_wave;
    expect(set).toBeDefined();
    expect(set.name).toBe('Research Wave Quality');
    expect(set.passingScore).toBe(70);
  });

  it('coding_wave exists with passing score 80', () => {
    const set = CRITERIA_SETS.coding_wave;
    expect(set).toBeDefined();
    expect(set.name).toBe('Coding Wave Quality');
    expect(set.passingScore).toBe(80);
  });

  it('mixed_wave exists with passing score 75', () => {
    const set = CRITERIA_SETS.mixed_wave;
    expect(set).toBeDefined();
    expect(set.name).toBe('Mixed Wave Quality');
    expect(set.passingScore).toBe(75);
  });

  it.each(['research_wave', 'coding_wave', 'mixed_wave'] as const)('%s criteria weights sum to 100', (setName) => {
    const set = CRITERIA_SETS[setName];
    const totalWeight = set.criteria.reduce((sum, c) => sum + c.weight, 0);
    expect(totalWeight).toBe(100);
  });

  it.each(['research_wave', 'coding_wave', 'mixed_wave'] as const)('%s all criteria have levels 1-5', (setName) => {
    const set = CRITERIA_SETS[setName];
    for (const criterion of set.criteria) {
      expect(criterion.levels, `${criterion.name} should have levels`).toBeDefined();
      for (const key of [1, 2, 3, 4, 5] as const) {
        expect(criterion.levels![key], `${criterion.name} level ${key} should be a non-empty string`).toBeTruthy();
      }
    }
  });
});

describe('formatCriteriaForPrompt for wave sets', () => {
  it('research_wave includes level descriptions', () => {
    const formatted = formatCriteriaForPrompt('research_wave');
    expect(formatted).toContain('1/5:');
    expect(formatted).toContain('5/5:');
    expect(formatted).toContain('### relevance (30%)');
  });

  it('research_wave includes evidence requirements', () => {
    const formatted = formatCriteriaForPrompt('research_wave');
    expect(formatted).toContain('EVIDENCE REQUIREMENTS');
    expect(formatted).toContain('verbatim quotes');
  });

  it('research_wave includes scoring methodology', () => {
    const formatted = formatCriteriaForPrompt('research_wave');
    expect(formatted).toContain('SCORING METHODOLOGY');
    expect(formatted).toContain('Categorical 1-5');
  });

  it('non-wave sets do NOT include evidence requirements or scoring methodology', () => {
    const formatted = formatCriteriaForPrompt('output');
    expect(formatted).not.toContain('EVIDENCE REQUIREMENTS');
    expect(formatted).not.toContain('SCORING METHODOLOGY');
  });
});

describe('constants sanity', () => {
  it('EVIDENCE_REQUIREMENTS contains key phrases', () => {
    expect(EVIDENCE_REQUIREMENTS).toContain('verbatim quotes');
    expect(EVIDENCE_REQUIREMENTS).toContain('capped at 2/5');
    expect(EVIDENCE_REQUIREMENTS).toContain('High scores (4-5)');
  });

  it('SCORE_INFLATION_MITIGATION contains key phrases', () => {
    expect(SCORE_INFLATION_MITIGATION).toContain('Categorical 1-5');
    expect(SCORE_INFLATION_MITIGATION).toContain('rubric-anchored');
    expect(SCORE_INFLATION_MITIGATION).toContain('3 represents adequate');
    expect(SCORE_INFLATION_MITIGATION).toContain('10%');
  });
});
