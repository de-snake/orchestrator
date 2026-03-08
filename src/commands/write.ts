/**
 * /write command - Call writer agent to synthesize content
 *
 * Generic wrapper around the writer agent. Accepts content and produces a document.
 * Used by cli.ts for prompt refinement (specialization='distiller') and
 * briefing synthesis (specialization='briefing').
 *
 * Usage: bun run src/dev.ts write --session <id> --input <artifact-name>
 */

import { getArtifactContent } from '../core/artifact.js';
import { createCheckpoint } from '../core/checkpoint.js';
import { runAgent } from '../core/agent-runner.js';
import { createLogger } from '../core/logger.js';
import { parseOutput, parsedToContext } from '../core/agent-formats.js';
import { resolveSpecializedAgent } from '../core/specialized-agent.js';
import { requireSessionArg } from './_shared.js';
import type { XmlNode } from '../types/index.js';

export interface WriteResult {
  text: string;       // derived context text (for display and legacy callers)
  parsed: unknown;    // typed parsed object (for artifact storage)
  xml: XmlNode;
  costUsd: number;
}

/**
 * Run writer agent with provided content.
 *
 * @param content - The prompt content to send to the writer
 * @param sessionId - Session ID for artifact storage and logging
 * @param formatName - Output format name (e.g. 'writer', 'refinement', 'intent')
 * @param specializationName - Optional specialization for tool resolution (e.g. 'distiller', 'briefing', 'synthesis')
 */
export async function runWrite(
  content: string,
  sessionId: string,
  formatName: string = 'writer',
  specializationName?: string,
): Promise<WriteResult> {
  const logger = createLogger({ sessionId, source: 'write' });

  logger.info(`Running writer agent (format: ${formatName})`, { inputLength: content.length });
  await createCheckpoint(sessionId, 'write', `write_${formatName}_started`);

  // Resolve specialization and tools if a specialization name is provided
  let boundsOverride: { tools?: string[]; maxTurns?: number; skipPermissions?: boolean } | undefined;
  if (specializationName) {
    const { resolved, tools } = await resolveSpecializedAgent(specializationName, content, sessionId);
    boundsOverride = {
      tools,
      maxTurns: resolved.config.maxTurns,
      skipPermissions: resolved.config.skipPermissions,
    };
  }

  const result = await runAgent('writer', content, {
    sessionId,
    formatName,
    boundsOverride,
  });

  // Parse to typed object, then derive context text
  const parsed = parseOutput(formatName, result.xml);
  const text = parsedToContext(formatName, parsed);

  logger.info('Writer agent completed', { outputLength: text.length, format: formatName });
  await createCheckpoint(sessionId, 'write', `write_${formatName}_ended`);

  return {
    text,
    parsed,
    xml: result.xml,
    costUsd: result.costUsd ?? 0,
  };
}


export async function execute(args: string[]): Promise<void> {
  const sessionId = requireSessionArg(args, 'orchestrator write --session <id> --input <artifact-name> [--format writer|refinement]');

  // Parse --input argument (artifact name to read as content)
  const inputIndex = args.indexOf('--input');
  if (inputIndex === -1 || !args[inputIndex + 1]) {
    console.error('Error: --input <artifact-name> required');
    process.exit(1);
  }
  const inputName = args[inputIndex + 1];

  // Parse --format argument (optional)
  const formatIndex = args.indexOf('--format');
  const formatName = formatIndex !== -1 && args[formatIndex + 1]
    ? args[formatIndex + 1]
    : 'writer';

  try {
    const content = await getArtifactContent(sessionId, inputName);

    console.log(`\n=== Write (format: ${formatName}) ===\n`);
    console.log(`Input: ${inputName} (${content.length} chars)`);

    const result = await runWrite(content, sessionId, formatName);

    console.log('\n=== Output ===\n');
    console.log(result.text);
    console.log(`\nCost: $${result.costUsd.toFixed(4)}`);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
}
