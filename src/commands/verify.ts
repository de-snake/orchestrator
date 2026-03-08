/**
 * /verify command - Goal-backward verification of requirements against implementation
 *
 * Checks each requirement (R0–Rn) against execution evidence and produces
 * a per-requirement pass/fail traceability report.
 *
 * Usage: bun run src/dev.ts verify --session <id>
 */

import { loadStructuredArtifact, loadArtifactAsContext, saveStructuredArtifact, artifactExists } from '../core/artifact.js';
import { createCheckpoint } from '../core/checkpoint.js';
import { createLogger } from '../core/logger.js';
import {
  parseOutput,
  parsedToContext,
  type RequirementsOutput,
  type BigPictureOutput,
  type ExecutionResult,
  type VerificationOutput,
} from '../core/agent-formats.js';
import { goalVerificationPrompt } from '../core/prompt-registry.js';
import { runSpecializedAgent } from '../core/specialized-agent.js';
import { showStatus } from './status.js';
import { requireSessionArg } from './_shared.js';

export interface VerifyResult {
  verification: VerificationOutput;
  costUsd: number;
}

/**
 * Run the verify phase: load requirements + execution evidence, run goal-verifier agent
 */
export async function runVerify(sessionId: string): Promise<VerifyResult> {
  const logger = createLogger({ sessionId, source: 'verify' });

  // Check if already completed (resume)
  if (await artifactExists(sessionId, 'verification')) {
    logger.info('Verification already completed, loading cached result');
    const envelope = await loadStructuredArtifact<VerificationOutput>(sessionId, 'verification');
    return { verification: envelope.data, costUsd: 0 };
  }

  // Load requirements
  const reqEnvelope = await loadStructuredArtifact<RequirementsOutput>(sessionId, 'requirements');
  const requirementsContext = parsedToContext('requirements', reqEnvelope.data);

  // Load big picture
  let bigPictureContext = '';
  try {
    bigPictureContext = await loadArtifactAsContext(sessionId, 'big-picture');
  } catch {
    logger.warn('No big-picture artifact found, proceeding without');
  }

  // Load execution evidence from all completed plans
  const execEnvelope = await loadStructuredArtifact<ExecutionResult>(sessionId, 'execution-result');
  const execResult = execEnvelope.data;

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

  const executionOutputs = outputParts.length > 0
    ? outputParts.join('\n\n')
    : `Execution summary: ${execResult.summary}\nOverall status: ${execResult.overallStatus}`;

  // Run goal-verifier agent
  console.log('Running goal-backward verification...');
  const { result } = await runSpecializedAgent(
    'goal-verifier',
    goalVerificationPrompt({
      requirements: requirementsContext,
      bigPicture: bigPictureContext,
      executionOutputs,
    }),
    { sessionId, intentForDomainExtraction: requirementsContext },
  );

  const verification = parseOutput<VerificationOutput>('verification', result.xml);

  // Save artifact
  await saveStructuredArtifact(
    sessionId, 'analysis', 'verification', 'verification', verification,
    { costUsd: result.costUsd },
  );

  logger.info('Verification complete', {
    overall: verification.overallVerdict,
    pass: verification.items.filter(i => i.verdict === 'pass').length,
    fail: verification.items.filter(i => i.verdict === 'fail').length,
  });

  return { verification, costUsd: result.costUsd ?? 0 };
}

export async function execute(args: string[]): Promise<void> {
  const sessionId = requireSessionArg(args, 'verify --session <id>');
  const logger = createLogger({ sessionId, source: 'verify' });

  console.log(`\n=== Verify Phase ===\n`);
  console.log(`Session: ${sessionId}\n`);

  try {
    await createCheckpoint(sessionId, 'verify', 'started');

    const { verification, costUsd } = await runVerify(sessionId);

    // Display results table
    console.log('\n--- Verification Results ---\n');
    for (const item of verification.items) {
      const icon = item.verdict === 'pass' ? '✅' : '❌';
      console.log(`${icon} ${item.requirementId} (${item.status}): ${item.requirementText}`);
      console.log(`  Evidence: ${item.evidence}`);
      if (item.gap) console.log(`  Gap: ${item.gap}`);
      console.log('');
    }

    console.log(`Overall Verdict: ${verification.overallVerdict.toUpperCase()}`);
    console.log(`Summary: ${verification.summary}`);

    if (verification.unaddressedGaps.length > 0) {
      console.log('\nUnaddressed Gaps:');
      for (const gap of verification.unaddressedGaps) {
        console.log(`  - ${gap}`);
      }
    }

    if (costUsd > 0) console.log(`\nCost: $${costUsd.toFixed(4)}`);

    await createCheckpoint(sessionId, 'verify', 'ended');
    await showStatus(sessionId);
  } catch (err) {
    logger.error('Verify phase failed', { error: String(err) });
    console.error('Error:', err);
    process.exit(1);
  }
}
