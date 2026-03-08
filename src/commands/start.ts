/**
 * /start command - Create a new orchestrator session
 *
 * Usage: bun run src/cli.ts start "your prompt here"
 */

import { createSession } from '../core/session.js';
import { createCheckpoint } from '../core/checkpoint.js';
import { saveStructuredArtifact } from '../core/artifact.js';
import { globalLogger } from '../core/logger.js';

export async function execute(args: string[]): Promise<void> {
  const logger = globalLogger('start');

  // Parse arguments
  const prompt = args.join(' ').trim();

  if (!prompt) {
    console.error('Error: No prompt provided');
    console.error('Usage: orchestrator start "your prompt here"');
    process.exit(1);
  }

  logger.info('Creating new session', { promptLength: prompt.length });

  try {
    // Create the session
    const session = await createSession();

    // Save prompt as artifact
    await saveStructuredArtifact(session.id, 'output', 'original-prompt', 'raw', prompt);

    // Create initial checkpoint
    await createCheckpoint(session.id, 'init', 'ended');

    // Output session info
    console.log('\n=== Session Created ===');
    console.log(`Session ID: ${session.id}`);
    console.log(`Prompt: ${prompt.slice(0, 100)}${prompt.length > 100 ? '...' : ''}`);
    console.log(`\nNext steps:`);
    console.log(`  1. Run: orchestrator question --session ${session.id}`);
    console.log(`  2. Answer the clarifying questions`);
    console.log(`  3. Run: orchestrator context --session ${session.id}`);
  } catch (err) {
    logger.error('Failed to create session', { error: String(err) });
    console.error('Error creating session:', err);
    process.exit(1);
  }
}

/**
 * Start a session programmatically
 */
export async function startSession(prompt: string): Promise<string> {
  const session = await createSession();
  await saveStructuredArtifact(session.id, 'output', 'original-prompt', 'raw', prompt);
  await createCheckpoint(session.id, 'init', 'ended');
  return session.id;
}
