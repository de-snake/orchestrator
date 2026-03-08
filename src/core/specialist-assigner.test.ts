import { describe, it, expect } from 'vitest';
import {
  mergeSpecialistAssignments,
} from './specialist-assigner.js';
import type {
  ExecutionPlanOutput,
  SpecialistAssignment,
} from './agent-formats.js';

describe('mergeSpecialistAssignments', () => {
  const basePlan: ExecutionPlanOutput = {
    summary: 'Test plan',
    plans: [
      {
        id: 'p1', title: 'Research data model', description: 'Research',
        executorType: 'pending', prerequisites: [], complexity: 'low',
        acceptanceCriteria: ['Done'], wave: 0,
      },
      {
        id: 'p2', title: 'Implement API', description: 'Build',
        executorType: 'pending', prerequisites: ['p1'], complexity: 'medium',
        acceptanceCriteria: ['Done'], wave: 1,
      },
      {
        id: 'p3', title: 'Write tests', description: 'Test',
        executorType: 'pending', prerequisites: ['p2'], complexity: 'low',
        acceptanceCriteria: ['Done'], wave: 2,
      },
    ],
  };

  it('merges assignments into plan items', () => {
    const assignment: SpecialistAssignment = {
      assignments: [
        { planId: 'p1', specialization: 'scope' },
        { planId: 'p2', specialization: 'greenfield' },
        { planId: 'p3', specialization: 'testing' },
      ],
      reasoning: 'Research, then build, then test',
    };

    const result = mergeSpecialistAssignments(basePlan, assignment);

    expect(result.plans[0].executorType).toBe('scope');
    expect(result.plans[1].executorType).toBe('greenfield');
    expect(result.plans[2].executorType).toBe('testing');
  });

  it('returns plan unchanged when no assignments', () => {
    const assignment: SpecialistAssignment = {
      assignments: [],
      reasoning: 'No assignments needed',
    };

    const result = mergeSpecialistAssignments(basePlan, assignment);

    expect(result).toBe(basePlan); // Same reference — no mutation
    expect(result.plans[0].executorType).toBe('pending');
  });

  it('does not mutate original plan', () => {
    const assignment: SpecialistAssignment = {
      assignments: [
        { planId: 'p1', specialization: 'architecture' },
      ],
      reasoning: 'Test',
    };

    const result = mergeSpecialistAssignments(basePlan, assignment);

    // Original unchanged
    expect(basePlan.plans[0].executorType).toBe('pending');

    // Result has assignment
    expect(result.plans[0].executorType).toBe('architecture');
  });

  it('handles unknown plan IDs gracefully', () => {
    const assignment: SpecialistAssignment = {
      assignments: [
        { planId: 'p99', specialization: 'scope' },
      ],
      reasoning: 'Test',
    };

    const result = mergeSpecialistAssignments(basePlan, assignment);

    // No plan gets the specialization
    expect(result.plans.every(p => p.executorType === 'pending')).toBe(true);
  });

  it('leaves unassigned plans with original executorType', () => {
    const assignment: SpecialistAssignment = {
      assignments: [
        { planId: 'p1', specialization: 'scope' },
        // p2 and p3 not assigned
      ],
      reasoning: 'Only assign first',
    };

    const result = mergeSpecialistAssignments(basePlan, assignment);

    expect(result.plans[0].executorType).toBe('scope');
    expect(result.plans[1].executorType).toBe('pending');
    expect(result.plans[2].executorType).toBe('pending');
  });
});
