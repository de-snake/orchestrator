import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { rm } from 'fs/promises';
import { createSession, getSessionPath } from '../../session.js';
import { saveStructuredArtifact } from '../../artifact.js';
import { analyzeSession } from '../session-analyzer.js';
import { decomposeIntoModules } from '../module-decomposer.js';
import type { WriteFn } from '../decision-extractor.js';
import type { ExecutionPlanOutput } from '../../agent-formats.js';

const mockRunWrite: WriteFn = vi.fn().mockResolvedValue({
  text: '## Database\n**Problem**: Need to store entities\n**Solution**: SQLite with FTS5',
  parsed: {},
  xml: {},
  costUsd: 0.01,
});

describe('module-decomposer', () => {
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

  it('creates single module fallback when no execution plan', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build something');

    const analysis = await analyzeSession(testSessionId);
    const modules = await decomposeIntoModules(testSessionId, analysis, mockRunWrite);

    expect(modules.length).toBe(1);
    expect(modules[0].name).toBe('Main');
  });

  it('groups plans by logical area', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const plan: ExecutionPlanOutput = {
      summary: 'Build knowledge graph',
      plans: [
        {
          id: 'p1',
          title: 'Verify FTS5 compatibility',
          description: 'Test SQLite FTS5 works',
          executorType: 'stack',
          prerequisites: [],
          complexity: 'low',
          acceptanceCriteria: ['FTS5 works'],
        },
        {
          id: 'p2',
          title: 'Scaffold project structure',
          description: 'Create directories',
          executorType: 'greenfield',
          prerequisites: ['p1'],
          complexity: 'low',
          acceptanceCriteria: ['Dirs created'],
        },
        {
          id: 'p3',
          title: 'Implement database schema',
          description: 'Create SQLite tables',
          executorType: 'greenfield',
          prerequisites: ['p2'],
          complexity: 'medium',
          acceptanceCriteria: ['Tables exist'],
        },
        {
          id: 'p4',
          title: 'Implement entity CRUD',
          description: 'Add entity operations',
          executorType: 'greenfield',
          prerequisites: ['p3'],
          complexity: 'medium',
          acceptanceCriteria: ['CRUD works'],
        },
        {
          id: 'p5',
          title: 'Implement FTS5 search',
          description: 'Add search functionality',
          executorType: 'greenfield',
          prerequisites: ['p3'],
          complexity: 'medium',
          acceptanceCriteria: ['Search works'],
        },
        {
          id: 'p6',
          title: 'Write tests',
          description: 'Test all functionality',
          executorType: 'testing',
          prerequisites: ['p4', 'p5'],
          complexity: 'medium',
          acceptanceCriteria: ['Tests pass'],
        },
      ],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build KG');
    await saveStructuredArtifact(testSessionId, 'plan', 'execution-plan', 'planner', plan);

    const analysis = await analyzeSession(testSessionId);
    const modules = await decomposeIntoModules(testSessionId, analysis, mockRunWrite);

    // Should have created multiple modules based on grouping
    expect(modules.length).toBeGreaterThan(1);

    // Check module names
    const moduleNames = modules.map(m => m.name.toLowerCase());
    expect(moduleNames).toContain('verification');
    expect(moduleNames).toContain('setup');
    expect(moduleNames).toContain('database');
  });

  it('extracts files from execution outputs', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const plan: ExecutionPlanOutput = {
      summary: 'Build system',
      plans: [
        {
          id: 'p1',
          title: 'Create files',
          description: 'Create src/db.ts and src/graph.ts',
          executorType: 'greenfield',
          prerequisites: [],
          complexity: 'low',
          acceptanceCriteria: ['Files exist'],
        },
      ],
    };

    // Create execution output with file paths
    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build');
    await saveStructuredArtifact(testSessionId, 'plan', 'execution-plan', 'planner', plan);
    await saveStructuredArtifact(testSessionId, 'execution', 'exec-p1', 'coder', {
      task: 'Create files',
      filesChanged: [
        { path: 'src/db.ts', description: 'Database module' },
        { path: 'src/graph.ts', description: 'Graph operations' },
      ],
      summary: 'Created src/db.ts and src/graph.ts',
    });

    const analysis = await analyzeSession(testSessionId);
    const modules = await decomposeIntoModules(testSessionId, analysis, mockRunWrite);

    // Check that files are extracted from outputs
    const allFiles = modules.flatMap(m => m.files);
    expect(allFiles.some(f => f.includes('db.ts') || f.includes('graph.ts'))).toBe(true);
  });

  it('links modules to related artifacts', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const plan: ExecutionPlanOutput = {
      summary: 'Test',
      plans: [
        {
          id: 'p1',
          title: 'Setup',
          description: 'Initial setup',
          executorType: 'greenfield',
          prerequisites: [],
          complexity: 'low',
          acceptanceCriteria: [],
        },
      ],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build');
    await saveStructuredArtifact(testSessionId, 'plan', 'execution-plan', 'planner', plan);
    await saveStructuredArtifact(testSessionId, 'execution', 'exec-p1', 'coder', {
      task: 'Setup',
      filesChanged: [],
      summary: 'Done',
    });

    const analysis = await analyzeSession(testSessionId);
    const modules = await decomposeIntoModules(testSessionId, analysis, mockRunWrite);

    // At least one module should have related artifacts
    const hasRelatedArtifacts = modules.some(m => m.relatedArtifacts.length > 0);
    expect(hasRelatedArtifacts).toBe(true);
  });

  it('derives cross-module connections from prerequisites', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const plan: ExecutionPlanOutput = {
      summary: 'Build knowledge graph',
      plans: [
        {
          id: 'p1',
          title: 'Implement database schema',
          description: 'Create SQLite tables for entities and relationships',
          executorType: 'greenfield',
          prerequisites: [],
          complexity: 'medium',
          acceptanceCriteria: ['Tables exist'],
        },
        {
          id: 'p2',
          title: 'Implement FTS5 search',
          description: 'Add full-text search using FTS5',
          executorType: 'greenfield',
          prerequisites: ['p1'],
          complexity: 'medium',
          acceptanceCriteria: ['Search works'],
        },
      ],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Build KG');
    await saveStructuredArtifact(testSessionId, 'plan', 'execution-plan', 'planner', plan);

    const analysis = await analyzeSession(testSessionId);
    const modules = await decomposeIntoModules(testSessionId, analysis, mockRunWrite);

    // p1 → database group, p2 → search group
    // p2 has prerequisite p1, so search module should have connection to database module
    const searchModule = modules.find(m => m.name.toLowerCase() === 'search');
    const dbModule = modules.find(m => m.name.toLowerCase() === 'database');

    // Both modules should exist (different groups)
    expect(searchModule).toBeDefined();
    expect(dbModule).toBeDefined();

    // Search module should have a connection to Database module
    expect(searchModule!.connections.length).toBeGreaterThan(0);
    expect(searchModule!.connections[0].target).toBe(dbModule!.name);
    expect(searchModule!.connections[0].reason).toContain('Implement database schema');

    // Database module should have no connections (no cross-module prerequisites)
    expect(dbModule!.connections.length).toBe(0);
  });

  it('handles single-module sessions', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const plan: ExecutionPlanOutput = {
      summary: 'Simple task',
      plans: [
        {
          id: 'p1',
          title: 'Do the thing',
          description: 'Just one thing to do',
          executorType: 'greenfield',
          prerequisites: [],
          complexity: 'low',
          acceptanceCriteria: ['Done'],
        },
      ],
    };

    await saveStructuredArtifact(testSessionId, 'intent', 'original-prompt', 'raw', 'Simple');
    await saveStructuredArtifact(testSessionId, 'plan', 'execution-plan', 'planner', plan);

    const analysis = await analyzeSession(testSessionId);
    const modules = await decomposeIntoModules(testSessionId, analysis, mockRunWrite);

    // Should still create at least one module
    expect(modules.length).toBeGreaterThanOrEqual(1);
    expect(modules[0].purpose).toBeTruthy();
  });
});
