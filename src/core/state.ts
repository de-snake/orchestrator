/**
 * Session state management
 * Higher-level state operations built on session.ts
 */

import type { SessionState, Phase } from '../types/index.js';
import {
  loadSession,
  saveState,
  updateSession,
  transitionPhase,
  sessionExists,
} from './session.js';
import { createLogger } from './logger.js';

export interface StateManager {
  getState(): Promise<SessionState>;
  setState(updates: Partial<SessionState>): Promise<SessionState>;
  startPhase(phase: Phase): Promise<SessionState>;
  completePhase(phase: Phase): Promise<SessionState>;
  failPhase(phase: Phase, error: string): Promise<SessionState>;
  isInPhase(phase: Phase): Promise<boolean>;
  hasCompletedPhase(phase: Phase): Promise<boolean>;
}

/**
 * Create a state manager for a session
 */
export function createStateManager(sessionId: string): StateManager {
  const logger = createLogger({ sessionId, source: 'state' });

  async function assertExists() {
    if (!(await sessionExists(sessionId))) {
      throw new Error(`Session not found: ${sessionId}`);
    }
  }

  return {
    async getState(): Promise<SessionState> {
      await assertExists();
      return loadSession(sessionId);
    },

    async setState(updates: Partial<SessionState>): Promise<SessionState> {
      await assertExists();
      logger.debug('Updating state', { updates: Object.keys(updates) });
      return updateSession(sessionId, updates);
    },

    async startPhase(phase: Phase): Promise<SessionState> {
      await assertExists();
      logger.info(`Starting phase: ${phase}`);
      return transitionPhase(sessionId, phase);
    },

    async completePhase(phase: Phase): Promise<SessionState> {
      await assertExists();
      const state = await loadSession(sessionId);
      const now = new Date().toISOString();

      const phases = state.phases.map((p) => {
        if (p.phase === phase && p.status === 'in_progress') {
          return { ...p, status: 'completed' as const, endedAt: now };
        }
        return p;
      });

      logger.info(`Completed phase: ${phase}`);
      return updateSession(sessionId, { phases, updatedAt: now });
    },

    async failPhase(phase: Phase, error: string): Promise<SessionState> {
      await assertExists();
      const state = await loadSession(sessionId);
      const now = new Date().toISOString();

      const phases = state.phases.map((p) => {
        if (p.phase === phase && p.status === 'in_progress') {
          return { ...p, status: 'failed' as const, endedAt: now };
        }
        return p;
      });

      logger.error(`Phase failed: ${phase}`, { error });
      return updateSession(sessionId, { phases, updatedAt: now });
    },

    async isInPhase(phase: Phase): Promise<boolean> {
      const state = await loadSession(sessionId);
      return state.currentPhase === phase;
    },

    async hasCompletedPhase(phase: Phase): Promise<boolean> {
      const state = await loadSession(sessionId);
      return state.phases.some((p) => p.phase === phase && p.status === 'completed');
    },
  };
}

/**
 * Get a read-only view of session state
 */
export async function getSessionState(sessionId: string): Promise<SessionState> {
  return loadSession(sessionId);
}

/**
 * Check if session can proceed to a given phase
 */
export async function canProceedToPhase(sessionId: string, targetPhase: Phase): Promise<boolean> {
  const state = await loadSession(sessionId);

  const phaseOrder: Phase[] = ['init', 'question', 'context', 'deepQuestion', 'deepContext', 'shape', 'execute', 'usability', 'synthesize', 'summarize', 'verify', 'complete'];
  const currentIndex = phaseOrder.indexOf(state.currentPhase);
  const targetIndex = phaseOrder.indexOf(targetPhase);

  // Can only proceed to next phase or repeat current
  return targetIndex <= currentIndex + 1;
}

/**
 * Get the next phase in sequence
 */
export function getNextPhase(currentPhase: Phase): Phase | null {
  const phaseOrder: Phase[] = ['init', 'question', 'context', 'deepQuestion', 'deepContext', 'shape', 'execute', 'usability', 'synthesize', 'summarize', 'verify', 'complete'];
  const currentIndex = phaseOrder.indexOf(currentPhase);

  if (currentIndex === -1 || currentIndex >= phaseOrder.length - 1) {
    return null;
  }

  return phaseOrder[currentIndex + 1];
}
