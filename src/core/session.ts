/**
 * Session directory management
 * Creates and manages session directories under /sessions
 */

import { mkdir, readdir, stat, readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import type { SessionState, Phase } from '../types/index.js';
import { serialize, parse, findChild, getText } from './xml-utils.js';
import type { XmlNode } from '../types/index.js';

const SESSIONS_DIR = join(import.meta.dirname, '../../sessions');

/**
 * Generate a unique session ID
 */
export function generateSessionId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `${timestamp}-${random}`;
}

/**
 * Get the path to a session directory
 */
export function getSessionPath(sessionId: string): string {
  return join(SESSIONS_DIR, sessionId);
}

/**
 * Create a new session directory with initial structure
 */
export async function createSession(): Promise<SessionState> {
  const id = generateSessionId();
  const sessionPath = getSessionPath(id);

  // Create directory structure
  await mkdir(sessionPath, { recursive: true });
  await mkdir(join(sessionPath, 'logs'), { recursive: true });
  await mkdir(join(sessionPath, 'artifacts'), { recursive: true });
  await mkdir(join(sessionPath, 'checkpoints'), { recursive: true });

  const now = new Date().toISOString();
  const state: SessionState = {
    id,
    createdAt: now,
    updatedAt: now,
    currentPhase: 'init',
    phases: [
      {
        phase: 'init',
        startedAt: now,
        status: 'completed',
        endedAt: now,
      },
    ],
  };

  // Save initial state
  await saveState(state);

  return state;
}

/**
 * List all sessions
 */
export async function listSessions(): Promise<string[]> {
  try {
    const entries = await readdir(SESSIONS_DIR);
    const sessions: string[] = [];

    for (const entry of entries) {
      try {
        const entryPath = join(SESSIONS_DIR, entry);
        const stats = await stat(entryPath);
        if (stats.isDirectory()) {
          await stat(join(entryPath, 'state.xml'));
          sessions.push(entry);
        }
      } catch {
        // Entry removed between readdir and stat, or not a valid session
      }
    }

    return sessions;
  } catch {
    return [];
  }
}

/**
 * Load session state from state.xml
 */
export async function loadSession(sessionId: string): Promise<SessionState> {
  const statePath = join(getSessionPath(sessionId), 'state.xml');
  const content = await readFile(statePath, 'utf-8');
  return parseState(content);
}

/**
 * Save session state to state.xml
 */
export async function saveState(state: SessionState): Promise<void> {
  const statePath = join(getSessionPath(state.id), 'state.xml');
  const xml = serializeState(state);
  await writeFile(statePath, xml, 'utf-8');
}

/**
 * Update session state
 */
export async function updateSession(
  sessionId: string,
  updates: Partial<SessionState>
): Promise<SessionState> {
  const current = await loadSession(sessionId);
  const updated: SessionState = {
    ...current,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await saveState(updated);
  return updated;
}

/**
 * Transition session to a new phase
 */
export async function transitionPhase(
  sessionId: string,
  newPhase: Phase
): Promise<SessionState> {
  const current = await loadSession(sessionId);
  const now = new Date().toISOString();

  // Mark current phase as completed
  const phases = current.phases.map((p) => {
    if (p.phase === current.currentPhase && p.status === 'in_progress') {
      return { ...p, status: 'completed' as const, endedAt: now };
    }
    return p;
  });

  // Add new phase
  phases.push({
    phase: newPhase,
    startedAt: now,
    status: 'in_progress',
  });

  const updated: SessionState = {
    ...current,
    currentPhase: newPhase,
    phases,
    updatedAt: now,
  };

  await saveState(updated);
  return updated;
}

/**
 * Check if a session exists
 */
export async function sessionExists(sessionId: string): Promise<boolean> {
  try {
    await stat(join(getSessionPath(sessionId), 'state.xml'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Serialize SessionState to XML string
 */
export function serializeState(state: SessionState): string {
  const phasesNode: XmlNode = {
    tag: 'phases',
    children: state.phases.map((p) => ({
      tag: 'phase',
      attributes: {
        name: p.phase,
        status: p.status,
        startedAt: p.startedAt,
        ...(p.endedAt ? { endedAt: p.endedAt } : {}),
      },
    })),
  };

  const stateNode: XmlNode = {
    tag: 'session',
    attributes: { id: state.id },
    children: [
      { tag: 'createdAt', text: state.createdAt },
      { tag: 'updatedAt', text: state.updatedAt },
      { tag: 'currentPhase', text: state.currentPhase },
      phasesNode,
    ],
  };

  return `<?xml version="1.0" encoding="UTF-8"?>\n${serialize(stateNode)}`;
}

/**
 * Parse XML string to SessionState
 */
export function parseState(xml: string): SessionState {
  // Strip XML declaration if present
  const content = xml.replace(/^<\?xml[^?]*\?>\s*/, '');
  const node = parse(content);

  if (node.tag !== 'session') {
    throw new Error(`Expected <session>, got <${node.tag}>`);
  }

  const id = node.attributes?.id;
  if (!id) {
    throw new Error('Session missing id attribute');
  }

  const createdAt = getText(findChild(node, 'createdAt')!);
  const updatedAt = getText(findChild(node, 'updatedAt')!);
  const currentPhase = getText(findChild(node, 'currentPhase')!) as Phase;

  const phasesNode = findChild(node, 'phases');
  const phases = phasesNode?.children
    ?.filter((c): c is XmlNode => typeof c !== 'string')
    .map((p) => ({
      phase: p.attributes!.name as Phase,
      status: p.attributes!.status as 'pending' | 'in_progress' | 'completed' | 'failed',
      startedAt: p.attributes!.startedAt,
      endedAt: p.attributes?.endedAt,
    })) ?? [];

  return {
    id,
    createdAt,
    updatedAt,
    currentPhase,
    phases,
  };
}
