import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { stat, readFile, rm } from 'fs/promises';
import { join } from 'path';
import { getSessionPath, sessionExists } from '../../session.js';
import { extractDecisions, type WriteFn } from '../decision-extractor.js';
import { decomposeIntoModules } from '../module-decomposer.js';

const mockRunWrite: WriteFn = vi.fn().mockResolvedValue({
  text: `## Decision 1: Use SQLite for storage
**Context**: Need persistent storage
**Choice**: SQLite with FTS5
**Reasoning**: Built-in to Bun

## Decision 2: MCP Architecture
**Context**: Need external interface
**Choice**: MCP tools over stdio
**Reasoning**: Standard protocol
`,
  parsed: {},
  xml: {},
  costUsd: 0.01,
});

// Integration test against real session mlb1djw9-065xnv
// Tests run only when the session exists on disk

describe('summarize integration', () => {
  const testSessionId = 'mlb1djw9-065xnv';
  let summaryDir: string;
  let sessionAvailable = false;

  beforeAll(async () => {
    // Check if the test session exists
    sessionAvailable = await sessionExists(testSessionId);
    if (sessionAvailable) {
      summaryDir = join(getSessionPath(testSessionId), 'summary');
    }
  });

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(async () => {
    // Clean up generated summary directory after tests
    if (sessionAvailable && summaryDir) {
      try {
        await rm(summaryDir, { recursive: true });
      } catch {
        // Ignore if doesn't exist
      }
    }
  });

  it.skipIf(!sessionExists)('generates complete summary for real session', async () => {
    if (!sessionAvailable) {
      console.log('Skipping: test session not available');
      return;
    }

    // Import dynamically to avoid loading issues in test environment
    const { analyzeSession } = await import('../session-analyzer.js');
    const { generateSummary, writeSummaryFiles } = await import('../summary-writer.js');

    // Run summarization
    const analysis = await analyzeSession(testSessionId);

    // Verify analysis extracted expected data
    expect(analysis.request.original).toContain('knowledge');
    expect(analysis.executionResult).toBeDefined();
    expect(analysis.executionPlan).toBeDefined();

    const decisions = await extractDecisions(testSessionId, analysis, mockRunWrite);
    // With mock, should have decisions
    expect(decisions.length).toBeGreaterThan(0);

    const modules = await decomposeIntoModules(testSessionId, analysis, mockRunWrite);
    expect(modules.length).toBeGreaterThan(0);

    const files = await generateSummary(testSessionId, analysis, decisions, modules);

    await writeSummaryFiles(testSessionId, files);

    // Verify all expected files are created
    expect(await fileExists(join(summaryDir, 'README.md'))).toBe(true);
    expect(await fileExists(join(summaryDir, 'decisions.md'))).toBe(true);
    expect(await fileExists(join(summaryDir, 'timeline.md'))).toBe(true);
    expect(await fileExists(join(summaryDir, 'gaps.md'))).toBe(true);
    expect(await fileExists(join(summaryDir, 'modules'))).toBe(true);

    // Verify README contains original request
    const readme = await readFile(join(summaryDir, 'README.md'), 'utf-8');
    expect(readme).toContain('# Session Summary');
    expect(readme).toContain('knowledge');

    // Verify decisions.md has non-empty decisions
    const decisionsContent = await readFile(join(summaryDir, 'decisions.md'), 'utf-8');
    expect(decisionsContent).toContain('# Key Decisions');
    expect(decisionsContent).toContain('## Decision');

    // Verify at least one module file exists
    const moduleFiles = await import('fs/promises').then(fs =>
      fs.readdir(join(summaryDir, 'modules'))
    );
    expect(moduleFiles.length).toBeGreaterThan(0);
    expect(moduleFiles.some(f => f.endsWith('.md'))).toBe(true);
  }, 30000);

  it.skipIf(!sessionExists)('README contains KG MCP implementation details', async () => {
    if (!sessionAvailable) return;

    const readmePath = join(summaryDir, 'README.md');
    if (!(await fileExists(readmePath))) {
      console.log('Skipping: README not generated yet');
      return;
    }

    const readme = await readFile(readmePath, 'utf-8');

    // Check for session-specific content
    expect(readme).toContain(testSessionId);
    expect(readme.toLowerCase()).toContain('mcp');
  });

  it.skipIf(!sessionExists)('timeline shows 6+ execution waves', async () => {
    if (!sessionAvailable) return;

    const timelinePath = join(summaryDir, 'timeline.md');
    if (!(await fileExists(timelinePath))) {
      console.log('Skipping: timeline not generated yet');
      return;
    }

    const timeline = await readFile(timelinePath, 'utf-8');

    // Session mlb1djw9-065xnv had 7 waves (0-6)
    expect(timeline).toContain('Wave 0');
    expect(timeline).toContain('Wave 6');
  });

  it.skipIf(!sessionExists)('gaps identifies the failed test plan', async () => {
    if (!sessionAvailable) return;

    const gapsPath = join(summaryDir, 'gaps.md');
    if (!(await fileExists(gapsPath))) {
      console.log('Skipping: gaps not generated yet');
      return;
    }

    const gaps = await readFile(gapsPath, 'utf-8');

    // Session had p7 (tests) that failed
    expect(gaps.toLowerCase()).toContain('test');
    expect(gaps.toLowerCase()).toContain('failed');
  });
});

async function fileExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}
