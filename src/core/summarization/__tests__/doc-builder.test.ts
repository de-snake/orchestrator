import { describe, it, expect, vi, afterEach } from 'vitest';
import { rm, readFile } from 'fs/promises';
import { join } from 'path';
import { parse } from '../../xml-utils.js';
import { parseOutput, parsedToContext, type ProjectDocsOutput } from '../../agent-formats.js';
import { createSession, getSessionPath } from '../../session.js';
import { buildDocPrompt, writeProjectDocs } from '../doc-builder.js';
import { projectDocsPrompt } from '../../prompt-registry.js';
import type { SessionAnalysis } from '../session-analyzer.js';
import type { Decision } from '../decision-extractor.js';
import type { Module } from '../module-decomposer.js';
import type { ExecutionResult, ExecutionPlanOutput, PlanItem } from '../../agent-formats.js';

// --- Format parser tests ---

describe('project_docs format parser', () => {
  it('parses all three document fields from XML', () => {
    const node = parse(`<project_docs>
      <readme># My Project\n\nThis is a project.</readme>
      <architecture>## Components\n\nTwo main modules.</architecture>
      <status>## Completed\n\nAll tasks done.</status>
    </project_docs>`);

    const result = parseOutput<ProjectDocsOutput>('project_docs', node);

    expect(result.readme).toContain('My Project');
    expect(result.architecture).toContain('Components');
    expect(result.status).toContain('Completed');
  });

  it('returns empty strings for missing elements', () => {
    const node = parse('<project_docs></project_docs>');

    const result = parseOutput<ProjectDocsOutput>('project_docs', node);

    expect(result.readme).toBe('');
    expect(result.architecture).toBe('');
    expect(result.status).toBe('');
  });

  it('handles partial XML (only readme)', () => {
    const node = parse(`<project_docs>
      <readme>Just a README</readme>
    </project_docs>`);

    const result = parseOutput<ProjectDocsOutput>('project_docs', node);

    expect(result.readme).toBe('Just a README');
    expect(result.architecture).toBe('');
    expect(result.status).toBe('');
  });
});

describe('project_docs toContext', () => {
  it('formats all three documents with separators', () => {
    const docs: ProjectDocsOutput = {
      readme: 'README content',
      architecture: 'ARCH content',
      status: 'STATUS content',
    };

    const context = parsedToContext('project_docs', docs);

    expect(context).toContain('# README.md');
    expect(context).toContain('README content');
    expect(context).toContain('# ARCHITECTURE.md');
    expect(context).toContain('ARCH content');
    expect(context).toContain('# STATUS.md');
    expect(context).toContain('STATUS content');
    expect(context).toContain('---');
  });

  it('skips empty documents', () => {
    const docs: ProjectDocsOutput = {
      readme: 'Only README',
      architecture: '',
      status: '',
    };

    const context = parsedToContext('project_docs', docs);

    expect(context).toContain('# README.md');
    expect(context).toContain('Only README');
    expect(context).not.toContain('ARCHITECTURE.md');
    expect(context).not.toContain('STATUS.md');
  });

  it('returns empty string when all documents are empty', () => {
    const docs: ProjectDocsOutput = {
      readme: '',
      architecture: '',
      status: '',
    };

    const context = parsedToContext('project_docs', docs);
    expect(context).toBe('');
  });
});

// --- Prompt builder tests ---

