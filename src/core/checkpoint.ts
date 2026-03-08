/**
 * Checkpoint system for crash recovery
 * Creates snapshots at phase boundaries for recovery
 */

import { writeFile, readFile, readdir, stat } from 'fs/promises';
import { join } from 'path';
import type { Checkpoint, SessionState, Phase } from '../types/index.js';
import { getSessionPath, loadSession, serializeState, parseState } from './session.js';
import { serialize, parse, findChild, getText } from './xml-utils.js';
import type { XmlNode } from '../types/index.js';
import { createLogger } from './logger.js';

/**
 * Create a checkpoint
 */
export async function createCheckpoint(
  sessionId: string,
  phase: Phase | string,
  event: 'started' | 'ended' | string
): Promise<Checkpoint> {
  const logger = createLogger({ sessionId, source: 'checkpoint' });
  const state = await loadSession(sessionId);
  const timestamp = new Date().toISOString();
  const id = `${phase}_${event}_${timestamp.replace(/[:.]/g, '-')}`;

  const checkpoint: Checkpoint = {
    id,
    sessionId,
    phase,
    event,
    timestamp,
    stateSnapshot: state,
  };

  const checkpointPath = join(getSessionPath(sessionId), 'checkpoints', `${id}.xml`);
  const xml = serializeCheckpoint(checkpoint);
  await writeFile(checkpointPath, xml, 'utf-8');

  logger.info(`Checkpoint created: ${phase}_${event}`);
  return checkpoint;
}

/**
 * Load a specific checkpoint
 */
export async function loadCheckpoint(sessionId: string, checkpointId: string): Promise<Checkpoint> {
  const checkpointPath = join(getSessionPath(sessionId), 'checkpoints', `${checkpointId}.xml`);
  const content = await readFile(checkpointPath, 'utf-8');
  return parseCheckpoint(content);
}

/**
 * List all checkpoints for a session
 */
export async function listCheckpoints(sessionId: string): Promise<string[]> {
  const checkpointsDir = join(getSessionPath(sessionId), 'checkpoints');
  try {
    const files = await readdir(checkpointsDir);
    return files
      .filter((f) => f.endsWith('.xml'))
      .map((f) => f.replace('.xml', ''))
      .sort((a, b) => {
        // Parse checkpoint ID: {phase}_{event}_{timestamp}
        const partsA = a.split('_');
        const partsB = b.split('_');
        const timestampA = partsA.slice(2).join('_');
        const timestampB = partsB.slice(2).join('_');

        // Sort by timestamp first
        if (timestampA !== timestampB) {
          return timestampA.localeCompare(timestampB);
        }

        // If same timestamp, "started" comes before "ended"
        const eventOrder = { started: 0, ended: 1 };
        const eventA = partsA[1] as 'started' | 'ended';
        const eventB = partsB[1] as 'started' | 'ended';
        return (eventOrder[eventA] ?? 0) - (eventOrder[eventB] ?? 0);
      });
  } catch {
    return [];
  }
}

/**
 * Get the latest checkpoint for a session
 */
export async function getLatestCheckpoint(sessionId: string): Promise<Checkpoint | null> {
  const checkpoints = await listCheckpoints(sessionId);
  if (checkpoints.length === 0) {
    return null;
  }

  const latestId = checkpoints[checkpoints.length - 1];
  return loadCheckpoint(sessionId, latestId);
}

/**
 * Check if recovery is needed (started but not ended)
 */
export async function needsRecovery(sessionId: string): Promise<{
  needsRecovery: boolean;
  incompletePhase?: Phase;
  lastCheckpoint?: Checkpoint;
}> {
  const checkpoints = await listCheckpoints(sessionId);
  if (checkpoints.length === 0) {
    return { needsRecovery: false };
  }

  // Group checkpoints by phase
  const phaseCheckpoints = new Map<Phase, { started?: string; ended?: string }>();

  for (const cpId of checkpoints) {
    const parts = cpId.split('_');
    const phase = parts[0] as Phase;
    const event = parts[1] as 'started' | 'ended';

    if (!phaseCheckpoints.has(phase)) {
      phaseCheckpoints.set(phase, {});
    }
    phaseCheckpoints.get(phase)![event] = cpId;
  }

  // Find any phase that was started but not ended
  for (const [phase, cps] of phaseCheckpoints) {
    if (cps.started && !cps.ended) {
      const lastCheckpoint = await loadCheckpoint(sessionId, cps.started);
      return {
        needsRecovery: true,
        incompletePhase: phase,
        lastCheckpoint,
      };
    }
  }

  return { needsRecovery: false };
}

/**
 * Recover session from last checkpoint
 */
export async function recoverFromCheckpoint(sessionId: string): Promise<SessionState | null> {
  const logger = createLogger({ sessionId, source: 'checkpoint' });
  const { needsRecovery: shouldRecover, lastCheckpoint } = await needsRecovery(sessionId);

  if (!shouldRecover || !lastCheckpoint) {
    logger.info('No recovery needed');
    return null;
  }

  logger.warn(`Recovering from checkpoint: ${lastCheckpoint.id}`);
  return lastCheckpoint.stateSnapshot;
}

/**
 * Serialize checkpoint to XML
 */
export function serializeCheckpoint(checkpoint: Checkpoint): string {
  const stateXml = serializeState(checkpoint.stateSnapshot);
  // Extract just the session element without the XML declaration
  const stateContent = stateXml.replace(/^<\?xml[^?]*\?>\s*/, '');
  // Parse into XmlNode so it embeds as nested XML (not escaped text)
  const stateNode = parse(stateContent);

  const node: XmlNode = {
    tag: 'checkpoint',
    attributes: { id: checkpoint.id },
    children: [
      { tag: 'sessionId', text: checkpoint.sessionId },
      { tag: 'phase', text: checkpoint.phase },
      { tag: 'event', text: checkpoint.event },
      { tag: 'timestamp', text: checkpoint.timestamp },
      { tag: 'stateSnapshot', children: [stateNode] },
    ],
  };

  return `<?xml version="1.0" encoding="UTF-8"?>\n${serialize(node)}`;
}

/**
 * Parse checkpoint from XML
 */
export function parseCheckpoint(xml: string): Checkpoint {
  const content = xml.replace(/^<\?xml[^?]*\?>\s*/, '');
  const node = parse(content);

  if (node.tag !== 'checkpoint') {
    throw new Error(`Expected <checkpoint>, got <${node.tag}>`);
  }

  const id = node.attributes?.id;
  if (!id) {
    throw new Error('Checkpoint missing id attribute');
  }

  const sessionId = getText(findChild(node, 'sessionId')!);
  const phase = getText(findChild(node, 'phase')!) as Phase;
  const event = getText(findChild(node, 'event')!) as 'started' | 'ended';
  const timestamp = getText(findChild(node, 'timestamp')!);

  const stateSnapshotNode = findChild(node, 'stateSnapshot')!;
  const sessionNode = stateSnapshotNode.children![0] as XmlNode;
  const stateSnapshot = parseState(serialize(sessionNode));

  return {
    id,
    sessionId,
    phase,
    event,
    timestamp,
    stateSnapshot,
  };
}
