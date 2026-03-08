import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { rm } from 'fs/promises';
import { startSession } from './start.js';
import { loadSession, getSessionPath, sessionExists } from '../core/session.js';
import { listCheckpoints } from '../core/checkpoint.js';
import { loadArtifactAsContext } from '../core/artifact.js';

describe('start command', () => {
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

  it('creates a new session with prompt', async () => {
    testSessionId = await startSession('Test prompt for start command');

    expect(testSessionId).toBeTruthy();

    const session = await loadSession(testSessionId);
    expect(session.currentPhase).toBe('init');

    // Prompt is stored as artifact
    const prompt = await loadArtifactAsContext(testSessionId, 'original-prompt');
    expect(prompt).toBe('Test prompt for start command');
  });

  it('creates init checkpoint', async () => {
    testSessionId = await startSession('Test prompt');

    const checkpoints = await listCheckpoints(testSessionId);
    expect(checkpoints.length).toBeGreaterThan(0);
    expect(checkpoints[0]).toContain('init_ended');
  });

  it('session exists after creation', async () => {
    testSessionId = await startSession('Test prompt');

    expect(await sessionExists(testSessionId)).toBe(true);
  });
});
