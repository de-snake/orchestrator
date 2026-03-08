import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { rm, readFile, stat } from 'fs/promises';
import { join } from 'path';
import { createSession, getSessionPath } from '../../session.js';
import { saveStructuredArtifact } from '../../artifact.js';
import { analyzeSession } from '../session-analyzer.js';
import { generateSummary, writeSummaryFiles, generateStateDigest } from '../summary-writer.js';
import type { Decision } from '../decision-extractor.js';
import type { Module } from '../module-decomposer.js';
import type { IntentOutput, ExecutionResult, ExecutionPlanOutput } from '../../agent-formats.js';

describe('summary-writer', () => {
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
  });

  it('generates README with original request', async () => {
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
    const decisions: Decision[] = [];
    const modules: Module[] = [];

    const files = await generateSummary(testSessionId, analysis, decisions, modules);

    expect(files.readme).toContain('# Session Summary');
    expect(files.readme).toContain('Build a knowledge graph system');
    expect(files.readme).toContain('## Original Request');
  });

  it('generates README with refined intent', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const intent: IntentOutput = {
      goal: 'Create standalone MCP server for knowledge graph',
      constraints: [],
      preferences: [],
      scope: { included: [], excluded: [] },
      successCriteria: ['Server starts', 'Tests pass'],
    };

    // Need execution result for success criteria to show
    const execResult: ExecutionResult = {
      summary: 'All complete',
      overallStatus: 'success',
      waves: [],
      totalCostUsd: 0,
      totalDurationMs: 0,
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build KG');
    await saveStructuredArtifact(testSessionId, 'intent', 'final-intent', 'intent', intent);
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-result', 'execution_result', execResult);

    const analysis = await analyzeSession(testSessionId);
    const files = await generateSummary(testSessionId, analysis, [], []);

    expect(files.readme).toContain('## Refined Intent');
    expect(files.readme).toContain('Create standalone MCP server');
    expect(files.readme).toContain('### Success Criteria');
    expect(files.readme).toContain('Server starts');
  });

  it('generates decisions.md with formatted decisions', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');

    const analysis = await analyzeSession(testSessionId);
    const decisions: Decision[] = [
      {
        title: 'Use SQLite',
        context: 'Needed persistent storage',
        choice: 'SQLite with FTS5',
        reasoning: 'Built into Bun, no deps',
        alternatives: ['PostgreSQL', 'Redis'],
        tradeoffs: 'Limited scalability',
      },
      {
        title: 'Single table design',
        context: 'Schema decision',
        choice: 'Generic entities and relationships tables',
        reasoning: 'Simple and flexible',
      },
    ];

    const files = await generateSummary(testSessionId, analysis, decisions, []);

    expect(files.decisions).toContain('# Key Decisions');
    expect(files.decisions).toContain('## Decision 1: Use SQLite');
    expect(files.decisions).toContain('**Context**: Needed persistent storage');
    expect(files.decisions).toContain('**Choice**: SQLite with FTS5');
    expect(files.decisions).toContain('**Reasoning**: Built into Bun');
    expect(files.decisions).toContain('**Alternatives Considered**');
    expect(files.decisions).toContain('PostgreSQL');
    expect(files.decisions).toContain('**Trade-offs**: Limited scalability');
    expect(files.decisions).toContain('## Decision 2: Single table design');
  });

  it('generates timeline.md with phases', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');

    const analysis = await analyzeSession(testSessionId);
    const files = await generateSummary(testSessionId, analysis, [], []);

    expect(files.timeline).toContain('# Timeline');
    expect(files.timeline).toContain('Init');
  });

  it('generates timeline with execution waves', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const execResult: ExecutionResult = {
      summary: 'Completed',
      overallStatus: 'success',
      waves: [
        {
          wave: 0,
          status: 'completed',
          planResults: [
            {
              planId: 'p1',
              title: 'Setup',
              executorType: 'greenfield',
              status: 'completed',
              artifactName: 'exec-p1',
              retries: 0,
              evaluations: [],
              costUsd: 0.1,
              durationMs: 5000,
            },
          ],
        },
      ],
      totalCostUsd: 0.1,
      totalDurationMs: 5000,
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-result', 'execution_result', execResult);

    const analysis = await analyzeSession(testSessionId);
    const files = await generateSummary(testSessionId, analysis, [], []);

    expect(files.timeline).toContain('## Execution Waves');
    expect(files.timeline).toContain('Wave 0');
    expect(files.timeline).toContain('Setup');
    expect(files.timeline).toContain('$0.10');
  });

  it('generates gaps.md with incomplete items', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const execResult: ExecutionResult = {
      summary: 'Partial',
      overallStatus: 'partial',
      waves: [
        {
          wave: 0,
          status: 'partial',
          planResults: [
            {
              planId: 'p1',
              title: 'Write tests',
              executorType: 'testing',
              status: 'failed',
              artifactName: 'exec-p1',
              retries: 2,
              evaluations: [],
              costUsd: 0,
              durationMs: 1000,
            },
          ],
        },
      ],
      totalCostUsd: 0,
      totalDurationMs: 1000,
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-result', 'execution_result', execResult);

    const analysis = await analyzeSession(testSessionId);
    const files = await generateSummary(testSessionId, analysis, [], []);

    expect(files.gaps).toContain('# Gaps');
    expect(files.gaps).toContain('## Incomplete Items');
    expect(files.gaps).toContain('**Write tests** (failed)');
  });

  it('generates gaps.md with excluded scope', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const intent: IntentOutput = {
      goal: 'Build',
      constraints: [],
      preferences: [],
      scope: {
        included: ['CRUD'],
        excluded: ['Vector search', 'Migration system'],
      },
      successCriteria: [],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');
    await saveStructuredArtifact(testSessionId, 'intent', 'final-intent', 'intent', intent);

    const analysis = await analyzeSession(testSessionId);
    const files = await generateSummary(testSessionId, analysis, [], []);

    expect(files.gaps).toContain('## Explicitly Excluded');
    expect(files.gaps).toContain('Vector search');
    expect(files.gaps).toContain('Migration system');
  });

  it('generates module files in Problem-Solution-Architecture format', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');

    const analysis = await analyzeSession(testSessionId);
    const modules: Module[] = [
      {
        name: 'Database',
        purpose: 'Provide persistent storage for entities and relationships',
        implementation: 'SQLite with FTS5 for full-text search',
        keyChoices: ['Use WAL mode', 'Foreign key constraints'],
        files: ['src/db.ts'],
        relatedArtifacts: ['exec-p1'],
        connections: [],
      },
      {
        name: 'Search',
        purpose: 'Enable full-text search across entities',
        implementation: 'FTS5 virtual table with porter tokenizer',
        keyChoices: ['Use bm25 scoring'],
        files: ['src/search.ts'],
        relatedArtifacts: ['exec-p2'],
        connections: [{ target: 'Database', reason: 'Depends on "Implement database schema"' }],
      },
    ];

    const files = await generateSummary(testSessionId, analysis, [], modules);

    expect(files.modules.size).toBe(2);

    const dbModule = files.modules.get('Database');
    expect(dbModule).toContain('# Database');
    expect(dbModule).toContain('## Problem');
    expect(dbModule).toContain('Provide persistent storage');
    expect(dbModule).toContain('## Solution');
    expect(dbModule).toContain('SQLite with FTS5');
    expect(dbModule).toContain('## Architecture');
    expect(dbModule).toContain('Use WAL mode');
    expect(dbModule).toContain('## Files');
    expect(dbModule).toContain('src/db.ts');

    const searchModule = files.modules.get('Search');
    expect(searchModule).toContain('# Search');
  });

  it('writes files to summary directory', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');

    const analysis = await analyzeSession(testSessionId);
    const modules: Module[] = [
      {
        name: 'Core',
        purpose: 'Main functionality',
        implementation: 'Implementation details',
        keyChoices: [],
        files: [],
        relatedArtifacts: [],
        connections: [],
      },
    ];

    const files = await generateSummary(testSessionId, analysis, [], modules);
    await writeSummaryFiles(testSessionId, files);

    const summaryDir = join(getSessionPath(testSessionId), 'summary');

    // Check main files exist
    await expect(stat(join(summaryDir, 'README.md'))).resolves.toBeTruthy();
    await expect(stat(join(summaryDir, 'decisions.md'))).resolves.toBeTruthy();
    await expect(stat(join(summaryDir, 'timeline.md'))).resolves.toBeTruthy();
    await expect(stat(join(summaryDir, 'gaps.md'))).resolves.toBeTruthy();

    // Check modules directory and file
    await expect(stat(join(summaryDir, 'modules'))).resolves.toBeTruthy();
    await expect(stat(join(summaryDir, 'modules', 'core.md'))).resolves.toBeTruthy();

    // Verify content was written
    const readme = await readFile(join(summaryDir, 'README.md'), 'utf-8');
    expect(readme).toContain('# Session Summary');
  });

  it('formats module filename with kebab-case', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Test');

    const analysis = await analyzeSession(testSessionId);
    const modules: Module[] = [
      {
        name: 'MCP Tools',
        purpose: 'Expose operations as MCP tools',
        implementation: 'Details',
        keyChoices: [],
        files: [],
        relatedArtifacts: [],
        connections: [],
      },
    ];

    const files = await generateSummary(testSessionId, analysis, [], modules);
    await writeSummaryFiles(testSessionId, files);

    const summaryDir = join(getSessionPath(testSessionId), 'summary');
    await expect(stat(join(summaryDir, 'modules', 'mcp-tools.md'))).resolves.toBeTruthy();
  });
});

