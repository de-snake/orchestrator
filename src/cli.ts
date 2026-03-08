#!/usr/bin/env bun
/**
 * Orchestrator CLI - Phase orchestration
 *
 * Chains commands (agent wrappers) into phases.
 * Each phase: manages state transitions, checkpoints, artifact chaining.
 * Each command: wraps one agent with its own validation/retries.
 *
 * Usage:
 *   orchestrator "your prompt"            # New session, full flow
 *   orchestrator --session <id>           # Resume existing session
 *   orchestrator --skip-questions "prompt" # Skip interactive questions
 */

import { startSession } from './commands/start.js';
import { runSummarize } from './commands/summarize.js';
import { runVerify } from './commands/verify.js';
import { buildDocPrompt, writeProjectDocs } from './core/summarization/doc-builder.js';
import { generateStateDigest } from './core/summarization/summary-writer.js';
import { executeWave } from './commands/executeWave.js';
import { runQuestionPhase } from './commands/question.js';
import { runTopicResearch, loadResearchFromArtifact } from './commands/research.js';
import { runWrite } from './commands/write.js';
import { showStatus } from './commands/status.js';
import { join } from 'path';
import { mkdir } from 'fs/promises';
import { loadSession, getSessionPath } from './core/session.js';
import { createStateManager } from './core/state.js';
import { createCheckpoint, needsRecovery } from './core/checkpoint.js';
import { saveStructuredArtifact, loadStructuredArtifact, loadArtifactAsContext, artifactExists, getEffectiveIntent, getEffectiveBriefing } from './core/artifact.js';
import { globalLogger } from './core/logger.js';
import { runSpecializedAgent } from './core/specialized-agent.js';
import type { TopicName } from './constants/index.js';
import {
  parseOutput,
  parsedToContext,
  computeWaves,
  type ExecutionPlanOutput,
  type ExecutionResult,
  type WaveResult,
  type PlanItem,
  type AnalysisOutput,
  type Deliverable,
  type RequirementsOutput,
  type ShapesOutput,
  type FitCheckMatrixOutput,
  type SelectedShapeOutput,
  type DetailedShapeOutput,
  type BreadboardOutput,
  type SlicesOutput,
  type BigPictureOutput,
  type UsabilityOutput,
  type ProjectDocsOutput,
  type VerificationOutput,
} from './core/agent-formats.js';
import { assignDeliverables } from './core/deliverable-setter.js';
import { assignSpecializations } from './core/specialist-assigner.js';
import {
  refinementPrompt,
  briefingSynthesisPrompt,
  intentSynthesisPrompt,
  atomizePrompt,
  planGeneratorPrompt,
  atomizeEvaluationPrompt,
  synthesisPrompt,
  requirementsDistillationPrompt,
  shapeGenerationPrompt,
  distinctnessEvaluationPrompt,
  fitCheckPrompt,
  shapeSelectionPrompt,
  spikeResolutionPrompt,
  shapeDetailingPrompt,
  breadboardingPrompt,
  slicingPrompt,
  bigPicturePrompt,
  perSlicePlannerPrompt,
  usabilityEvaluatorPrompt,
  goalVerificationPrompt,
} from './core/prompt-registry.js';
import { validatePlanStructure, validatePlan, formatValidationFeedback } from './core/plan-validation.js';
import { formatCriteriaForPrompt, ATOMIZER_FEEDBACK_FORMAT } from './constants/evaluation.js';
import {
  buildRefinementFeedback,
  REFINEMENT_MAX_ITERATIONS,
  REFINEMENT_PASS_THRESHOLD,
  REFINEMENT_EARLY_EXIT_DELTA,
} from './constants/tuning.js';

// --- CLI ---

interface OrchestratorOptions {
  sessionId?: string;
  prompt?: string;
  skipQuestions?: boolean;
  skipConfirm?: boolean;
  answersFile?: string;
}

function parseArgs(args: string[]): OrchestratorOptions {
  const options: OrchestratorOptions = {};

  let i = 0;
  while (i < args.length) {
    const arg = args[i];

    if (arg === '--session' && args[i + 1]) {
      options.sessionId = args[i + 1];
      i += 2;
    } else if (arg === '--skip-questions') {
      options.skipQuestions = true;
      i += 1;
    } else if (arg === '--skip-confirm') {
      options.skipConfirm = true;
      i += 1;
    } else if (arg === '--answers' && args[i + 1]) {
      options.answersFile = args[i + 1];
      i += 2;
    } else if (arg === '--help' || arg === '-h') {
      showHelp();
      process.exit(0);
    } else if (!arg.startsWith('--')) {
      options.prompt = args.slice(i).join(' ');
      break;
    } else {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    }
  }

  return options;
}

function showHelp(): void {
  console.log(`
Orchestrator - Multi-agent task orchestration

Usage:
  orchestrator <prompt>                    Start new session and run full flow
  orchestrator --session <id>              Resume existing session
  orchestrator --skip-questions <prompt>   Skip interactive question phase

Options:
  --session <id>       Resume an existing session
  --skip-questions     Skip the interactive question phase
  --skip-confirm       Skip post-shape implementation confirmation
  --help, -h           Show this help

Examples:
  orchestrator "Build a REST API for user management"
  orchestrator --session abc123
  orchestrator --skip-questions "Quick analysis task"

For manual phase execution, use: bun run src/dev.ts <command>
`);
}

