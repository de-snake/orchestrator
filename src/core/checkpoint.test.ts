import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { rm } from 'fs/promises';
import { createSession, getSessionPath } from './session.js';
import {
  createCheckpoint,
  loadCheckpoint,
  listCheckpoints,
  getLatestCheckpoint,
  needsRecovery,
  serializeCheckpoint,
  parseCheckpoint,
} from './checkpoint.js';
import type { Checkpoint, SessionState } from '../types/index.js';

describe('checkpoint serialization', () => {
  it('round-trips checkpoint data', () => {
    const state: SessionState = {
      id: 'test-session',
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z',
      currentPhase: 'question',
      phases: [
        { phase: 'init', startedAt: '2024-01-01T00:00:00.000Z', status: 'completed' },
      ],
    };

    const checkpoint: Checkpoint = {
      id: 'question_started_2024-01-01T12-00-00-000Z',
      sessionId: 'test-session',
      phase: 'question',
      event: 'started',
      timestamp: '2024-01-01T12:00:00.000Z',
      stateSnapshot: state,
    };

    const xml = serializeCheckpoint(checkpoint);
    const parsed = parseCheckpoint(xml);

    expect(parsed.id).toBe(checkpoint.id);
    expect(parsed.sessionId).toBe(checkpoint.sessionId);
    expect(parsed.phase).toBe(checkpoint.phase);
    expect(parsed.event).toBe(checkpoint.event);
    expect(parsed.stateSnapshot.currentPhase).toBe('question');
  });
});

describe('checkpoint lifecycle', () => {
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

  it('creates and loads checkpoints', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const checkpoint = await createCheckpoint(session.id, 'question', 'started');

    expect(checkpoint.sessionId).toBe(session.id);
    expect(checkpoint.phase).toBe('question');
    expect(checkpoint.event).toBe('started');

    const loaded = await loadCheckpoint(session.id, checkpoint.id);
    expect(loaded.id).toBe(checkpoint.id);
    expect(loaded.stateSnapshot.currentPhase).toBe('init');
  });

  it('lists checkpoints in order', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await createCheckpoint(session.id, 'question', 'started');
    await new Promise((r) => setTimeout(r, 10)); // Small delay
    await createCheckpoint(session.id, 'question', 'ended');

    const checkpoints = await listCheckpoints(session.id);
    expect(checkpoints).toHaveLength(2);
    expect(checkpoints[0]).toContain('question_started');
    expect(checkpoints[1]).toContain('question_ended');
  });

  it('gets latest checkpoint', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await createCheckpoint(session.id, 'question', 'started');
    await new Promise((r) => setTimeout(r, 10));
    const latest = await createCheckpoint(session.id, 'question', 'ended');

    const retrieved = await getLatestCheckpoint(session.id);
    expect(retrieved?.id).toBe(latest.id);
  });

  it('returns null for empty checkpoints', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const latest = await getLatestCheckpoint(session.id);
    expect(latest).toBeNull();
  });
});

describe('needsRecovery', () => {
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

  it('returns false when no checkpoints', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const result = await needsRecovery(session.id);
    expect(result.needsRecovery).toBe(false);
  });

  it('returns false when all phases complete', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await createCheckpoint(session.id, 'question', 'started');
    await createCheckpoint(session.id, 'question', 'ended');

    const result = await needsRecovery(session.id);
    expect(result.needsRecovery).toBe(false);
  });

  it('returns true when phase started but not ended', async () => {
    const session = await createSession();
    testSessionId = session.id;

    await createCheckpoint(session.id, 'question', 'started');

    const result = await needsRecovery(session.id);
    expect(result.needsRecovery).toBe(true);
    expect(result.incompletePhase).toBe('question');
    expect(result.lastCheckpoint).toBeDefined();
  });
});
