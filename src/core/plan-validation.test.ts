import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { validatePlan, validatePlanStructure, formatValidationFeedback } from './plan-validation.js';
import type { PlanItem } from './agent-formats.js';
import * as agentFormats from './agent-formats.js';

// Mock logger (resolveSpecialization imports it)
vi.mock('./logger.js', () => ({
  globalLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: vi.fn(),
  }),
}));

// ── Helper ──────────────────────────────────────────────────────────

function makePlanItem(overrides: Partial<PlanItem> = {}): PlanItem {
  return {
    id: 'p1',
    title: 'Test plan',
    description: 'A test plan item',
    executorType: 'refactor',
    prerequisites: [],
    complexity: 'medium',
    acceptanceCriteria: ['Must pass tests'],
    ...overrides,
  };
}

// ── Rule integration ────────────────────────────────────────────────

describe('validatePlan', () => {
  it('valid 3-item plan passes', () => {
    const plans = [
      makePlanItem({ id: 'p1', prerequisites: [] }),
      makePlanItem({ id: 'p2', prerequisites: ['p1'] }),
      makePlanItem({ id: 'p3', prerequisites: ['p1', 'p2'] }),
    ];
    const result = validatePlan(plans);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('empty plan array passes', () => {
    const result = validatePlan([]);
    expect(result.valid).toBe(true);
  });
});

// ── Rule 1: unique-ids ──────────────────────────────────────────────

describe('unique-ids', () => {
  it('duplicate IDs caught', () => {
    const plans = [
      makePlanItem({ id: 'p1' }),
      makePlanItem({ id: 'p1' }),
    ];
    const result = validatePlan(plans);
    expect(result.valid).toBe(false);
    const idErrors = result.errors.filter(e => e.rule === 'unique-ids');
    expect(idErrors.length).toBe(1);
    expect(idErrors[0].itemId).toBe('p1');
  });
});

// ── Rule 2: valid-prerequisites ─────────────────────────────────────

describe('valid-prerequisites', () => {
  it('self-referencing prereq caught', () => {
    const plans = [makePlanItem({ id: 'p1', prerequisites: ['p1'] })];
    const result = validatePlan(plans);
    const prereqErrors = result.errors.filter(e => e.rule === 'valid-prerequisites');
    expect(prereqErrors.length).toBe(1);
    expect(prereqErrors[0].message).toContain('lists itself');
  });

  it('unknown prereq ID caught', () => {
    const plans = [makePlanItem({ id: 'p1', prerequisites: ['p99'] })];
    const result = validatePlan(plans);
    const prereqErrors = result.errors.filter(e => e.rule === 'valid-prerequisites');
    expect(prereqErrors.length).toBe(1);
    expect(prereqErrors[0].message).toContain('unknown prerequisite');
  });
});

// ── Rule 3: acyclic-graph ───────────────────────────────────────────

describe('acyclic-graph', () => {
  it('cyclic A→B→A caught', () => {
    const plans = [
      makePlanItem({ id: 'a', prerequisites: ['b'] }),
      makePlanItem({ id: 'b', prerequisites: ['a'] }),
    ];
    const result = validatePlan(plans);
    const cycleErrors = result.errors.filter(e => e.rule === 'acyclic-graph');
    expect(cycleErrors.length).toBe(1);
    expect(cycleErrors[0].message).toContain('Cycle');
  });

  it('handles non-Error throw from computeWaves', () => {
    const spy = vi.spyOn(agentFormats, 'computeWaves').mockImplementationOnce(() => { throw 'string error'; });
    const result = validatePlan([makePlanItem()]);
    const cycleErrors = result.errors.filter(e => e.rule === 'acyclic-graph');
    expect(cycleErrors.length).toBe(1);
    expect(cycleErrors[0].message).toBe('string error');
    spy.mockRestore();
  });
});

// ── Rule 4: valid-executor-type ─────────────────────────────────────

describe('valid-executor-type', () => {
  it('unresolvable executor "xyzzy" caught', () => {
    const plans = [makePlanItem({ id: 'p1', executorType: 'xyzzy' })];
    const result = validatePlan(plans);
    const execErrors = result.errors.filter(e => e.rule === 'valid-executor-type');
    expect(execErrors.length).toBe(1);
    expect(execErrors[0].itemId).toBe('p1');
  });

  it('fuzzy executor "scpe" passes', () => {
    const plans = [makePlanItem({ id: 'p1', executorType: 'scpe' })];
    const result = validatePlan(plans);
    const execErrors = result.errors.filter(e => e.rule === 'valid-executor-type');
    expect(execErrors).toEqual([]);
  });

  it('alias executor "coder" passes', () => {
    const plans = [makePlanItem({ id: 'p1', executorType: 'coder' })];
    const result = validatePlan(plans);
    const execErrors = result.errors.filter(e => e.rule === 'valid-executor-type');
    expect(execErrors).toEqual([]);
  });

  it('all 8 canonical types pass', () => {
    const types = ['scope', 'architecture', 'stack', 'pitfalls', 'refactor', 'greenfield', 'testing', 'integration'];
    const plans = types.map((t, i) => makePlanItem({ id: `p${i}`, executorType: t }));
    const result = validatePlan(plans);
    const execErrors = result.errors.filter(e => e.rule === 'valid-executor-type');
    expect(execErrors).toEqual([]);
  });
});

// ── Rule 5: acceptance-criteria ─────────────────────────────────────

describe('acceptance-criteria', () => {
  it('empty acceptance criteria caught', () => {
    const plans = [makePlanItem({ id: 'p1', acceptanceCriteria: [] })];
    const result = validatePlan(plans);
    const acErrors = result.errors.filter(e => e.rule === 'acceptance-criteria');
    expect(acErrors.length).toBe(1);
    expect(acErrors[0].itemId).toBe('p1');
  });
});

// ── Multiple errors ─────────────────────────────────────────────────

describe('multiple errors', () => {
  it('reports errors from all rules at once', () => {
    const plans = [
      makePlanItem({ id: 'p1', executorType: 'xyzzy', acceptanceCriteria: [], prerequisites: ['p1'] }),
      makePlanItem({ id: 'p1', executorType: 'xyzzy', acceptanceCriteria: [] }),
    ];
    const result = validatePlan(plans);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(4);
    const rules = new Set(result.errors.map(e => e.rule));
    expect(rules.has('unique-ids')).toBe(true);
    expect(rules.has('valid-prerequisites')).toBe(true);
    expect(rules.has('valid-executor-type')).toBe(true);
    expect(rules.has('acceptance-criteria')).toBe(true);
  });
});

// ── formatValidationFeedback ────────────────────────────────────────

describe('formatValidationFeedback', () => {
  it('returns empty string for valid result', () => {
    const result = validatePlan([makePlanItem()]);
    expect(formatValidationFeedback(result)).toBe('');
  });

  it('includes item ID prefix when present', () => {
    const result = validatePlan([makePlanItem({ id: 'p1', acceptanceCriteria: [] })]);
    const feedback = formatValidationFeedback(result);
    expect(feedback).toContain('[p1]');
  });

  it('includes [plan] prefix when no item ID', () => {
    const plans = [
      makePlanItem({ id: 'a', prerequisites: ['b'] }),
      makePlanItem({ id: 'b', prerequisites: ['a'] }),
    ];
    const result = validatePlan(plans);
    const feedback = formatValidationFeedback(result);
    expect(feedback).toContain('[plan]');
  });

  it('includes STRUCTURAL VALIDATION FAILED header', () => {
    const result = validatePlan([makePlanItem({ id: 'p1', acceptanceCriteria: [] })]);
    const feedback = formatValidationFeedback(result);
    expect(feedback).toContain('STRUCTURAL VALIDATION FAILED');
  });
});

// ── Rule 6: Deliverable conflicts ─────────────────────────────────

describe('Rule 6: deliverable conflicts', () => {
  it('passes when no deliverables assigned', () => {
    const plans = [
      makePlanItem({ id: 'p1', wave: 0 }),
      makePlanItem({ id: 'p2', wave: 0 }),
    ];
    const result = validatePlan(plans);
    expect(result.errors.filter(e => e.rule === 'deliverable-conflict')).toHaveLength(0);
  });

  it('passes when shared deliverables are in different waves', () => {
    const plans = [
      makePlanItem({ id: 'p1', wave: 0, deliverable: 'shared.md' }),
      makePlanItem({ id: 'p2', wave: 1, deliverable: 'shared.md', prerequisites: ['p1'] }),
    ];
    const result = validatePlan(plans);
    expect(result.errors.filter(e => e.rule === 'deliverable-conflict')).toHaveLength(0);
  });

  it('fails when shared deliverables are in the same wave', () => {
    const plans = [
      makePlanItem({ id: 'p1', wave: 0, deliverable: 'shared.md' }),
      makePlanItem({ id: 'p2', wave: 0, deliverable: 'shared.md' }),
    ];
    const result = validatePlan(plans);
    const conflicts = result.errors.filter(e => e.rule === 'deliverable-conflict');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].message).toContain('p1');
    expect(conflicts[0].message).toContain('p2');
    expect(conflicts[0].message).toContain('shared.md');
    expect(conflicts[0].message).toContain('wave 0');
  });

  it('passes when different deliverables are in the same wave', () => {
    const plans = [
      makePlanItem({ id: 'p1', wave: 0, deliverable: 'file-a.md' }),
      makePlanItem({ id: 'p2', wave: 0, deliverable: 'file-b.md' }),
    ];
    const result = validatePlan(plans);
    expect(result.errors.filter(e => e.rule === 'deliverable-conflict')).toHaveLength(0);
  });

  it('only one plan has a deliverable — no conflict', () => {
    const plans = [
      makePlanItem({ id: 'p1', wave: 0, deliverable: 'output.md' }),
      makePlanItem({ id: 'p2', wave: 0 }),
    ];
    const result = validatePlan(plans);
    expect(result.errors.filter(e => e.rule === 'deliverable-conflict')).toHaveLength(0);
  });
});