async function main(): Promise<void> {
  const logger = globalLogger('orchestrator');
  const options = parseArgs(process.argv.slice(2));

  if (!options.sessionId && !options.prompt) {
    showHelp();
    process.exit(1);
  }

  let sessionId: string;

  if (options.sessionId) {
    sessionId = options.sessionId;
    logger.info(`Resuming session: ${sessionId}`);
    console.log(`\nResuming session: ${sessionId}\n`);
  } else {
    logger.info('Starting new session');
    sessionId = await startSession(options.prompt!);
    console.log(`\nSession created: ${sessionId}\n`);
  }

  // Check for crash recovery
  const recovery = await needsRecovery(sessionId);
  if (recovery.needsRecovery) {
    logger.warn(`Recovery needed for phase: ${recovery.incompletePhase}`);
    console.log(`⚠️  Previous run interrupted at: ${recovery.incompletePhase}`);
    console.log('Resuming from last checkpoint...\n');
  }

  await orchestrate(sessionId, options);
}

async function orchestrate(sessionId: string, options: OrchestratorOptions): Promise<void> {
  const logger = globalLogger('orchestrator');
  const session = await loadSession(sessionId);
  const stateManager = createStateManager(sessionId);

  const phaseOrder = ['init', 'question', 'context', 'deepQuestion', 'deepContext', 'shape', 'execute', 'usability', 'synthesize', 'summarize', 'verify', 'complete'];
  const currentIndex = phaseOrder.indexOf(session.currentPhase);

  for (let i = currentIndex; i < phaseOrder.length; i++) {
    const phase = phaseOrder[i];

    switch (phase) {
      // ── Init ──────────────────────────────────────────────────────

      case 'init':
        logger.info('Init phase complete');
        break;

      // ── Question: analyst agent → readline → writer agent (refine) ─

      case 'question': {
        if (options.skipQuestions) {
          logger.info('Skipping question phase');
          console.log('Skipping question phase...\n');
          break;
        }

        console.log('=== Question Phase ===\n');
        await stateManager.startPhase('question');
        await createCheckpoint(sessionId, 'question', 'started');

        const originalPrompt = await loadArtifactAsContext(sessionId, 'original-prompt');

        // 1. Question command (analyst agent + readline or file answers)
        const { qaPairs, questionCount } = await runQuestionPhase(originalPrompt, sessionId, { answersFile: options.answersFile });

        if (questionCount > 0 && qaPairs) {
          // 2. Write command (writer agent) to refine prompt
          console.log('\nRefining prompt based on your answers...\n');
          const refined = await runWrite(refinementPrompt({ originalPrompt, qaPairs }), sessionId, 'refinement', 'distiller');
          await saveStructuredArtifact(sessionId, 'output', 'refined-prompt', 'refinement', refined.parsed);
          console.log('\n=== Refined Prompt ===\n');
          console.log(refined.text);
        } else {
          console.log('No clarifying questions needed. Using original prompt.\n');
        }

        await stateManager.completePhase('question');
        await createCheckpoint(sessionId, 'question', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      // ── Context: researcher agents (parallel) → writer agent (brief)

      case 'context': {
        console.log('=== Context Phase ===\n');
        await stateManager.startPhase('context');
        await createCheckpoint(sessionId, 'context', 'started');

        const prompt = await getEffectiveIntent(sessionId);

        // 1. Research — try loading from artifacts (resume), else run fresh
        const topics: TopicName[] = ['overview'];
        const results = await Promise.all(
          topics.map(async (name) => {
            const cached = await loadResearchFromArtifact(sessionId, name);
            if (cached) {
              console.log(`${name}: loaded from artifact (resume)`);
              return cached;
            }
            return runTopicResearch(prompt, sessionId, name, 1);
          })
        );

        for (let j = 0; j < topics.length; j++) {
          console.log(`${topics[j]}: ${results[j].toolUsage.summary.total} tool calls, $${results[j].costUsd.toFixed(4)}`);
        }

        // 2. Synthesize briefing (write command)
        console.log('\nSynthesizing briefing...');
        const sources = results.map(r => r.formattedSource).join('\n\n');
        const briefingPrompt = briefingSynthesisPrompt({ prompt, sources });
        const briefing = await runWrite(briefingPrompt, sessionId, 'writer', 'briefing');
        await saveStructuredArtifact(sessionId, 'briefing', 'context-briefing', 'writer', briefing.parsed);
        console.log('\n--- Briefing Created ---\n');
        console.log(briefing.text.slice(0, 500) + (briefing.text.length > 500 ? '...' : ''));

        await stateManager.completePhase('context');
        await createCheckpoint(sessionId, 'context', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      // ── Deep Question: briefing-informed questions → intent synthesis ─

      case 'deepQuestion': {
        console.log('=== Deep Question Phase ===\n');
        await stateManager.startPhase('deepQuestion');
        await createCheckpoint(sessionId, 'deepQuestion', 'started');

        const originalPrompt = await loadArtifactAsContext(sessionId, 'original-prompt');

        // Load context briefing from previous phase
        let contextBriefing = '';
        if (await artifactExists(sessionId, 'context-briefing')) {
          contextBriefing = await loadArtifactAsContext(sessionId, 'context-briefing');
        }

        // 1. Question command with briefing context
        const { qaPairs, questionCount } = await runQuestionPhase(originalPrompt, sessionId, {
          answersFile: options.answersFile,
          contextBriefing,
          artifactName: 'deep-questions',
        });

        // 2. Intent synthesis
        const qaPairsForIntent = questionCount > 0 && qaPairs ? qaPairs : '(No additional questions needed)';

        console.log('\nSynthesizing intent...');
        const intentResult = await runWrite(
          intentSynthesisPrompt({ originalPrompt, qaPairs: qaPairsForIntent, contextBriefing }),
          sessionId,
          'intent',
          'distiller'
        );
        await saveStructuredArtifact(sessionId, 'intent', 'final-intent', 'intent', intentResult.parsed);
        console.log('\n--- Intent Synthesized ---\n');
        console.log(intentResult.text.slice(0, 500) + (intentResult.text.length > 500 ? '...' : ''));

        await stateManager.completePhase('deepQuestion');
        await createCheckpoint(sessionId, 'deepQuestion', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      // ── Deep Context: 7-scope parallel research → enhanced briefing ─

      case 'deepContext': {
        console.log('=== Deep Context Phase ===\n');
        await stateManager.startPhase('deepContext');
        await createCheckpoint(sessionId, 'deepContext', 'started');

        const DEEP_TOPICS: TopicName[] = ['overview', 'stack', 'features', 'architecture', 'pitfalls'];
        const DEEP_DEPTH = 2;

        // Load intent and briefing
        const intent = await getEffectiveIntent(sessionId);
        const contextBriefing = await getEffectiveBriefing(sessionId);

        // Research all topics in parallel — resume from artifacts where possible
        const deepResults = await Promise.all(
          DEEP_TOPICS.map(async (name) => {
            const cached = await loadResearchFromArtifact(sessionId, `deep-${name}`);
            if (cached) {
              console.log(`deep-${name}: loaded from artifact (resume)`);
              return cached;
            }
            console.log(`deep-${name}: researching...`);
            return runTopicResearch(intent, sessionId, name, DEEP_DEPTH, {
              contextBriefing,
              artifactPrefix: 'deep-',
            });
          })
        );

        for (let j = 0; j < DEEP_TOPICS.length; j++) {
          console.log(`deep-${DEEP_TOPICS[j]}: ${deepResults[j].toolUsage.summary.total} tool calls, $${deepResults[j].costUsd.toFixed(4)}`);
        }

        // Synthesize enhanced briefing (merge mode)
        console.log('\nSynthesizing enhanced briefing...');
        const sources = deepResults.map(r => r.formattedSource).join('\n\n');
        const enhancedBriefingResult = await runWrite(
          briefingSynthesisPrompt({
            prompt: intent,
            sources,
            originalBriefing: contextBriefing || undefined,
          }),
          sessionId,
          'writer',
          'briefing'
        );
        await saveStructuredArtifact(sessionId, 'briefing', 'enhanced-briefing', 'writer', enhancedBriefingResult.parsed);
        console.log('\n--- Enhanced Briefing Created ---\n');
        console.log(enhancedBriefingResult.text.slice(0, 500) + (enhancedBriefingResult.text.length > 500 ? '...' : ''));

        await stateManager.completePhase('deepContext');
        await createCheckpoint(sessionId, 'deepContext', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      // ── Shape: requirements distillation + shape generation ─────────

      case 'shape': {
        console.log('=== Shape Phase ===\n');
        await stateManager.startPhase('shape');
        await createCheckpoint(sessionId, 'shape', 'started');

        const intent = await getEffectiveIntent(sessionId);
        const enhancedBriefing = await getEffectiveBriefing(sessionId);

        // --- AG1: Requirements distillation ---
        console.log('Distilling requirements...');
        const { result: reqResult } = await runSpecializedAgent(
          'requirements-distiller',
          requirementsDistillationPrompt({ intent, enhancedBriefing }),
          { sessionId, intentForDomainExtraction: intent },
        );
        const requirements = parseOutput<RequirementsOutput>('requirements', reqResult.xml);
        await saveStructuredArtifact(sessionId, 'analysis', 'requirements', 'requirements', requirements);

        console.log(`Requirements: ${requirements.requirements.length} items`);
        for (const r of requirements.requirements) {
          console.log(`  [${r.id}] ${r.text} (${r.status})`);
        }

        // --- AG2 + AG3 + EV1: Shape generation with distinctness loop ---
        const requirementsContext = parsedToContext('requirements', requirements);
        let refinementFeedback = '';
        let finalShapes: ShapesOutput | null = null;

        const SHAPE_MAX_ITERATIONS = 3;
        const DISTINCTNESS_THRESHOLD = 70;

        for (let iteration = 1; iteration <= SHAPE_MAX_ITERATIONS; iteration++) {
          console.log(`\nGenerating shapes (iteration ${iteration}/${SHAPE_MAX_ITERATIONS})...`);

          // AG2: Generate shapes
          const { result: shapesResult } = await runSpecializedAgent(
            'shape-generator',
            shapeGenerationPrompt({
              requirements: requirementsContext,
              enhancedBriefing,
              refinementFeedback: refinementFeedback || undefined,
            }),
            { sessionId, intentForDomainExtraction: intent },
          );
          const shapes = parseOutput<ShapesOutput>('shapes', shapesResult.xml);

          console.log(`  Generated ${shapes.shapes.length} shapes:`);
          for (const s of shapes.shapes) {
            console.log(`    ${s.id}: ${s.title} (${s.parts.length} parts)`);
          }

          // AG3 + EV1: Evaluate distinctness
          if (shapes.shapes.length < 2) {
            console.log('  Only 1 shape generated — skipping distinctness check');
            finalShapes = shapes;
            break;
          }

          console.log('  Evaluating distinctness...');
          const shapesContext = parsedToContext('shapes', shapes);
          const { result: distinctResult } = await runSpecializedAgent(
            'distinctness-evaluator',
            distinctnessEvaluationPrompt({
              shapes: shapesContext,
              requirements: requirementsContext,
              criteriaInstructions: formatCriteriaForPrompt('distinctness'),
            }),
            { sessionId, intentForDomainExtraction: intent },
          );
          const distinctness = parseOutput<AnalysisOutput>('analyst', distinctResult.xml);

          console.log(`  Distinctness: ${distinctness.overallScore}/100 — ${distinctness.verdict}`);

          if (distinctness.overallScore >= DISTINCTNESS_THRESHOLD || iteration === SHAPE_MAX_ITERATIONS) {
            finalShapes = shapes;
            if (distinctness.verdict === 'needs_revision' && iteration === SHAPE_MAX_ITERATIONS) {
              console.log('  Max iterations reached — using current shapes');
            }
            break;
          }

          // Build feedback for next iteration from weaknesses + recommendations
          const feedbackLines: string[] = [];
          for (const w of distinctness.weaknesses) feedbackLines.push(`Weakness: ${w}`);
          for (const r of distinctness.recommendations) feedbackLines.push(`Action: ${r}`);
          for (const pf of distinctness.planFeedback) {
            feedbackLines.push(`\nPair ${pf.planId} (${pf.score}/100): ${pf.assessment}`);
            for (const pw of pf.weaknesses) feedbackLines.push(`  Overlap: ${pw}`);
            for (const pr of pf.recommendations) feedbackLines.push(`  Diverge: ${pr}`);
          }
          refinementFeedback = feedbackLines.join('\n');
        }

        // Save shapes artifact
        await saveStructuredArtifact(sessionId, 'analysis', 'shapes', 'shapes', finalShapes!);

        // ──── V2: AG4 (fit check) + AG5 (selection) + AG6 (spikes) ────

        // --- AG4: Fit check ---
        console.log('\nRunning fit check...');
        const shapesContext = parsedToContext('shapes', finalShapes!);

        const { result: fitCheckResult } = await runSpecializedAgent(
          'fit-checker',
          fitCheckPrompt({ requirements: requirementsContext, shapes: shapesContext }),
          { sessionId, intentForDomainExtraction: intent },
        );
        const fitMatrix = parseOutput<FitCheckMatrixOutput>('fit_check_matrix', fitCheckResult.xml);

        // EV2: Evidence audit — verify every ✅ has a part_id
        const uncitedPasses = fitMatrix.cells.filter(c => c.fits && !c.partId);
        if (uncitedPasses.length > 0) {
          console.log(`  Evidence audit: ${uncitedPasses.length} passes without part citations — marking as ❌`);
          for (const cell of uncitedPasses) {
            cell.fits = false;
            cell.evidence = `[AUDIT] Originally marked ✅ but no part_id cited. ${cell.evidence}`;
          }
        }

        await saveStructuredArtifact(sessionId, 'analysis', 'fit-check-matrix', 'fit_check_matrix', fitMatrix);

        // Print fit matrix summary
        const shapeIds = [...new Set(fitMatrix.cells.map(c => c.shapeId))];
        for (const sid of shapeIds) {
          const cells = fitMatrix.cells.filter(c => c.shapeId === sid);
          const passed = cells.filter(c => c.fits).length;
          console.log(`  Shape ${sid}: ${passed}/${cells.length} requirements passed`);
        }

        // --- AG5: Shape selection ---
        console.log('\nSelecting shape...');
        const fitMatrixContext = parsedToContext('fit_check_matrix', fitMatrix);

        const { result: selectionResult } = await runSpecializedAgent(
          'shape-selector',
          shapeSelectionPrompt({
            requirements: requirementsContext,
            shapes: shapesContext,
            fitCheckMatrix: fitMatrixContext,
          }),
          { sessionId, intentForDomainExtraction: intent },
        );
        let selectedShape = parseOutput<SelectedShapeOutput>('selected_shape', selectionResult.xml);

        console.log(`  Selected: Shape ${selectedShape.shapeId} (${selectedShape.coverage}/${selectedShape.total})`);

        // --- AG6: Spike resolution (conditional) ---
        if (selectedShape.flags.length > 0) {
          console.log(`\nResolving ${selectedShape.flags.length} flagged mechanism(s)...`);

          // Find the selected shape from AR3 to provide context
          const selectedShapeData = finalShapes!.shapes.find(s => s.id === selectedShape.shapeId);
          const selectedShapeContext = selectedShapeData
            ? `Shape ${selectedShapeData.id}: ${selectedShapeData.title}\n` +
              selectedShapeData.parts.map(p => {
                const flag = p.flag ? ' ⚠️' : '';
                return `  [${p.id}] ${p.mechanism}${flag}`;
              }).join('\n')
            : shapesContext;

          const { result: spikeResult } = await runSpecializedAgent(
            'scope',
            spikeResolutionPrompt(selectedShapeContext, enhancedBriefing, selectedShape.flags),
            { sessionId, intentForDomainExtraction: intent },
          );

          // Save spike research
          await saveStructuredArtifact(sessionId, 'research', 'spike-resolution', 'researcher',
            parseOutput('researcher', spikeResult.xml));

          // Clear flags after resolution
          console.log('  Spikes resolved — clearing flags');
          selectedShape = { ...selectedShape, flags: [] };
        } else {
          console.log('  No flags — skipping spike resolution');
        }

        // Save selected shape artifact (AR5)
        await saveStructuredArtifact(sessionId, 'analysis', 'selected-shape', 'selected_shape', selectedShape);

        // ──── V3: AG7 (shape detailing) + AG8 (breadboarding) ────

        // --- AG7: Shape detailing ---
        console.log('\nDetailing shape...');

        // Build selected shape context from AR3 + AR5
        const selectedShapeData = finalShapes!.shapes.find(s => s.id === selectedShape.shapeId);
        const selectedShapeFullContext = selectedShapeData
          ? `Shape ${selectedShapeData.id}: ${selectedShapeData.title}\n` +
            selectedShapeData.parts.map(p => {
              const flag = p.flag ? ' ⚠️' : '';
              return `  [${p.id}] ${p.mechanism}${flag}`;
            }).join('\n')
          : parsedToContext('selected_shape', selectedShape);

        const { result: detailResult } = await runSpecializedAgent(
          'shape-detailer',
          shapeDetailingPrompt({
            selectedShape: selectedShapeFullContext,
            enhancedBriefing,
            requirements: requirementsContext,
          }),
          { sessionId, intentForDomainExtraction: intent },
        );
        const detailedShape = parseOutput<DetailedShapeOutput>('detailed_shape', detailResult.xml);

        await saveStructuredArtifact(sessionId, 'analysis', 'detailed-shape', 'detailed_shape', detailedShape);

        console.log(`  Detailed ${detailedShape.parts.length} parts:`);
        for (const part of detailedShape.parts) {
          console.log(`    [${part.id}] ${part.mechanism.slice(0, 60)}... (${part.confidence})`);
        }
        if (detailedShape.sharedResources.length > 0) {
          console.log(`  Shared resources: ${detailedShape.sharedResources.length}`);
        }
        if (detailedShape.validationGates.length > 0) {
          console.log(`  Validation gates: ${detailedShape.validationGates.length}`);
        }

        // --- AG8: Breadboarding ---
        console.log('\nBreadboarding...');
        const detailedShapeContext = parsedToContext('detailed_shape', detailedShape);

        const { result: boardResult } = await runSpecializedAgent(
          'breadboarder',
          breadboardingPrompt({
            detailedShape: detailedShapeContext,
            requirements: requirementsContext,
          }),
          { sessionId, intentForDomainExtraction: intent },
        );
        const breadboard = parseOutput<BreadboardOutput>('breadboard', boardResult.xml);

        await saveStructuredArtifact(sessionId, 'analysis', 'breadboard', 'breadboard', breadboard);

        console.log(`  Places: ${breadboard.places.length}`);
        console.log(`  Affordances: ${breadboard.affordances.length}`);
        const interfaceCount = breadboard.affordances.filter(a => a.type === 'interface').length;
        const implCount = breadboard.affordances.filter(a => a.type === 'implementation').length;
        console.log(`    Interface: ${interfaceCount}, Implementation: ${implCount}`);

        // ──── V4: AG9 (slicing) + AG11 (big picture) ────

        // --- AG9: Slicing ---
        console.log('\nSlicing breadboard...');
        const breadboardContext = parsedToContext('breadboard', breadboard);

        const { result: sliceResult } = await runSpecializedAgent(
          'slicer',
          slicingPrompt({
            breadboard: breadboardContext,
            requirements: requirementsContext,
            detailedShape: detailedShapeContext,
          }),
          { sessionId, intentForDomainExtraction: intent },
        );
        const slices = parseOutput<SlicesOutput>('slices', sliceResult.xml);

        await saveStructuredArtifact(sessionId, 'analysis', 'slices', 'slices', slices);

        console.log(`  Slices: ${slices.slices.length}`);
        for (const slice of slices.slices) {
          const affCount = slice.affordanceIds.length;
          console.log(`    ${slice.id}: ${slice.title} (${affCount} affordances)`);
          console.log(`      Verify: ${slice.verification.slice(0, 80)}${slice.verification.length > 80 ? '...' : ''}`);
        }

        // --- AG11: Big Picture ---
        console.log('\nSynthesizing big picture...');
        const slicesContext = parsedToContext('slices', slices);

        // Load fit-check-matrix and selected-shape contexts
        const fitCheckEnvelope = await loadStructuredArtifact<FitCheckMatrixOutput>(sessionId, 'fit-check-matrix');
        const fitCheckContext = parsedToContext('fit_check_matrix', fitCheckEnvelope.data);

        const selectedShapeEnvelope = await loadStructuredArtifact<SelectedShapeOutput>(sessionId, 'selected-shape');
        const selectedShapeContext = parsedToContext('selected_shape', selectedShapeEnvelope.data);

        const { result: bigPicResult } = await runSpecializedAgent(
          'big-picture-synthesizer',
          bigPicturePrompt({
            requirements: requirementsContext,
            fitCheckMatrix: fitCheckContext,
            selectedShape: selectedShapeContext,
            breadboard: breadboardContext,
            slices: slicesContext,
            intent,
          }),
          { sessionId, intentForDomainExtraction: intent },
        );
        const bigPicture = parseOutput<BigPictureOutput>('big_picture', bigPicResult.xml);

        await saveStructuredArtifact(sessionId, 'analysis', 'big-picture', 'big_picture', bigPicture);

        console.log('  Sections: frame, requirements, selected shape, fit, breadboard, slices');

        console.log('\n--- Shape Phase Complete ---\n');

        // Post-shape confirmation: identify gray areas and capture implementation preferences
        if (!options.skipConfirm) {
          console.log('=== Post-Shape Confirmation ===\n');
          console.log('Identifying implementation decisions to lock before execution...\n');

          // Build context from shape outputs
          const shapeContext = [
            `Selected Shape: ${selectedShapeContext}`,
            `Breadboard: ${breadboardContext}`,
            `Slices: ${slicesContext}`,
          ].join('\n\n');

          // Run a question phase focused on implementation decisions
          const confirmResult = await runQuestionPhase(
            `Review the selected solution shape and breadboard below. Identify 3-5 implementation-level decisions that should be locked before execution begins (e.g., UI layout choices, API style, error handling strategy, library selections, data format preferences).\n\n${shapeContext}`,
            sessionId,
            {
              contextBriefing: shapeContext,
              artifactName: 'post-shape-questions',
            },
          );

          if (confirmResult.questionCount > 0) {
            // Save preferences artifact with locked decisions
            await saveStructuredArtifact(
              sessionId, 'analysis', 'preferences', 'raw', {
                qaPairs: confirmResult.qaPairs,
                lockedAt: new Date().toISOString(),
              },
            );
            console.log(`\nLocked ${confirmResult.questionCount} implementation preference(s).\n`);
          } else {
            console.log('No implementation decisions to lock.\n');
          }
        }

        await stateManager.completePhase('shape');
        await createCheckpoint(sessionId, 'shape', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      // ── Execute: Per-slice loop with JIT planning ──────────────────

      case 'execute': {
        console.log('=== Execute Phase (Slice Loop) ===\n');
        await stateManager.startPhase('execute');
        await createCheckpoint(sessionId, 'execute', 'started');

        // Load inputs
        const intent = await getEffectiveIntent(sessionId);
        const enhancedBriefing = await getEffectiveBriefing(sessionId);

        // Load shaping artifacts
        const slicesEnvelope = await loadStructuredArtifact<SlicesOutput>(sessionId, 'slices');
        const slices = slicesEnvelope.data;

        const bigPicEnvelope = await loadStructuredArtifact<BigPictureOutput>(sessionId, 'big-picture');
        const bigPictureContext = parsedToContext('big_picture', bigPicEnvelope.data);

        const breadboardEnvelope = await loadStructuredArtifact<BreadboardOutput>(sessionId, 'breadboard');
        const breadboardContext = parsedToContext('breadboard', breadboardEnvelope.data);

        const requirementsEnvelope = await loadStructuredArtifact<RequirementsOutput>(sessionId, 'requirements');
        const requirementsContext = parsedToContext('requirements', requirementsEnvelope.data);

        // Load locked preferences (if post-shape confirmation was run)
        let preferencesContext = '';
        try {
          preferencesContext = await loadArtifactAsContext(sessionId, 'preferences');
        } catch { /* no preferences, that's fine */ }

        // Create output directory
        const outputDir = join(getSessionPath(sessionId), 'output');
        await mkdir(outputDir, { recursive: true });

        // Cumulative execution results across all slices
        const allWaveResults: WaveResult[] = [];
        let totalCostUsd = 0;
        let totalDurationMs = 0;
        const priorSliceOutputParts: string[] = [];
        const overallStartTime = Date.now();

        // ── Outer loop: iterate slices sequentially ──
        for (let sliceIdx = 0; sliceIdx < slices.slices.length; sliceIdx++) {
          const slice = slices.slices[sliceIdx];
          console.log(`\n${'='.repeat(50)}`);
          console.log(`=== Slice ${slice.id}: ${slice.title} (${sliceIdx + 1}/${slices.slices.length}) ===`);
          console.log(`${'='.repeat(50)}\n`);

          // --- A11: Per-slice planner (AG12) ---
          console.log('Planning slice...');
          const priorSliceOutputs = priorSliceOutputParts.join('\n\n');

          const { result: planResult } = await runSpecializedAgent(
            'per-slice-planner',
            perSlicePlannerPrompt({
              sliceId: slice.id,
              sliceTitle: slice.title,
              sliceMechanism: slice.mechanism,
              sliceAffordanceIds: slice.affordanceIds,
              sliceVerification: slice.verification,
              bigPicture: bigPictureContext,
              breadboard: breadboardContext,
              priorSliceOutputs,
              requirements: requirementsContext,
              preferences: preferencesContext || undefined,
            }),
            { sessionId, intentForDomainExtraction: intent },
          );
          const slicePlan = parseOutput<ExecutionPlanOutput>('planner', planResult.xml);

          // Save slice plan artifact
          await saveStructuredArtifact(sessionId, 'execution', `slice-${slice.id}-plan`, 'planner', slicePlan);

          console.log(`  Plan items: ${slicePlan.plans.length}`);
          for (const item of slicePlan.plans) {
            console.log(`    [${item.id}] ${item.title} (${item.complexity})`);
          }

          // --- A12: Light Atomize ---
          // Step 1: Compute waves (topological sort)
          let plansWithWaves: PlanItem[];
          try {
            plansWithWaves = computeWaves(slicePlan.plans);
          } catch {
            console.log('  Cycle detected in prerequisites, falling back to all wave 0');
            plansWithWaves = slicePlan.plans.map(p => ({ ...p, wave: 0 }));
          }

          let lightAtomizedPlan: ExecutionPlanOutput = {
            summary: slicePlan.summary,
            plans: plansWithWaves,
          };

          // Step 2: Specialist assignment
          console.log('  Assigning specializations...');
          lightAtomizedPlan = await assignSpecializations(sessionId, intent, lightAtomizedPlan);

          // Step 3: Deliverable assignment
          console.log('  Assigning deliverables...');
          lightAtomizedPlan = await assignDeliverables(sessionId, intent, lightAtomizedPlan);

          // Save light-atomized plan
          await saveStructuredArtifact(
            sessionId, 'execution', `slice-${slice.id}-execution-plan`, 'planner', lightAtomizedPlan,
          );

          // Print wave summary
          const waveGroups = new Map<number, PlanItem[]>();
          for (const plan of lightAtomizedPlan.plans) {
            const wave = plan.wave ?? 0;
            if (!waveGroups.has(wave)) waveGroups.set(wave, []);
            waveGroups.get(wave)!.push(plan);
          }

          for (const [wave, items] of [...waveGroups.entries()].sort((a, b) => a[0] - b[0])) {
            console.log(`  Wave ${wave}: ${items.map(i => `[${i.id}] ${i.executorType}`).join(', ')}`);
          }

          if (lightAtomizedPlan.deliverables && lightAtomizedPlan.deliverables.length > 0) {
            console.log(`  Deliverables: ${lightAtomizedPlan.deliverables.map(d => d.filename).join(', ')}`);
          }

          // --- A13: Execute waves (inner loop) ---
          // Save as 'execution-plan' so executeWave() can find it (it loads by name)
          await saveStructuredArtifact(sessionId, 'execution', 'execution-plan', 'planner', lightAtomizedPlan);

          console.log('\n  Executing waves...');
          const sliceExecResult = await executeWave(sessionId);

          // Accumulate results
          for (const waveResult of sliceExecResult.waves) {
            allWaveResults.push(waveResult);
          }
          totalCostUsd += sliceExecResult.totalCostUsd;
          totalDurationMs += sliceExecResult.totalDurationMs;

          // Save per-slice execution result
          await saveStructuredArtifact(
            sessionId, 'execution', `slice-${slice.id}-execution-result`, 'execution_result', sliceExecResult,
          );

          console.log(`\n  Slice ${slice.id} result: ${sliceExecResult.overallStatus}`);
          const completedCount = sliceExecResult.waves.reduce(
            (s, w) => s + w.planResults.filter(p => p.status === 'completed').length, 0,
          );
          const totalCount = sliceExecResult.waves.reduce(
            (s, w) => s + w.planResults.length, 0,
          );
          console.log(`  Plans completed: ${completedCount}/${totalCount}`);
          console.log(`  Cost: $${sliceExecResult.totalCostUsd.toFixed(4)}`);

          // --- Slice verification ---
          console.log(`\n  Verification: ${slice.verification}`);

          // Collect slice outputs for JIT feedback to next slice's planner
          for (const wave of sliceExecResult.waves) {
            for (const plan of wave.planResults) {
              if (plan.status !== 'completed') continue;
              try {
                const content = await loadArtifactAsContext(sessionId, plan.artifactName);
                priorSliceOutputParts.push(
                  `<slice_output slice="${slice.id}" plan="${plan.planId}" title="${plan.title}">\n${content}\n</slice_output>`,
                );
              } catch {
                // Skip if artifact can't be loaded
              }
            }
          }
        }

        // ── Save cumulative execution result (AR10) ──
        const overallDuration = Date.now() - overallStartTime;
        const overallStatus = allWaveResults.every(w => w.status === 'completed')
          ? 'success' as const
          : allWaveResults.some(w => w.status === 'failed')
            ? 'failed' as const
            : 'partial' as const;

        const cumulativeResult: ExecutionResult = {
          summary: `Executed ${slices.slices.length} slices with ${allWaveResults.length} total waves`,
          overallStatus,
          waves: allWaveResults,
          totalCostUsd,
          totalDurationMs: overallDuration,
        };

        await saveStructuredArtifact(sessionId, 'execution', 'execution-result', 'execution_result', cumulativeResult);

        // Print overall summary
        console.log(`\n${'='.repeat(50)}`);
        console.log(`--- Overall Execution Summary ---`);
        console.log(`Slices: ${slices.slices.length}`);
        console.log(`Status: ${cumulativeResult.overallStatus}`);
        console.log(`Total waves: ${allWaveResults.length}`);
        const totalCompleted = allWaveResults.reduce(
          (s, w) => s + w.planResults.filter(p => p.status === 'completed').length, 0,
        );
        const totalPlans = allWaveResults.reduce(
          (s, w) => s + w.planResults.length, 0,
        );
        console.log(`Plans completed: ${totalCompleted}/${totalPlans}`);
        console.log(`Cost: $${cumulativeResult.totalCostUsd.toFixed(4)}`);
        console.log(`Duration: ${(overallDuration / 1000).toFixed(1)}s\n`);

        await stateManager.completePhase('execute');
        await createCheckpoint(sessionId, 'execute', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      case 'usability': {
        console.log('=== Usability Gate ===\n');
        await stateManager.startPhase('usability');
        await createCheckpoint(sessionId, 'usability', 'started');

        // Check if already completed (resume)
        try {
          await loadStructuredArtifact(sessionId, 'usability');
          console.log('  Usability already assessed, skipping...\n');
          await stateManager.completePhase('usability');
          await createCheckpoint(sessionId, 'usability', 'ended');
          await generateStateDigest(sessionId);
          break;
        } catch {
          // Not found, proceed with evaluation
        }

        // Load inputs
        const intent = await getEffectiveIntent(sessionId);

        // Load AR10 (execution outputs) — collect from all completed plans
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

        if (outputParts.length === 0) {
          logger.warn('No execution outputs found, defaulting to simple complexity');
          const simpleUsability: UsabilityOutput = {
            complexity: 'simple',
            assessment: 'No execution outputs available for assessment',
          };
          await saveStructuredArtifact(sessionId, 'analysis', 'usability', 'usability', simpleUsability);
          await stateManager.completePhase('usability');
          await createCheckpoint(sessionId, 'usability', 'ended');
          await generateStateDigest(sessionId);
          break;
        }

        const executionOutputs = outputParts.join('\n\n');

        // Load AR7 (breadboard) — with error handling
        let breadboardContext: string;
        try {
          const breadboardEnvelope = await loadStructuredArtifact<BreadboardOutput>(sessionId, 'breadboard');
          breadboardContext = parsedToContext('breadboard', breadboardEnvelope.data);
        } catch {
          logger.warn('Breadboard artifact not found, using minimal context');
          breadboardContext = 'Breadboard not available — unable to assess structural complexity';
        }

        // Run usability evaluator (AG10 → EV3)
        console.log('Evaluating output complexity...');
        const { result: usabilityResult } = await runSpecializedAgent(
          'usability-evaluator',
          usabilityEvaluatorPrompt({
            intent,
            executionOutputs,
            breadboard: breadboardContext,
          }),
          { sessionId, intentForDomainExtraction: intent },
        );
        const usability = parseOutput<UsabilityOutput>('usability', usabilityResult.xml);

        // Save AR9
        await saveStructuredArtifact(sessionId, 'analysis', 'usability', 'usability', usability);

        console.log(`  Complexity: ${usability.complexity}`);
        console.log(`  Assessment: ${usability.assessment.slice(0, 200)}${usability.assessment.length > 200 ? '...' : ''}`);
        if (usability.complexity === 'complex') {
          console.log('  Usage documentation generated');
        } else {
          console.log('  Simple output — no additional docs needed');
        }

        await stateManager.completePhase('usability');
        await createCheckpoint(sessionId, 'usability', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      case 'synthesize': {
        console.log('=== Synthesize Phase ===\n');
        await stateManager.startPhase('synthesize');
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

        // Load usability artifact (AR9)
        let usabilityDocs: { assessment: string; docs?: string; examples?: string } | undefined;
        try {
          const usabilityEnvelope = await loadStructuredArtifact<UsabilityOutput>(sessionId, 'usability');
          const usabilityData = usabilityEnvelope.data;
          if (usabilityData.complexity === 'complex') {
            usabilityDocs = {
              assessment: usabilityData.assessment,
              docs: usabilityData.usageDocs,
              examples: usabilityData.workedExamples,
            };
          }
        } catch {
          logger.warn('Usability artifact not found, synthesizing without usability docs');
        }

        // Determine synthesis mode: deliverables-aware or legacy
        const outputDir = deliverables && deliverables.length > 0
          ? join(getSessionPath(sessionId), 'output')
          : undefined;

        // Synthesize via writer agent
        console.log(`Synthesizing ${outputParts.length} execution outputs...\n`);
        if (deliverables && deliverables.length > 0) {
          console.log(`Refining ${deliverables.length} deliverable(s)...`);
        }
        if (usabilityDocs) {
          console.log('Including usage documentation (complex output)...');
        }

        const synthesisResult = await runWrite(
          synthesisPrompt({ intent, executionOutputs, deliverables, outputDir, usabilityDocs }),
          sessionId,
          'writer',
          'synthesis'
        );
        await saveStructuredArtifact(sessionId, 'output', 'synthesis-result', 'writer', synthesisResult.parsed);

        // Deliverable manifest check
        if (deliverables && deliverables.length > 0 && outputDir) {
          const { existsSync } = await import('fs');
          console.log('\n--- Deliverable Manifest ---');
          for (const d of deliverables) {
            const filePath = join(outputDir, d.filename);
            const exists = existsSync(filePath);
            console.log(`  ${exists ? '[OK]' : '[MISSING]'} ${d.filename}`);
          }
        }

        console.log('\n--- Synthesis Complete ---\n');
        console.log(synthesisResult.text.slice(0, 500) + (synthesisResult.text.length > 500 ? '...' : ''));

        await stateManager.completePhase('synthesize');
        await createCheckpoint(sessionId, 'synthesize', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      case 'summarize': {
        console.log('=== Summarize Phase ===\n');
        await stateManager.startPhase('summarize');
        await createCheckpoint(sessionId, 'summarize', 'started');

        console.log('Generating session summary...');
        const { analysis, decisions, modules } = await runSummarize(sessionId);

        console.log(`Summary written to: sessions/${sessionId}/summary/`);

        // V2: Project documentation
        if (analysis.executionPlan && analysis.executionResult) {
          console.log('\nGenerating project documentation...');
          const docPrompt = buildDocPrompt(analysis, decisions, modules);
          const docResult = await runWrite(docPrompt, sessionId, 'project_docs', 'documenter');
          const docs = docResult.parsed as ProjectDocsOutput;
          await writeProjectDocs(sessionId, docs);
          console.log(`Project docs written to: sessions/${sessionId}/output/`);
        }

        await stateManager.completePhase('summarize');
        await createCheckpoint(sessionId, 'summarize', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      case 'verify': {
        console.log('=== Verify Phase ===\n');
        await stateManager.startPhase('verify');
        await createCheckpoint(sessionId, 'verify', 'started');

        const { verification, costUsd: verifyCost } = await runVerify(sessionId);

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

        if (verifyCost > 0) console.log(`\nCost: $${verifyCost.toFixed(4)}`);

        await stateManager.completePhase('verify');
        await createCheckpoint(sessionId, 'verify', 'ended');
        await generateStateDigest(sessionId);
        break;
      }

      // ── Complete ───────────────────────────────────────────────────

      case 'complete':
        logger.info('Session complete');
        console.log('\n=== Session Complete ===\n');
        break;
    }
  }

  await showStatus(sessionId);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
