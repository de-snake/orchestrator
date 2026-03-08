/**
 * Orchestrator - Multi-agent task orchestration system
 *
 * Main exports for programmatic usage.
 */

// Types
export * from './types/index.js';

// Core utilities
export { escapeXml, unescapeXml, serialize, parse, getText, findChild, findChildren, document } from './core/xml-utils.js';

// Session management
export {
  generateSessionId,
  getSessionPath,
  createSession,
  listSessions,
  loadSession,
  saveState,
  updateSession,
  transitionPhase,
  sessionExists,
  serializeState,
  parseState,
} from './core/session.js';

// State management
export {
  createStateManager,
  getSessionState,
  canProceedToPhase,
  getNextPhase,
} from './core/state.js';

// Checkpoints
export {
  createCheckpoint,
  loadCheckpoint,
  listCheckpoints,
  getLatestCheckpoint,
  needsRecovery,
  recoverFromCheckpoint,
} from './core/checkpoint.js';

// Artifacts
export {
  saveArtifact,
  loadArtifact,
  listArtifacts,
  listArtifactsByType,
  artifactExists,
  getArtifactContent,
  saveStructuredArtifact,
  loadStructuredArtifact,
  loadArtifactAsContext,
} from './core/artifact.js';
export type { ArtifactEnvelope } from './core/artifact.js';

// Agent runner
export {
  loadAgentPrompt,
  spawnAgent,
  runAgent,
  agentExists,
  extractXml,
  AgentError,
} from './core/agent-runner.js';

// Logging
export { createLogger, globalLogger, serializeLogEntry } from './core/logger.js';

// Commands (for programmatic use)
export { startSession } from './commands/start.js';
export { executeWave } from './commands/executeWave.js';
export { getSessions } from './commands/list.js';
export { showStatus, getStatus } from './commands/status.js';
