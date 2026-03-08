import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { rm } from 'fs/promises';
import { createSession, getSessionPath } from '../../session.js';
import { saveStructuredArtifact } from '../../artifact.js';
import { analyzeSession } from '../session-analyzer.js';
import type { IntentOutput, ExecutionPlanOutput, ExecutionResult } from '../../agent-formats.js';

describe('session-analyzer', () => {
  let testSessionId: string;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(async () => {
    if (testSessionId) {
      try {
        await rm(getSessionPath(testSessionId), { recursive: true });
      } catch {
        // Ignore cleanup errors
      }
    }
  });

  it('analyzes session with original prompt only', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(
      testSessionId,
      'intent',
      'original-prompt',
      'raw',
      'Build a knowledge graph system'
    );

    const analysis = await analyzeSession(testSessionId);

    expect(analysis.request.original).toBe('Build a knowledge graph system');
    expect(analysis.request.refined).toBe('Build a knowledge graph system');
    expect(analysis.state.id).toBe(testSessionId);
  });

  it('extracts success criteria from final intent', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const intent: IntentOutput = {
      goal: 'Create an MCP server for knowledge graph',
      constraints: ['Use SQLite', 'No external deps'],
      preferences: ['Simple design'],
      scope: { included: ['CRUD ops'], excluded: ['Vector search'] },
      successCriteria: ['All tests pass', 'Server starts', 'Tools are discoverable'],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build KG');
    await saveStructuredArtifact(testSessionId, 'intent', 'final-intent', 'intent', intent);

    const analysis = await analyzeSession(testSessionId);

    expect(analysis.request.refined).toBe(intent.goal);
    expect(analysis.request.successCriteria).toEqual(intent.successCriteria);
    expect(analysis.intent).toEqual(intent);
  });

  it('extracts deliverables and gaps from execution result', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test task');

    const execResult: ExecutionResult = {
      summary: 'Executed 2/3 plans',
      overallStatus: 'partial',
      waves: [
        {
          wave: 0,
          status: 'completed',
          planResults: [
            {
              planId: 'p1',
              title: 'Setup project',
              executorType: 'greenfield',
              status: 'completed',
              artifactName: 'exec-p1',
              retries: 0,
              evaluations: [],
              costUsd: 0.1,
              durationMs: 1000,
            },
          ],
        },
        {
          wave: 1,
          status: 'partial',
          planResults: [
            {
              planId: 'p2',
              title: 'Implement core',
              executorType: 'greenfield',
              status: 'completed',
              artifactName: 'exec-p2',
              retries: 0,
              evaluations: [],
              costUsd: 0.2,
              durationMs: 2000,
            },
            {
              planId: 'p3',
              title: 'Write tests',
              executorType: 'testing',
              status: 'failed',
              artifactName: 'exec-p3',
              retries: 1,
              evaluations: [],
              costUsd: 0.05,
              durationMs: 500,
            },
          ],
        },
      ],
      totalCostUsd: 0.35,
      totalDurationMs: 3500,
    };

    await saveStructuredArtifact(testSessionId, 'execution', 'execution-result', 'execution_result', execResult);

    const analysis = await analyzeSession(testSessionId);

    expect(analysis.outcomes.deliverables).toContain('Setup project');
    expect(analysis.outcomes.deliverables).toContain('Implement core');
    expect(analysis.outcomes.gaps).toContain('**Write tests** (failed)');
    expect(analysis.work.totalCost).toBe(0.35);
    expect(analysis.work.totalDuration).toBe(3500);
  });

  it('builds phase timeline from session state', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');

    const analysis = await analyzeSession(testSessionId);

    // New session has init phase
    expect(analysis.work.phases.length).toBeGreaterThan(0);
    expect(analysis.work.phases[0].phase).toBe('init');
  });

  it('handles missing artifacts gracefully', async () => {
    const session = await createSession();
    testSessionId = session.id;

    // Don't create any artifacts - should handle gracefully
    const analysis = await analyzeSession(testSessionId);

    expect(analysis.request.original).toBe('');
    expect(analysis.request.refined).toBe('');
    expect(analysis.outcomes.deliverables).toEqual([]);
  });

  it('includes bold title and description in gap strings when plan has description', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test task');

    const execPlan: ExecutionPlanOutput = {
      summary: 'Build it',
      plans: [
        {
          id: 'p1',
          title: 'Setup project',
          description: 'Create initial directory structure',
          executorType: 'greenfield',
          prerequisites: [],
          complexity: 'low',
          acceptanceCriteria: ['Done'],
        },
        {
          id: 'p2',
          title: 'Write tests',
          description: 'Comprehensive test coverage',
          executorType: 'testing',
          prerequisites: ['p1'],
          complexity: 'medium',
          acceptanceCriteria: ['Pass'],
        },
      ],
    };

    const execResult: ExecutionResult = {
      summary: 'Partial',
      overallStatus: 'partial',
      waves: [
        {
          wave: 0,
          status: 'completed',
          planResults: [
            {
              planId: 'p1',
              title: 'Setup project',
              executorType: 'greenfield',
              status: 'completed',
              artifactName: 'exec-p1',
              retries: 0,
              evaluations: [],
              costUsd: 0.1,
              durationMs: 1000,
            },
          ],
        },
        {
          wave: 1,
          status: 'partial',
          planResults: [
            {
              planId: 'p2',
              title: 'Write tests',
              executorType: 'testing',
              status: 'failed',
              artifactName: 'exec-p2',
              retries: 1,
              evaluations: [],
              costUsd: 0.05,
              durationMs: 500,
            },
          ],
        },
      ],
      totalCostUsd: 0.15,
      totalDurationMs: 1500,
    };

    await saveStructuredArtifact(testSessionId, 'execution', 'execution-plan', 'planner', execPlan);
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-result', 'execution_result', execResult);

    const analysis = await analyzeSession(testSessionId);

    // Gap string should include bold title and description
    expect(analysis.outcomes.gaps.length).toBe(1);
    expect(analysis.outcomes.gaps[0]).toBe('**Write tests** (failed) — Comprehensive test coverage');
  });

  it('categorizes artifacts correctly', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');
    await saveStructuredArtifact(testSessionId, 'research', 'internal-research', 'researcher', {
      query: 'test',
      scope: 'internal',
      findings: [],
      summary: 'No findings',
    });

    const analysis = await analyzeSession(testSessionId);

    const promptArtifact = analysis.work.artifacts.find(a => a.name === 'original-prompt');
    const researchArtifact = analysis.work.artifacts.find(a => a.name === 'internal-research');

    expect(promptArtifact?.type).toBe('intent');
    expect(researchArtifact?.type).toBe('research');
  });
});
