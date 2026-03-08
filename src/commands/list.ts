/**
 * /list command - List all sessions
 */

import { listSessions, loadSession } from '../core/session.js';
import { loadArtifactAsContext } from '../core/artifact.js';

export async function execute(_args: string[]): Promise<void> {
  const sessions = await listSessions();

  if (sessions.length === 0) {
    console.log('No sessions found.');
    console.log('Create one with: orchestrator start "your prompt"');
    return;
  }

  console.log('\n=== Sessions ===\n');

  for (const sessionId of sessions) {
    try {
      const session = await loadSession(sessionId);
      const originalPrompt = await loadArtifactAsContext(sessionId, 'original-prompt').catch(() => '(no prompt)');
      const truncatedPrompt =
        originalPrompt.slice(0, 50) +
        (originalPrompt.length > 50 ? '...' : '');

      console.log(`${sessionId}`);
      console.log(`  Phase: ${session.currentPhase}`);
      console.log(`  Prompt: ${truncatedPrompt}`);
      console.log(`  Created: ${session.createdAt}`);
      console.log('');
    } catch {
      console.log(`${sessionId} (unable to load)`);
    }
  }
}

/**
 * Get sessions as structured data (for programmatic use)
 */
export async function getSessions(): Promise<Array<{
  id: string;
  phase: string;
  prompt: string;
  createdAt: string;
}>> {
  const sessionIds = await listSessions();
  const sessions = [];

  for (const id of sessionIds) {
    try {
      const session = await loadSession(id);
      const prompt = await loadArtifactAsContext(id, 'original-prompt').catch(() => '');
      sessions.push({
        id,
        phase: session.currentPhase,
        prompt,
        createdAt: session.createdAt,
      });
    } catch {
      // Skip invalid sessions
    }
  }

  return sessions;
}
