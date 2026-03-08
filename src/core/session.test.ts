import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { rm } from 'fs/promises';
import { join } from 'path';
import {
  generateSessionId,
  createSession,
  loadSession,
  listSessions,
  updateSession,
  transitionPhase,
  sessionExists,
  serializeState,
  parseState,
  getSessionPath,
} from './session.js';
import type { SessionState } from '../types/index.js';

const SESSIONS_DIR = join(import.meta.dirname, '../../sessions');

describe('generateSessionId', () => {
  it('generates unique IDs', () => {
    const id1 = generateSessionId();
    const id2 = generateSessionId();
    expect(id1).not.toBe(id2);
  });

  it('generates IDs in expected format', () => {
    const id = generateSessionId();
    expect(id).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
  });
});

describe('serializeState / parseState', () => {
  it('round-trips session state', () => {
    const state: SessionState = {
      id: 'test-123',
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z',
      currentPhase: 'init',
      phases: [
        {
          phase: 'init',
          startedAt: '2024-01-01T00:00:00.000Z',
          status: 'completed',
          endedAt: '2024-01-01T00:00:00.000Z',
        },
      ],
    };

    const xml = serializeState(state);
    const parsed = parseState(xml);

    expect(parsed.id).toBe(state.id);
    expect(parsed.currentPhase).toBe(state.currentPhase);
    expect(parsed.phases).toHaveLength(1);
    expect(parsed.phases[0].phase).toBe('init');
  });
});

describe('session lifecycle', () => {
  let testSessionId: string;

  afterEach(async () => {
    // Cleanup test sessions
    if (testSessionId) {
      try {
        await rm(getSessionPath(testSessionId), { recursive: true });
      } catch {
        // Ignore
      }
    }
  });

  it('creates a new session', async () => {
    const state = await createSession();
    testSessionId = state.id;

    expect(state.id).toBeTruthy();
    expect(state.currentPhase).toBe('init');
    expect(state.phases).toHaveLength(1);
    expect(state.phases[0].status).toBe('completed');
  });

  it('loads an existing session', async () => {
    const created = await createSession();
    testSessionId = created.id;

    const loaded = await loadSession(created.id);
    expect(loaded.id).toBe(created.id);
    expect(loaded.currentPhase).toBe('init');
  });

  it('updates session state', async () => {
    const created = await createSession();
    testSessionId = created.id;

    const updated = await updateSession(created.id, {
      currentPhase: 'question',
    });

    expect(updated.currentPhase).toBe('question');
    // updatedAt should be >= created time (could be same millisecond)
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(created.updatedAt).getTime()
    );
  });

  it('transitions phases', async () => {
    const created = await createSession();
    testSessionId = created.id;

    const transitioned = await transitionPhase(created.id, 'question');

    expect(transitioned.currentPhase).toBe('question');
    expect(transitioned.phases).toHaveLength(2);
    expect(transitioned.phases[1].phase).toBe('question');
    expect(transitioned.phases[1].status).toBe('in_progress');
  });

  it('checks session existence', async () => {
    const created = await createSession();
    testSessionId = created.id;

    expect(await sessionExists(created.id)).toBe(true);
    expect(await sessionExists('nonexistent-id')).toBe(false);
  });

  it('lists sessions', async () => {
    const created = await createSession();
    testSessionId = created.id;

    const sessions = await listSessions();
    expect(sessions).toContain(created.id);
  });
});
