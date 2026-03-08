import { describe, it, expect } from 'vitest';
import {
  mergeDeliverableAssignments,
} from './deliverable-setter.js';
import type {
  ExecutionPlanOutput,
  DeliverableAssignment,
} from './agent-formats.js';

describe('mergeDeliverableAssignments', () => {
  const basePlan: ExecutionPlanOutput = {
    summary: 'Test plan',
    plans: [
      {
        id: 'p1', title: 'Research data model', description: 'Research',
        executorType: 'scope', prerequisites: [], complexity: 'low',
        acceptanceCriteria: ['Done'], wave: 0,
      },
      {
        id: 'p2', title: 'Write API docs', description: 'Write',
        executorType: 'greenfield', prerequisites: ['p1'], complexity: 'medium',
        acceptanceCriteria: ['Done'], wave: 1,
      },
      {
        id: 'p3', title: 'Internal task', description: 'No deliverable',
        executorType: 'scope', prerequisites: [], complexity: 'low',
        acceptanceCriteria: ['Done'], wave: 0,
      },
    ],
  };

  it('merges assignments into plan items', () => {
    const assignment: DeliverableAssignment = {
      deliverables: [
        { filename: 'data-model.md', description: 'Data model spec' },
        { filename: 'api-docs.md', description: 'API documentation' },
      ],
      assignments: [
        { planId: 'p1', filename: 'data-model.md' },
        { planId: 'p2', filename: 'api-docs.md' },
      ],
      reasoning: 'Two distinct outputs',
    };

    const result = mergeDeliverableAssignments(basePlan, assignment);

    expect(result.plans[0].deliverable).toBe('data-model.md');
    expect(result.plans[1].deliverable).toBe('api-docs.md');
    expect(result.plans[2].deliverable).toBeUndefined();
    expect(result.deliverables).toHaveLength(2);
    expect(result.deliverables![0].filename).toBe('data-model.md');
    expect(result.deliverables![1].filename).toBe('api-docs.md');
  });

  it('returns plan unchanged when no deliverables', () => {
    const assignment: DeliverableAssignment = {
      deliverables: [],
      assignments: [],
      reasoning: 'No deliverables needed',
    };

    const result = mergeDeliverableAssignments(basePlan, assignment);

    expect(result).toBe(basePlan); // Same reference — no mutation
    expect(result.deliverables).toBeUndefined();
    expect(result.plans[0].deliverable).toBeUndefined();
  });

  it('does not mutate original plan', () => {
    const assignment: DeliverableAssignment = {
      deliverables: [{ filename: 'output.md', description: 'Output' }],
      assignments: [{ planId: 'p1', filename: 'output.md' }],
      reasoning: 'Test',
    };

    const result = mergeDeliverableAssignments(basePlan, assignment);

    // Original unchanged
    expect(basePlan.plans[0].deliverable).toBeUndefined();
    expect(basePlan.deliverables).toBeUndefined();

    // Result has assignment
    expect(result.plans[0].deliverable).toBe('output.md');
    expect(result.deliverables).toHaveLength(1);
  });

  it('handles assignment to unknown plan ID gracefully', () => {
    const assignment: DeliverableAssignment = {
      deliverables: [{ filename: 'output.md', description: 'Output' }],
      assignments: [{ planId: 'p99', filename: 'output.md' }],
      reasoning: 'Test',
    };

    const result = mergeDeliverableAssignments(basePlan, assignment);

    // No plan gets the deliverable, but deliverables list is still set
    expect(result.plans.every(p => p.deliverable === undefined)).toBe(true);
    expect(result.deliverables).toHaveLength(1);
  });

  it('supports multiple plans sharing a deliverable', () => {
    const assignment: DeliverableAssignment = {
      deliverables: [{ filename: 'shared.md', description: 'Shared doc' }],
      assignments: [
        { planId: 'p1', filename: 'shared.md' },
        { planId: 'p2', filename: 'shared.md' },
      ],
      reasoning: 'Both contribute to same doc',
    };

    const result = mergeDeliverableAssignments(basePlan, assignment);

    expect(result.plans[0].deliverable).toBe('shared.md');
    expect(result.plans[1].deliverable).toBe('shared.md');
    expect(result.plans[2].deliverable).toBeUndefined();
  });
});