describe('summary-writer format compliance', () => {
  let testSessionId: string;

  afterEach(async () => {
    if (testSessionId) {
      try {
        await rm(getSessionPath(testSessionId), { recursive: true });
      } catch {
        // Ignore
      }
    }
  });

  it('README follows specified structure', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const intent: IntentOutput = {
      goal: 'Test goal',
      constraints: [],
      preferences: [],
      scope: { included: [], excluded: [] },
      successCriteria: ['Criterion 1'],
    };

    const execResult: ExecutionResult = {
      summary: 'All done',
      overallStatus: 'success',
      waves: [
        {
          wave: 0,
          status: 'completed',
          planResults: [
            {
              planId: 'p1',
              title: 'Deliverable 1',
              executorType: 'greenfield',
              status: 'completed',
              artifactName: 'exec-p1',
              retries: 0,
              evaluations: [],
              costUsd: 0.5,
              durationMs: 10000,
            },
          ],
        },
      ],
      totalCostUsd: 0.5,
      totalDurationMs: 10000,
    };

    const execPlan: ExecutionPlanOutput = {
      summary: 'Build it',
      plans: [
        {
          id: 'p1',
          title: 'Deliverable 1',
          description: 'First deliverable',
          executorType: 'greenfield',
          prerequisites: [],
          complexity: 'low',
          acceptanceCriteria: ['Done'],
        },
      ],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Original request');
    await saveStructuredArtifact(testSessionId, 'intent', 'final-intent', 'intent', intent);
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-plan', 'planner', execPlan);
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-result', 'execution_result', execResult);

    const analysis = await analyzeSession(testSessionId);
    const files = await generateSummary(testSessionId, analysis, [], []);

    // Check required sections in order
    const sections = [
      '# Session Summary',
      '## Original Request',
      '## Refined Intent',
      '## Planned vs Built',
      '## Key Outcomes',
      '## Documentation',
    ];

    let lastIndex = -1;
    for (const section of sections) {
      const index = files.readme.indexOf(section);
      expect(index).toBeGreaterThan(lastIndex);
      lastIndex = index;
    }
  });

  it('renders planned-vs-built table with status markers', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const execPlan: ExecutionPlanOutput = {
      summary: 'Build system',
      plans: [
        {
          id: 'p1',
          title: 'Setup project',
          description: 'Scaffold directories',
          executorType: 'greenfield',
          prerequisites: [],
          complexity: 'low',
          acceptanceCriteria: ['Dirs exist'],
        },
        {
          id: 'p2',
          title: 'Implement core',
          description: 'Core logic',
          executorType: 'greenfield',
          prerequisites: ['p1'],
          complexity: 'medium',
          acceptanceCriteria: ['Works'],
        },
        {
          id: 'p3',
          title: 'Write tests',
          description: 'Test suite',
          executorType: 'testing',
          prerequisites: ['p2'],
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

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build it');
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-plan', 'planner', execPlan);
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-result', 'execution_result', execResult);

    const analysis = await analyzeSession(testSessionId);
    const files = await generateSummary(testSessionId, analysis, [], []);

    expect(files.readme).toContain('## Planned vs Built');
    expect(files.readme).toContain('| Plan | Status |');
    expect(files.readme).toContain('| Setup project | ✓ |');
    expect(files.readme).toContain('| Implement core | ✓ |');
    expect(files.readme).toContain('| Write tests | ✗ |');
    // Should NOT have the old "What Was Delivered" section
    expect(files.readme).not.toContain('## What Was Delivered');
  });

  it('renders never-executed plans in gaps', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const execPlan: ExecutionPlanOutput = {
      summary: 'Build system',
      plans: [
        {
          id: 'p1',
          title: 'Setup project',
          description: 'Scaffold directories',
          executorType: 'greenfield',
          prerequisites: [],
          complexity: 'low',
          acceptanceCriteria: ['Dirs exist'],
        },
        {
          id: 'p2',
          title: 'Implement core',
          description: 'Core logic implementation',
          executorType: 'greenfield',
          prerequisites: ['p1'],
          complexity: 'medium',
          acceptanceCriteria: ['Works'],
        },
        {
          id: 'p3',
          title: 'Write tests',
          description: 'Comprehensive test suite',
          executorType: 'testing',
          prerequisites: ['p2'],
          complexity: 'medium',
          acceptanceCriteria: ['Pass'],
        },
      ],
    };

    // Only p1 was executed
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
      ],
      totalCostUsd: 0.1,
      totalDurationMs: 1000,
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build it');
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-plan', 'planner', execPlan);
    await saveStructuredArtifact(testSessionId, 'execution', 'execution-result', 'execution_result', execResult);

    const analysis = await analyzeSession(testSessionId);
    const files = await generateSummary(testSessionId, analysis, [], []);

    expect(files.gaps).toContain('## Never Executed');
    expect(files.gaps).toContain('**Implement core**');
    expect(files.gaps).toContain('Core logic implementation');
    expect(files.gaps).toContain('**Write tests**');
    expect(files.gaps).toContain('Comprehensive test suite');
  });
});

describe('generateStateDigest', () => {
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
  });

  it('generates STATE.md for a new session', async () => {
    const state = await createSession();
    testSessionId = state.id;
    await generateStateDigest(state.id);

    const stateMd = await readFile(join(getSessionPath(state.id), 'STATE.md'), 'utf-8');
    expect(stateMd).toContain('## Position');
    expect(stateMd).toContain('## Active Blockers');
    expect(stateMd).toContain('(none)');
    expect(stateMd).toContain('## Resume Command');
    expect(stateMd).toContain(state.id);
    // Should be under 100 lines
    expect(stateMd.split('\n').length).toBeLessThan(100);
  });
});
