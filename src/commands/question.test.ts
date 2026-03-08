import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { rm } from 'fs/promises';
import { startSession } from './start.js';
import { loadSession, getSessionPath } from '../core/session.js';
import { loadArtifactAsContext } from '../core/artifact.js';

// Note: Full integration tests require the claude CLI and would run actual agents.
// These unit tests verify the command structure and state transitions.

describe('question command structure', () => {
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

  it('session is created before question phase', async () => {
    testSessionId = await startSession('Test prompt for question phase');

    const session = await loadSession(testSessionId);
    expect(session.currentPhase).toBe('init');

    const prompt = await loadArtifactAsContext(testSessionId, 'original-prompt');
    expect(prompt).toBe('Test prompt for question phase');
  });
});
