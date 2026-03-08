import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { rm, readFile } from 'fs/promises';
import { join } from 'path';
import { createSession, getSessionPath } from './session.js';
import {
  saveArtifact,
  loadArtifact,
  listArtifacts,
  listArtifactsByType,
  artifactExists,
  getArtifactContent,
  saveStructuredArtifact,
  loadStructuredArtifact,
  loadArtifactAsContext,
  loadArtifactWithFallback,
  getEffectiveIntent,
  getEffectiveBriefing,
} from './artifact.js';

describe('artifact lifecycle', () => {
  let testSessionId: string;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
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

  it('saves and loads artifacts', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const saved = await saveArtifact(
      session.id,
      'briefing',
      'test-briefing',
      'Briefing content here'
    );

    expect(saved.id).toBeTruthy();
    expect(saved.type).toBe('briefing');
    expect(saved.name).toBe('test-briefing');

    const loaded = await loadArtifact(session.id, 'test-briefing');
    expect(loaded.content).toBe('Briefing content here');
  });

  it('saves artifacts with metadata', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'research', 'test-research', 'Research content', {
      scope: 'external',
      query: 'test query',
    });

    const loaded = await loadArtifact(session.id, 'test-research');
    expect(loaded.metadata?.scope).toBe('external');
    expect(loaded.metadata?.query).toBe('test query');
  });

  it('stores content as plain file without escaping', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const jsonContent = JSON.stringify({ key: "value with \"quotes\"", count: 42 }, null, 2);
    await saveArtifact(session.id, 'research', 'json-test', jsonContent);

    // Read raw file — should be identical to input, no &quot; etc.
    const rawFile = await readFile(
      join(getSessionPath(session.id), 'artifacts', 'json-test.txt'),
      'utf-8'
    );
    expect(rawFile).toBe(jsonContent);
    expect(rawFile).not.toContain('&quot;');

    // Roundtrip via loadArtifact
    const loaded = await loadArtifact(session.id, 'json-test');
    expect(loaded.content).toBe(jsonContent);
  });

  it('lists artifacts', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'briefing', 'briefing-1', 'Content 1');
    await saveArtifact(session.id, 'research', 'research-1', 'Content 2');

    const artifacts = await listArtifacts(session.id);
    expect(artifacts).toContain('briefing-1');
    expect(artifacts).toContain('research-1');
  });

  it('lists artifacts by type', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'briefing', 'briefing-1', 'Content 1');
    await saveArtifact(session.id, 'research', 'research-1', 'Content 2');
    await saveArtifact(session.id, 'research', 'research-2', 'Content 3');

    const research = await listArtifactsByType(session.id, 'research');
    expect(research).toHaveLength(2);
    expect(research.map((a) => a.name)).toContain('research-1');
    expect(research.map((a) => a.name)).toContain('research-2');
  });

  it('checks artifact existence', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'briefing', 'exists', 'Content');

    expect(await artifactExists(session.id, 'exists')).toBe(true);
    expect(await artifactExists(session.id, 'does-not-exist')).toBe(false);
  });

  it('gets artifact content directly', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'output', 'my-output', 'Direct content access');

    const content = await getArtifactContent(session.id, 'my-output');
    expect(content).toBe('Direct content access');
  });

});

describe('structured artifact envelope', () => {
  let testSessionId: string;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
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

  it('roundtrips saveStructuredArtifact + loadStructuredArtifact', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const data = { refinedPrompt: 'A refined prompt' };
    await saveStructuredArtifact(session.id, 'output', 'refined-prompt', 'refinement', data);

    const envelope = await loadStructuredArtifact<typeof data>(session.id, 'refined-prompt');
    expect(envelope.format).toBe('refinement');
    expect(envelope.data).toEqual(data);
    expect(envelope.toolUsage).toBeUndefined();
    expect(envelope.costUsd).toBeUndefined();
  });

  it('loadArtifactAsContext with "raw" format returns string', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveStructuredArtifact(session.id, 'output', 'original-prompt', 'raw', 'My raw prompt');

    const context = await loadArtifactAsContext(session.id, 'original-prompt');
    expect(context).toBe('My raw prompt');
  });

  it('loadArtifactAsContext with typed format returns parsedToContext output', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const data = { refinedPrompt: 'Enhanced prompt text' };
    await saveStructuredArtifact(session.id, 'output', 'refined-prompt', 'refinement', data);

    const context = await loadArtifactAsContext(session.id, 'refined-prompt');
    expect(context).toBe('Enhanced prompt text');
  });

  it('loadArtifactAsContext backward compat — non-JSON returns raw', async () => {
    const session = await createSession();
    testSessionId = session.id;

    // Save as legacy plain text (no envelope)
    await saveArtifact(session.id, 'output', 'legacy-artifact', 'Just plain text');

    const context = await loadArtifactAsContext(session.id, 'legacy-artifact');
    expect(context).toBe('Just plain text');
  });

  it('envelope preserves toolUsage and costUsd', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const data = { query: 'test', scope: 'internal', findings: [], summary: 'summary' };
    const toolUsage = { calls: [], deniedCalls: [], summary: { total: 5, byTool: { Read: 3, Grep: 2 } } };
    await saveStructuredArtifact(session.id, 'research', 'test-research', 'researcher', data, {
      toolUsage,
      costUsd: 0.05,
    });

    const envelope = await loadStructuredArtifact(session.id, 'test-research');
    expect(envelope.format).toBe('researcher');
    expect(envelope.data).toEqual(data);
    expect(envelope.toolUsage).toEqual(toolUsage);
    expect(envelope.costUsd).toBe(0.05);
  });
});

describe('artifact fallback helpers', () => {
  let testSessionId: string;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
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

  it('loadArtifactWithFallback returns first existing artifact', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'output', 'second', 'Second content');

    const result = await loadArtifactWithFallback(session.id, ['first', 'second', 'third']);
    expect(result).toBe('Second content');
  });

  it('loadArtifactWithFallback throws when none exist', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await expect(loadArtifactWithFallback(session.id, ['nope1', 'nope2']))
      .rejects.toThrow('No artifact found among');
  });

  it('getEffectiveIntent prefers final-intent', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'output', 'original-prompt', 'Original');
    await saveArtifact(session.id, 'output', 'refined-prompt', 'Refined');
    await saveArtifact(session.id, 'intent', 'final-intent', 'Final');

    expect(await getEffectiveIntent(session.id)).toBe('Final');
  });

  it('getEffectiveIntent falls back to refined-prompt', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'output', 'original-prompt', 'Original');
    await saveArtifact(session.id, 'output', 'refined-prompt', 'Refined');

    expect(await getEffectiveIntent(session.id)).toBe('Refined');
  });

  it('getEffectiveIntent falls back to original-prompt', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'output', 'original-prompt', 'Original');

    expect(await getEffectiveIntent(session.id)).toBe('Original');
  });

  it('getEffectiveBriefing prefers enhanced-briefing', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'briefing', 'context-briefing', 'Context');
    await saveArtifact(session.id, 'briefing', 'enhanced-briefing', 'Enhanced');

    expect(await getEffectiveBriefing(session.id)).toBe('Enhanced');
  });

  it('getEffectiveBriefing falls back to context-briefing', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await saveArtifact(session.id, 'briefing', 'context-briefing', 'Context');

    expect(await getEffectiveBriefing(session.id)).toBe('Context');
  });

  it('getEffectiveBriefing returns empty string when nothing exists', async () => {
    const session = await createSession();
    testSessionId = session.id;

    expect(await getEffectiveBriefing(session.id)).toBe('');
  });
});
