import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { rm } from 'fs/promises';
import { createSession, getSessionPath } from '../../session.js';
import { saveStructuredArtifact } from '../../artifact.js';
import { analyzeSession } from '../session-analyzer.js';
import { extractDecisions, type WriteFn } from '../decision-extractor.js';
import type { IntentOutput, ExecutionPlanOutput } from '../../agent-formats.js';

const mockRunWrite: WriteFn = vi.fn().mockResolvedValue({
  text: `## Decision 1: Use SQLite for storage
**Context**: Need persistent storage for knowledge graph
**Choice**: SQLite with FTS5
**Reasoning**: Built-in to Bun, no external dependencies
**Alternatives**: PostgreSQL, Redis
**Trade-offs**: Limited scalability

## Decision 2: Single table design
**Context**: Schema design decision
**Choice**: One entities table, one relationships table
**Reasoning**: Simple and flexible
`,
  parsed: {},
  xml: {},
  costUsd: 0.01,
});

describe('decision-extractor', () => {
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
        // Ignore
      }
    }
    vi.clearAllMocks();
  });

  it('extracts decisions from LLM output', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build KG');

    const analysis = await analyzeSession(testSessionId);
    const decisions = await extractDecisions(testSessionId, analysis, mockRunWrite);

    expect(decisions.length).toBe(2);
    expect(decisions[0].title).toBe('Use SQLite for storage');
    expect(decisions[0].context).toContain('persistent storage');
    expect(decisions[0].choice).toContain('SQLite');
    expect(decisions[0].reasoning).toContain('Bun');
    expect(decisions[0].alternatives).toContain('PostgreSQL');
    expect(decisions[0].tradeoffs).toContain('scalability');
  });

  it('handles decision extraction with intent constraints', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const intent: IntentOutput = {
      goal: 'Build MCP server',
      constraints: ['Use TypeScript', 'No build step'],
      preferences: ['Simple design'],
      scope: { included: [], excluded: [] },
      successCriteria: [],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build server');
    await saveStructuredArtifact(testSessionId, 'intent', 'final-intent', 'intent', intent);

    const analysis = await analyzeSession(testSessionId);
    const decisions = await extractDecisions(testSessionId, analysis, mockRunWrite);

    // Should have decisions from both LLM extraction and intent
    expect(decisions.length).toBeGreaterThan(0);
  });

  it('deduplicates similar decisions', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');

    const analysis = await analyzeSession(testSessionId);
    const decisions = await extractDecisions(testSessionId, analysis, mockRunWrite);

    // Check no exact duplicates by title
    const titles = decisions.map(d => d.title);
    const uniqueTitles = [...new Set(titles)];
    expect(titles.length).toBe(uniqueTitles.length);
  });
});

describe('decision-extractor heuristic fallback', () => {
  let testSessionId: string;
  let failingWriteFn: WriteFn;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    // Make writeFn throw to trigger heuristic fallback
    failingWriteFn = vi.fn().mockRejectedValue(new Error('LLM unavailable'));
  });

  afterEach(async () => {
    if (testSessionId) {
      try {
        await rm(getSessionPath(testSessionId), { recursive: true });
      } catch {
        // Ignore
      }
    }
    vi.clearAllMocks();
  });

  it('falls back to heuristic extraction on LLM failure', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const intent: IntentOutput = {
      goal: 'Build system',
      constraints: ['Use Bun runtime', 'SQLite storage only'],
      preferences: ['Unix philosophy'],
      scope: { included: [], excluded: [] },
      successCriteria: [],
    };

    const plan: ExecutionPlanOutput = {
      summary: 'Build in 3 phases',
      plans: [],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build');
    await saveStructuredArtifact(testSessionId, 'intent', 'final-intent', 'intent', intent);
    await saveStructuredArtifact(testSessionId, 'plan', 'execution-plan', 'planner', plan);

    const analysis = await analyzeSession(testSessionId);
    const decisions = await extractDecisions(testSessionId, analysis, failingWriteFn);

    // Should have heuristically extracted decisions from intent
    expect(decisions.length).toBeGreaterThan(0);

    // Check that constraints became decisions
    const constraintDecision = decisions.find(d => d.title.includes('Constraint'));
    expect(constraintDecision).toBeDefined();
  });

  it('extracts overall approach from execution plan summary', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const plan: ExecutionPlanOutput = {
      summary: 'Implement using modular architecture with dependency injection',
      plans: [],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build');
    await saveStructuredArtifact(testSessionId, 'plan', 'execution-plan', 'planner', plan);

    const analysis = await analyzeSession(testSessionId);
    const decisions = await extractDecisions(testSessionId, analysis, failingWriteFn);

    const approachDecision = decisions.find(d => d.title === 'Overall Approach');
    expect(approachDecision).toBeDefined();
    expect(approachDecision?.choice).toContain('modular architecture');
  });
});