// ── validatePlanStructure ─────────────────────────────────────────────

describe('validatePlanStructure', () => {
  it('does not reject executorType: "pending"', () => {
    const plans = [
      makePlanItem({ id: 'p1', executorType: 'pending' }),
      makePlanItem({ id: 'p2', executorType: 'pending', prerequisites: ['p1'] }),
    ];
    const result = validatePlanStructure(plans);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('still checks all other rules', () => {
    const plans = [
      makePlanItem({ id: 'p1', executorType: 'pending', acceptanceCriteria: [], prerequisites: ['p1'] }),
      makePlanItem({ id: 'p1', executorType: 'pending', acceptanceCriteria: [] }),
    ];
    const result = validatePlanStructure(plans);
    expect(result.valid).toBe(false);
    const rules = new Set(result.errors.map(e => e.rule));
    expect(rules.has('unique-ids')).toBe(true);
    expect(rules.has('valid-prerequisites')).toBe(true);
    expect(rules.has('acceptance-criteria')).toBe(true);
    // Does NOT include valid-executor-type
    expect(rules.has('valid-executor-type')).toBe(false);
  });

  it('catches cycles just like validatePlan', () => {
    const plans = [
      makePlanItem({ id: 'a', executorType: 'pending', prerequisites: ['b'] }),
      makePlanItem({ id: 'b', executorType: 'pending', prerequisites: ['a'] }),
    ];
    const result = validatePlanStructure(plans);
    const cycleErrors = result.errors.filter(e => e.rule === 'acyclic-graph');
    expect(cycleErrors.length).toBe(1);
  });

  it('catches deliverable conflicts', () => {
    const plans = [
      makePlanItem({ id: 'p1', executorType: 'pending', wave: 0, deliverable: 'shared.md' }),
      makePlanItem({ id: 'p2', executorType: 'pending', wave: 0, deliverable: 'shared.md' }),
    ];
    const result = validatePlanStructure(plans);
    const conflicts = result.errors.filter(e => e.rule === 'deliverable-conflict');
    expect(conflicts).toHaveLength(1);
  });
});
