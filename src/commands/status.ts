/**
 * /status command - Show session status
 */

import { loadSession, sessionExists } from '../core/session.js';
import { listCheckpoints, needsRecovery } from '../core/checkpoint.js';
import { listArtifacts, loadArtifactAsContext, artifactExists } from '../core/artifact.js';
import { requireSessionArg } from './_shared.js';

export async function execute(args: string[]): Promise<void> {
  const sessionId = requireSessionArg(args, 'orchestrator status --session <session_id>');
  await showStatus(sessionId);
}

/**
 * Display session status (also usable programmatically)
 */
export async function showStatus(sessionId: string): Promise<void> {
  if (!(await sessionExists(sessionId))) {
    console.error(`Session not found: ${sessionId}`);
    process.exit(1);
  }

  const session = await loadSession(sessionId);
  const checkpoints = await listCheckpoints(sessionId);
  const artifacts = await listArtifacts(sessionId);
  const recovery = await needsRecovery(sessionId);

  // Load prompts from artifacts
  const originalPrompt = await loadArtifactAsContext(sessionId, 'original-prompt').catch(() => null);
  const refinedPrompt = await loadArtifactAsContext(sessionId, 'refined-prompt').catch(() => null);

  console.log('\n=== Session Status ===\n');
  console.log(`ID: ${session.id}`);
  console.log(`Current Phase: ${session.currentPhase}`);
  console.log(`Created: ${session.createdAt}`);
  console.log(`Updated: ${session.updatedAt}`);

  if (originalPrompt) {
    console.log('\nOriginal Prompt:');
    console.log(`  ${originalPrompt.slice(0, 200)}${originalPrompt.length > 200 ? '...' : ''}`);
  }

  if (refinedPrompt) {
    console.log('\nRefined Prompt:');
    console.log(`  ${refinedPrompt.slice(0, 200)}${refinedPrompt.length > 200 ? '...' : ''}`);
  }

  console.log('\nPhases:');
  for (const phase of session.phases) {
    const status =
      phase.status === 'completed'
        ? '✓'
        : phase.status === 'in_progress'
          ? '→'
          : phase.status === 'failed'
            ? '✗'
            : '○';
    console.log(`  ${status} ${phase.phase} (${phase.status})`);
  }

  if (checkpoints.length > 0) {
    console.log('\nCheckpoints:');
    for (const cp of checkpoints.slice(-5)) {
      console.log(`  - ${cp}`);
    }
    if (checkpoints.length > 5) {
      console.log(`  ... and ${checkpoints.length - 5} more`);
    }
  }

  if (artifacts.length > 0) {
    console.log('\nArtifacts:');
    for (const artifact of artifacts) {
      console.log(`  - ${artifact}`);
    }
  }

  if (recovery.needsRecovery) {
    console.log('\n⚠️  Recovery needed:');
    console.log(`  Incomplete phase: ${recovery.incompletePhase}`);
    console.log(`  Last checkpoint: ${recovery.lastCheckpoint?.id}`);
  }
}

/**
 * Get session status as structured data
 */
export async function getStatus(sessionId: string) {
  if (!(await sessionExists(sessionId))) {
    return null;
  }

  const session = await loadSession(sessionId);
  const checkpoints = await listCheckpoints(sessionId);
  const artifacts = await listArtifacts(sessionId);
  const recovery = await needsRecovery(sessionId);
  const originalPrompt = await loadArtifactAsContext(sessionId, 'original-prompt').catch(() => null);
  const refinedPrompt = await loadArtifactAsContext(sessionId, 'refined-prompt').catch(() => null);

  return {
    session,
    checkpoints,
    artifacts,
    recovery,
    originalPrompt,
    refinedPrompt,
  };
}
