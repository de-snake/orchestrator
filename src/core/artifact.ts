/**
 * Artifact persistence system
 * Saves and loads output artifacts for sessions
 *
 * Storage format:
 *   {name}.txt       - raw content (never escaped/encoded)
 *   {name}.meta.json - small metadata (id, type, createdAt, custom metadata)
 */

import { writeFile, readFile, readdir, mkdir } from 'fs/promises';
import { join } from 'path';
import type { Artifact, ArtifactType } from '../types/index.js';
import { getSessionPath } from './session.js';
import { createLogger } from './logger.js';
import { parsedToContext } from './agent-formats.js';

export interface ArtifactEnvelope<T = unknown> {
  format: string;       // AGENT_FORMATS key or "raw"
  data: T;              // typed parsed object or string
  toolUsage?: unknown;  // optional, for research
  costUsd?: number;     // optional
}

/**
 * Generate a unique artifact ID
 */
export function generateArtifactId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 6);
  return `${timestamp}-${random}`;
}

interface ArtifactMeta {
  id: string;
  sessionId: string;
  type: ArtifactType;
  name: string;
  createdAt: string;
  metadata?: Record<string, string>;
}

/**
 * Save an artifact
 */
export async function saveArtifact(
  sessionId: string,
  type: ArtifactType,
  name: string,
  content: string,
  metadata?: Record<string, string>
): Promise<Artifact> {
  const logger = createLogger({ sessionId, source: 'artifact' });
  const id = generateArtifactId();
  const createdAt = new Date().toISOString();

  const artifact: Artifact = {
    id,
    sessionId,
    type,
    name,
    content,
    createdAt,
    metadata,
  };

  const artifactsDir = join(getSessionPath(sessionId), 'artifacts');
  await mkdir(artifactsDir, { recursive: true });

  // Content as plain file (no escaping)
  const contentPath = join(artifactsDir, `${name}.txt`);
  await writeFile(contentPath, content, 'utf-8');

  // Metadata as small JSON sidecar
  const meta: ArtifactMeta = { id, sessionId, type, name, createdAt, metadata };
  const metaPath = join(artifactsDir, `${name}.meta.json`);
  await writeFile(metaPath, JSON.stringify(meta), 'utf-8');

  logger.info(`Artifact saved: ${name}`, { type, id });
  return artifact;
}

/**
 * Load an artifact by name
 */
export async function loadArtifact(sessionId: string, name: string): Promise<Artifact> {
  const artifactsDir = join(getSessionPath(sessionId), 'artifacts');

  const content = await readFile(join(artifactsDir, `${name}.txt`), 'utf-8');
  const metaRaw = await readFile(join(artifactsDir, `${name}.meta.json`), 'utf-8');
  const meta: ArtifactMeta = JSON.parse(metaRaw);

  return {
    id: meta.id,
    sessionId: meta.sessionId,
    type: meta.type,
    name: meta.name,
    content,
    createdAt: meta.createdAt,
    metadata: meta.metadata,
  };
}

/**
 * List all artifacts for a session
 */
export async function listArtifacts(sessionId: string): Promise<string[]> {
  const artifactsDir = join(getSessionPath(sessionId), 'artifacts');
  try {
    const files = await readdir(artifactsDir);
    return files
      .filter((f) => f.endsWith('.meta.json'))
      .map((f) => f.replace('.meta.json', ''));
  } catch {
    return [];
  }
}

/**
 * List artifacts by type
 */
export async function listArtifactsByType(
  sessionId: string,
  type: ArtifactType
): Promise<Artifact[]> {
  const names = await listArtifacts(sessionId);
  const artifacts: Artifact[] = [];

  for (const name of names) {
    const artifact = await loadArtifact(sessionId, name);
    if (artifact.type === type) {
      artifacts.push(artifact);
    }
  }

  return artifacts;
}

/**
 * Check if artifact exists
 */
export async function artifactExists(sessionId: string, name: string): Promise<boolean> {
  const names = await listArtifacts(sessionId);
  return names.includes(name);
}

/**
 * Get artifact content directly
 */
export async function getArtifactContent(sessionId: string, name: string): Promise<string> {
  const artifactsDir = join(getSessionPath(sessionId), 'artifacts');
  return readFile(join(artifactsDir, `${name}.txt`), 'utf-8');
}

/**
 * Save an artifact with a structured JSON envelope
 */
export async function saveStructuredArtifact<T>(
  sessionId: string,
  type: ArtifactType,
  name: string,
  format: string,
  data: T,
  options?: { metadata?: Record<string, string>; toolUsage?: unknown; costUsd?: number }
): Promise<Artifact> {
  const envelope: ArtifactEnvelope<T> = { format, data };
  if (options?.toolUsage) envelope.toolUsage = options.toolUsage;
  if (options?.costUsd !== undefined) envelope.costUsd = options.costUsd;
  return saveArtifact(sessionId, type, name, JSON.stringify(envelope, null, 2), options?.metadata);
}

/**
 * Load an artifact and parse its JSON envelope
 */
export async function loadStructuredArtifact<T = unknown>(
  sessionId: string,
  name: string
): Promise<ArtifactEnvelope<T>> {
  const content = await getArtifactContent(sessionId, name);
  return JSON.parse(content);
}

/**
 * Load an artifact and return its content as context text.
 * For envelope artifacts: uses parsedToContext() to derive clean text.
 * For legacy plain-text artifacts: returns raw content (backward compat).
 */
/**
 * Try artifact names in order, return first that exists.
 * Throws if none exist.
 */
export async function loadArtifactWithFallback(sessionId: string, names: string[]): Promise<string> {
  for (const name of names) {
    if (await artifactExists(sessionId, name)) {
      return loadArtifactAsContext(sessionId, name);
    }
  }
  throw new Error(`No artifact found among: ${names.join(', ')}`);
}

/**
 * Get the effective intent: final-intent → refined-prompt → original-prompt.
 * Superset of the old "refined-prompt → original-prompt" chain.
 */
export async function getEffectiveIntent(sessionId: string): Promise<string> {
  return loadArtifactWithFallback(sessionId, ['final-intent', 'refined-prompt', 'original-prompt']);
}

/**
 * Get the effective briefing: enhanced-briefing → context-briefing.
 * Returns '' if neither exists.
 */
export async function getEffectiveBriefing(sessionId: string): Promise<string> {
  try {
    return await loadArtifactWithFallback(sessionId, ['enhanced-briefing', 'context-briefing']);
  } catch {
    return '';
  }
}

export async function loadArtifactAsContext(
  sessionId: string,
  name: string
): Promise<string> {
  const content = await getArtifactContent(sessionId, name);
  try {
    const envelope = JSON.parse(content);
    if (envelope.format && 'data' in envelope) {
      if (envelope.format === 'raw') return String(envelope.data);
      return parsedToContext(envelope.format, envelope.data);
    }
  } catch { /* backward compat: non-JSON artifacts return raw */ }
  return content;
}
