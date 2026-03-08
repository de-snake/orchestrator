/**
 * /synthesize command - Combine execution outputs into a final document
 *
 * Thin dev CLI wrapper. The real logic lives in cli.ts's synthesize phase.
 *
 * Usage: bun run src/dev.ts synthesize --session <id>
 */

import { existsSync } from 'fs';
import { join } from 'path';
import { loadStructuredArtifact, loadArtifactAsContext, saveStructuredArtifact, getEffectiveIntent } from '../core/artifact.js';
import { createCheckpoint } from '../core/checkpoint.js';
import { globalLogger } from '../core/logger.js';
import { runWrite } from './write.js';
import { synthesisPrompt } from '../core/prompt-registry.js';
import { showStatus } from './status.js';
import { requireSessionArg } from './_shared.js';
import { getSessionPath } from '../core/session.js';
import type { ExecutionResult, ExecutionPlanOutput } from '../core/agent-formats.js';

export async function execute(args: string[]): Promise<void> {
  const sessionId = requireSessionArg(args, 'synthesize --session <id>');
  const logger = globalLogger('synthesize');

  console.log(`\n=== Synthesize Phase ===\n`);
  console.log(`Session: ${sessionId}\n`);

  await createCheckpoint(sessionId, 'synthesize', 'started');

  // Load intent
  const intent = await getEffectiveIntent(sessionId);

  // Load execution plan to check for deliverables
  const planEnvelope = await loadStructuredArtifact<ExecutionPlanOutput>(sessionId, 'execution-plan');
  const deliverables = planEnvelope.data.deliverables;

  // Load execution result to find completed plans
  const execEnvelope = await loadStructuredArtifact<ExecutionResult>(sessionId, 'execution-result');
  const execResult = execEnvelope.data;

  // Collect outputs from all completed plans across all waves
  const outputParts: string[] = [];
  for (const wave of execResult.waves) {
    for (const plan of wave.planResults) {
      if (plan.status !== 'completed') continue;
      try {
        const content = await loadArtifactAsContext(sessionId, plan.artifactName);
        outputParts.push(`<exec id="${plan.planId}" title="${plan.title}">\n${content}\n</exec>`);
      } catch {
        logger.warn(`Could not load artifact ${plan.artifactName}, skipping`);
      }
    }
  }

  const executionOutputs = outputParts.join('\n\n');

  // Determine synthesis mode: deliverables-aware or legacy
  const outputDir = deliverables && deliverables.length > 0
    ? join(getSessionPath(sessionId), 'output')
    : undefined;

  // Synthesize via writer agent
  console.log(`Synthesizing ${outputParts.length} execution outputs...\n`);
  if (deliverables && deliverables.length > 0) {
    console.log(`Refining ${deliverables.length} deliverable(s)...`);
  }

  const synthesisResult = await runWrite(
    synthesisPrompt({ intent, executionOutputs, deliverables, outputDir }),
    sessionId,
    'writer'
  );
  await saveStructuredArtifact(sessionId, 'output', 'synthesis-result', 'writer', synthesisResult.parsed);

  // Deliverable manifest check
  if (deliverables && deliverables.length > 0 && outputDir) {
    console.log('\n--- Deliverable Manifest ---');
    for (const d of deliverables) {
      const filePath = join(outputDir, d.filename);
      const exists = existsSync(filePath);
      console.log(`  ${exists ? '[OK]' : '[MISSING]'} ${d.filename}`);
    }
  }

  console.log('\n=== Synthesis Complete ===\n');
  console.log(synthesisResult.text);
  console.log(`\nCost: $${synthesisResult.costUsd.toFixed(4)}`);

  await createCheckpoint(sessionId, 'synthesize', 'ended');

  await showStatus(sessionId);
}