describe('buildDocPrompt', () => {
  function makeAnalysis(overrides?: Partial<SessionAnalysis>): SessionAnalysis {
    const basePlan: ExecutionPlanOutput = {
      summary: 'Test plan',
      plans: [
        {
          id: 'p1', title: 'Build data model', description: 'Create schema',
          executorType: 'greenfield', prerequisites: [], complexity: 'medium',
          acceptanceCriteria: ['Schema exists'], deliverable: 'schema.md',
        },
        {
          id: 'p2', title: 'Write tests', description: 'Unit tests',
          executorType: 'testing', prerequisites: ['p1'], complexity: 'low',
          acceptanceCriteria: ['Tests pass'],
        },
      ],
    };

    const baseResult: ExecutionResult = {
      summary: 'All done',
      overallStatus: 'success',
      waves: [
        {
          wave: 0, status: 'completed',
          planResults: [
            {
              planId: 'p1', title: 'Build data model', executorType: 'greenfield',
              status: 'completed', artifactName: 'exec-p1', retries: 0,
              evaluations: [], costUsd: 0.01, durationMs: 1000,
            },
          ],
        },
        {
          wave: 1, status: 'completed',
          planResults: [
            {
              planId: 'p2', title: 'Write tests', executorType: 'testing',
              status: 'failed', artifactName: 'exec-p2', retries: 1,
              evaluations: [], costUsd: 0.005, durationMs: 500,
            },
          ],
        },
      ],
      totalCostUsd: 0.015,
      totalDurationMs: 1500,
    };

    return {
      request: { original: 'Build a thing', refined: 'Build a knowledge graph', successCriteria: [] },
      work: { phases: [], artifacts: [], totalDuration: 1500, totalCost: 0.015 },
      outcomes: { deliverables: ['schema.md'], gaps: ['no integration tests'] },
      state: { id: 'test', prompt: 'Build a thing', currentPhase: 'complete', phases: {} } as any,
      executionPlan: basePlan,
      executionResult: baseResult,
      ...overrides,
    };
  }

  it('includes plan items with execution status', () => {
    const analysis = makeAnalysis();
    const decisions: Decision[] = [];
    const modules: Module[] = [];

    const prompt = buildDocPrompt(analysis, decisions, modules);

    expect(prompt).toContain('[completed] p1: Build data model');
    expect(prompt).toContain('[failed] p2: Write tests');
  });

  it('includes module connections', () => {
    const analysis = makeAnalysis();
    const decisions: Decision[] = [];
    const modules: Module[] = [
      {
        name: 'Data Layer',
        purpose: 'Schema and queries',
        implementation: 'SQLite',
        keyChoices: ['SQLite over Postgres'],
        files: ['src/db.ts', 'src/schema.ts'],
        relatedArtifacts: [],
        connections: [{ target: 'API Layer', reason: 'provides data access' }],
      },
    ];

    const prompt = buildDocPrompt(analysis, decisions, modules);

    expect(prompt).toContain('Data Layer');
    expect(prompt).toContain('src/db.ts');
    expect(prompt).toContain('API Layer');
    expect(prompt).toContain('provides data access');
  });

  it('includes decision summaries', () => {
    const analysis = makeAnalysis();
    const decisions: Decision[] = [
      {
        title: 'Database Choice',
        context: 'Need embedded DB',
        choice: 'SQLite with FTS5',
        reasoning: 'No server needed, FTS5 for search',
        alternatives: ['PostgreSQL', 'DuckDB'],
      },
    ];
    const modules: Module[] = [];

    const prompt = buildDocPrompt(analysis, decisions, modules);

    expect(prompt).toContain('Database Choice');
    expect(prompt).toContain('SQLite with FTS5');
    expect(prompt).toContain('PostgreSQL');
  });

  it('includes schema reference', () => {
    const analysis = makeAnalysis();
    const prompt = buildDocPrompt(analysis, [], []);

    expect(prompt).toContain('<project_docs>');
    expect(prompt).toContain('<readme>');
  });

  it('handles missing execution plan gracefully', () => {
    const analysis = makeAnalysis({ executionPlan: undefined, executionResult: undefined });
    const prompt = buildDocPrompt(analysis, [], []);

    expect(prompt).toContain('no execution plan available');
  });
});

// --- writeProjectDocs tests ---

describe('writeProjectDocs', () => {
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

  it('writes all three files when content is non-empty', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const docs: ProjectDocsOutput = {
      readme: '# Test Project\n\nThis is a test.',
      architecture: '## Architecture\n\nTwo components.',
      status: '## Status\n\nAll done.',
    };

    await writeProjectDocs(testSessionId, docs);

    const outputDir = join(getSessionPath(testSessionId), 'output');
    const readmeContent = await readFile(join(outputDir, 'README.md'), 'utf-8');
    const archContent = await readFile(join(outputDir, 'ARCHITECTURE.md'), 'utf-8');
    const statusContent = await readFile(join(outputDir, 'STATUS.md'), 'utf-8');

    expect(readmeContent).toBe('# Test Project\n\nThis is a test.');
    expect(archContent).toBe('## Architecture\n\nTwo components.');
    expect(statusContent).toBe('## Status\n\nAll done.');
  });

  it('skips empty files', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const docs: ProjectDocsOutput = {
      readme: 'Only README',
      architecture: '',
      status: '',
    };

    await writeProjectDocs(testSessionId, docs);

    const outputDir = join(getSessionPath(testSessionId), 'output');
    const readmeContent = await readFile(join(outputDir, 'README.md'), 'utf-8');
    expect(readmeContent).toBe('Only README');

    // ARCHITECTURE.md and STATUS.md should not exist
    await expect(readFile(join(outputDir, 'ARCHITECTURE.md'), 'utf-8')).rejects.toThrow();
    await expect(readFile(join(outputDir, 'STATUS.md'), 'utf-8')).rejects.toThrow();
  });

  it('creates output directory if it does not exist', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const docs: ProjectDocsOutput = {
      readme: 'test',
      architecture: '',
      status: '',
    };

    // Should not throw
    await writeProjectDocs(testSessionId, docs);

    const content = await readFile(
      join(getSessionPath(testSessionId), 'output', 'README.md'),
      'utf-8',
    );
    expect(content).toBe('test');
  });
});

// --- projectDocsPrompt tests ---

describe('projectDocsPrompt', () => {
  it('includes all input sections', () => {
    const prompt = projectDocsPrompt({
      originalRequest: 'Build an API',
      refinedIntent: 'Build a REST API with auth',
      planSummary: '[completed] p1: Create endpoints',
      moduleSummary: '## Auth Module\nHandles JWT',
      decisionSummary: '### JWT vs Session\nChoice: JWT',
    });

    expect(prompt).toContain('Build an API');
    expect(prompt).toContain('Build a REST API with auth');
    expect(prompt).toContain('[completed] p1: Create endpoints');
    expect(prompt).toContain('Auth Module');
    expect(prompt).toContain('JWT vs Session');
    expect(prompt).toContain('<project_docs>');
  });
});
