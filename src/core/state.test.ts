import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { rm } from 'fs/promises';
import { createSession, getSessionPath } from './session.js';
import {
  createStateManager,
  getSessionState,
  canProceedToPhase,
  getNextPhase,
} from './state.js';

describe('createStateManager', () => {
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

  it('gets current state', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const manager = createStateManager(session.id);
    const state = await manager.getState();

    expect(state.id).toBe(session.id);
    expect(state.currentPhase).toBe('init');
  });

  it('starts a new phase', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const manager = createStateManager(session.id);
    const updated = await manager.startPhase('question');

    expect(updated.currentPhase).toBe('question');
    expect(updated.phases).toHaveLength(2);
    expect(updated.phases[1].status).toBe('in_progress');
  });

  it('completes a phase', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const manager = createStateManager(session.id);
    await manager.startPhase('question');
    const updated = await manager.completePhase('question');

    const questionPhase = updated.phases.find((p) => p.phase === 'question');
    expect(questionPhase?.status).toBe('completed');
    expect(questionPhase?.endedAt).toBeDefined();
  });

  it('fails a phase', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const manager = createStateManager(session.id);
    await manager.startPhase('question');
    const updated = await manager.failPhase('question', 'Test error');

    const questionPhase = updated.phases.find((p) => p.phase === 'question');
    expect(questionPhase?.status).toBe('failed');
  });

  it('checks if in phase', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const manager = createStateManager(session.id);
    expect(await manager.isInPhase('init')).toBe(true);
    expect(await manager.isInPhase('question')).toBe(false);
  });

  it('checks if phase completed', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const manager = createStateManager(session.id);
    expect(await manager.hasCompletedPhase('init')).toBe(true);
    expect(await manager.hasCompletedPhase('question')).toBe(false);
  });

  it('throws for nonexistent session', async () => {
    const manager = createStateManager('nonexistent-id');
    await expect(manager.getState()).rejects.toThrow('Session not found');
  });
});

describe('getSessionState', () => {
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

  it('returns read-only state', async () => {
    const session = await createSession();
    testSessionId = session.id;

    const state = await getSessionState(session.id);
    expect(state.id).toBe(session.id);
  });
});

describe('canProceedToPhase', () => {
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

  it('allows proceeding to next phase', async () => {
    const session = await createSession();
    testSessionId = session.id;

    expect(await canProceedToPhase(session.id, 'question')).toBe(true);
  });

  it('disallows skipping phases', async () => {
    const session = await createSession();
    testSessionId = session.id;

    expect(await canProceedToPhase(session.id, 'deepContext')).toBe(false);
  });
});

describe('getNextPhase', () => {
  it('returns next phase in sequence', () => {
    expect(getNextPhase('init')).toBe('question');
    expect(getNextPhase('question')).toBe('context');
    expect(getNextPhase('context')).toBe('deepQuestion');
    expect(getNextPhase('deepQuestion')).toBe('deepContext');
    expect(getNextPhase('deepContext')).toBe('shape');
    expect(getNextPhase('shape')).toBe('execute');
    expect(getNextPhase('execute')).toBe('usability');
    expect(getNextPhase('usability')).toBe('synthesize');
    expect(getNextPhase('synthesize')).toBe('summarize');
    expect(getNextPhase('summarize')).toBe('verify');
    expect(getNextPhase('verify')).toBe('complete');
  });

  it('returns null for complete phase', () => {
    expect(getNextPhase('complete')).toBe(null);
  });
});
