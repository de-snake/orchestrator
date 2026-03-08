/**
 * Execute module — runs plan items from atomize using their assigned agent primitives.
 *
 * Waves execute sequentially; plans within a wave execute in parallel.
 * After each wave, an analyst quality gate evaluates outputs and triggers retries (max 2).
 */

import { mkdir } from 'fs/promises';
import { join } from 'path';
import { runAgent, AgentError } from '../core/agent-runner.js';
import {
  parseOutput,
  parsedToContext,
  getSchema,
  type PlanItem,
  type ExecutionPlanOutput,
  type AnalysisOutput,
  type PlanFeedback,
  type CoderOutput,
  type PlanExecutionRecord,
  type WaveResult,
  type ExecutionResult,
} from '../core/agent-formats.js';
import {
  saveStructuredArtifact,
  loadStructuredArtifact,
  loadArtifactAsContext,
  artifactExists,
  getEffectiveBriefing,
} from '../core/artifact.js';
import { createCheckpoint } from '../core/checkpoint.js';
import { globalLogger } from '../core/logger.js';
import { computeStdDev, computeLowScoreRatio } from '../core/metrics.js';
import { getSpecializationPrompt, type SpecializationPromptParams } from '../core/prompt-registry.js';
import {
  formatCriteriaForPrompt,
  getVerdict,
} from '../constants/evaluation.js';
import {
  resolveSpecialization,
  SPECIALIZATION_REGISTRY,
  type ResolvedSpecialization,
} from '../constants/specializations.js';
import { resolveTools } from '../core/domain-extractor.js';
import { getSessionPath } from '../core/session.js';
import { requireSessionArg } from './_shared.js';

// ── Tool constraints (soft enforcement) ─────────────────────────────

const ALL_KNOWN_TOOLS = [
  'Read', 'Write', 'Edit', 'Grep', 'Glob', 'Bash', 'LS',
  'WebSearch', 'WebFetch', 'Context7',
  'mcp__context7__resolve-library-id', 'mcp__context7__query-docs',
  'mcp__codealive_gearbox__codebase_search', 'mcp__codealive_gearbox__codebase_consultant', 'mcp__codealive_gearbox__get_data_sources',
];

export function buildToolConstraints(allowedTools: string[]): string {
  const denied = ALL_KNOWN_TOOLS.filter(t => !allowedTools.includes(t));
  let s = `\n\n## TOOL CONSTRAINTS\nYou have access to ONLY these tools: ${allowedTools.join(', ')}`;
  if (denied.length > 0) {
    s += `\nDo NOT attempt to use: ${denied.join(', ')}`;
  }
  s += `\nIf a task requires tools outside your allowed set, document the gap and move on.`;
  return s;
}

// ── Prompt builders (inline) ────────────────────────────────────────

function buildPlanItemPrompt(
  plan: PlanItem,
  intent: string,
  briefing: string,
  prerequisiteOutputs: string[],
  formatSchema: string,
  resolved: ResolvedSpecialization,
  outputDir?: string,
): string {
  // Build specialization preamble if available
  const specPrompt = getSpecializationPrompt(resolved, {
    task: plan.description,
    acceptanceCriteria: plan.acceptanceCriteria,
    prerequisiteOutputs,
  });

  let prompt = '';
  if (specPrompt) {
    prompt += specPrompt + '\n\n';
  }

  prompt += `Execute this task:
<task>${plan.description}</task>

<acceptance_criteria>
${plan.acceptanceCriteria.join('\n')}
</acceptance_criteria>

<context>
<intent>${intent}</intent>
<briefing>${briefing}</briefing>
</context>`;

  if (prerequisiteOutputs.length > 0) {
    prompt += '\n\n<prerequisite_outputs>';
    for (const output of prerequisiteOutputs) {
      prompt += `\n${output}`;
    }
    prompt += '\n</prerequisite_outputs>';
  }

  // Deliverable output instructions
  if (plan.deliverable && outputDir) {
    const filePath = `${outputDir}/${plan.deliverable}`;
    prompt += `\n\n## DELIVERABLE OUTPUT
Your deliverable file is: ${filePath}
- If this file already exists, Read it first — then refine and extend with your findings.
  Preserve existing content that is still relevant.
- If the file does not exist yet, create it as a well-structured markdown document.
- Write the result using the Write tool.
- Also provide your XML response as normal.`;
  }

  prompt += `\n\nRespond with XML:\n${formatSchema}`;
  return prompt;
}

function buildRetryPrompt(
  plan: PlanItem,
  intent: string,
  briefing: string,
  prerequisiteOutputs: string[],
  formatSchema: string,
  feedback: string,
  resolved: ResolvedSpecialization,
  outputDir?: string,
): string {
  let prompt = buildPlanItemPrompt(plan, intent, briefing, prerequisiteOutputs, formatSchema, resolved, outputDir);
  prompt += `\n\nRETRY: Your previous output was evaluated and needs improvement.
<previous_feedback>${feedback}</previous_feedback>`;
  return prompt;
}

function buildQualityGatePrompt(
  intent: string,
  waveOutputs: Array<{ planId: string; title: string; context: string }>,
  agentInfo: Array<{ planId: string; executorType: string; specialization: string }>,
): string {
  // Use mixed_wave as universal criteria set — the analyst LLM adapts based on agent context
  const criteriaSetName = 'mixed_wave';
  const criteriaInstructions = formatCriteriaForPrompt(criteriaSetName);

  // Build dynamic per-plan schema with actual plan IDs
  const planFeedbackSchema = waveOutputs.map(wo =>
    `    <plan id="${wo.planId}">
      <score>0-100</score>
      <strengths><item>Strength specific to ${wo.planId}</item></strengths>
      <weaknesses><item>Weakness specific to ${wo.planId}</item></weaknesses>
      <recommendations><item>Recommendation specific to ${wo.planId}</item></recommendations>
      <assessment>Brief assessment of ${wo.planId}'s output</assessment>
    </plan>`
  ).join('\n');

  // Get base analyst schema and inject plan_feedback before </analysis>
  const baseSchema = getSchema('analyst');
  const schema = baseSchema!.replace(
    '</analysis>',
    `  <plan_feedback>\n${planFeedbackSchema}\n  </plan_feedback>\n</analysis>`
  );

  // Include agent specializations so the analyst knows what kind of output to expect
  const agentContext = agentInfo.map(a =>
    `- ${a.planId}: ${a.specialization} (${SPECIALIZATION_REGISTRY[a.specialization]?.description ?? a.executorType})`
  ).join('\n');

  let prompt = `Evaluate these wave outputs against their acceptance criteria:
<intent>${intent}</intent>

<agent_specializations>
This wave included the following agents:
${agentContext}
</agent_specializations>

<wave_outputs>`;

  for (const wo of waveOutputs) {
    prompt += `\n  <plan id="${wo.planId}" title="${wo.title}">${wo.context}</plan>`;
  }

  prompt += `\n</wave_outputs>

${criteriaInstructions}

For each plan, provide detailed per-plan feedback in the plan_feedback section.

Respond with XML:
${schema}`;

  return prompt;
}

// ── Helpers ──────────────────────────────────────────────────────────

async function loadPrerequisiteOutputs(
  sessionId: string,
  plan: PlanItem,
): Promise<string[]> {
  const outputs: string[] = [];
  for (const prereqId of plan.prerequisites) {
    const artifactName = `exec-${prereqId}`;
    if (await artifactExists(sessionId, artifactName)) {
      const context = await loadArtifactAsContext(sessionId, artifactName);
      outputs.push(`<output id="${prereqId}">${context}</output>`);
    }
  }
  return outputs;
}

async function executePlanItem(
  sessionId: string,
  plan: PlanItem,
  intent: string,
  briefing: string,
  feedback?: string,
  forceReExec?: boolean,
  outputDir?: string,
): Promise<{ record: PlanExecutionRecord; costUsd: number; durationMs: number; resolution: ResolvedSpecialization }> {
  const logger = globalLogger('execute');
  const artifactName = `exec-${plan.id}`;
  const resolved = resolveSpecialization(plan.executorType);
  const { config } = resolved;
  const { agentName, formatName, maxTurns, skipPermissions } = config;

  // Tool resolution: all tools come from bundles via domain extraction
  const { tools, bundles: resolvedBundles } = await resolveTools(
    plan.description,
    { name: resolved.canonical, description: config.description },
    sessionId,
  );

  // Resume check — if artifact already exists, skip
  if (!feedback && !forceReExec && await artifactExists(sessionId, artifactName)) {
    logger.info(`Plan ${plan.id} already completed (resume), skipping`);
    return {
      record: {
        planId: plan.id,
        title: plan.title,
        executorType: plan.executorType,
        status: 'completed',
        artifactName,
        retries: 0,
        evaluations: [],
        costUsd: 0,
        durationMs: 0,
      },
      costUsd: 0,
      durationMs: 0,
      resolution: resolved,
    };
  }

  const prerequisiteOutputs = await loadPrerequisiteOutputs(sessionId, plan);
  const schema = getSchema(formatName) ?? '';

  let prompt = feedback
    ? buildRetryPrompt(plan, intent, briefing, prerequisiteOutputs, schema, feedback, resolved, outputDir)
    : buildPlanItemPrompt(plan, intent, briefing, prerequisiteOutputs, schema, resolved, outputDir);

  // Soft enforcement: append tool constraints to prompt
  prompt += buildToolConstraints(tools);

  const startTime = Date.now();

  try {
    const result = await runAgent(agentName, prompt, {
      sessionId,
      formatName,
      boundsOverride: { tools, maxTurns, skipPermissions },
      bundleNames: resolvedBundles.map((b) => b.name),
    });
    const duration = Date.now() - startTime;
    const parsed = parseOutput(formatName, result.xml);

    await saveStructuredArtifact(sessionId, 'execution', artifactName, formatName, parsed, {
      toolUsage: result.toolUsage,
      costUsd: result.costUsd,
    });

    return {
      record: {
        planId: plan.id,
        title: plan.title,
        executorType: plan.executorType,
        status: 'completed',
        artifactName,
        retries: feedback ? 1 : 0,
        evaluations: [],
        costUsd: result.costUsd ?? 0,
        durationMs: duration,
      },
      costUsd: result.costUsd ?? 0,
      durationMs: duration,
      resolution: resolved,
    };
  } catch (err) {
    const duration = Date.now() - startTime;
    const agentErr = err instanceof AgentError ? err : null;

    logger.error(`Plan ${plan.id} failed`, { error: String(err) });

    return {
      record: {
        planId: plan.id,
        title: plan.title,
        executorType: plan.executorType,
        status: 'failed',
        artifactName,
        retries: feedback ? 1 : 0,
        evaluations: [],
        costUsd: agentErr?.costUsd ?? 0,
        durationMs: duration,
      },
      costUsd: agentErr?.costUsd ?? 0,
      durationMs: duration,
      resolution: resolved,
    };
  }
}

// ── Quality gate ─────────────────────────────────────────────────────

async function runWaveQualityGate(
  sessionId: string,
  intent: string,
  completedPlans: PlanExecutionRecord[],
  agentInfo: Array<{ planId: string; executorType: string; specialization: string }>,
): Promise<{ passed: boolean; analysis: AnalysisOutput | null; failedPlanIds: string[]; costUsd: number }> {
  const logger = globalLogger('execute');

  if (completedPlans.length === 0) {
    return { passed: false, analysis: null, failedPlanIds: [], costUsd: 0 };
  }

  // Load outputs for completed plans
  const waveOutputs: Array<{ planId: string; title: string; context: string }> = [];
  for (const plan of completedPlans) {
    if (plan.status !== 'completed') continue;
    try {
      const context = await loadArtifactAsContext(sessionId, plan.artifactName);
      waveOutputs.push({ planId: plan.planId, title: plan.title, context });
    } catch {
      logger.warn(`Could not load artifact for ${plan.planId}, skipping in gate`);
    }
  }

  if (waveOutputs.length === 0) {
    return { passed: false, analysis: null, failedPlanIds: completedPlans.map(p => p.planId), costUsd: 0 };
  }

  try {
    const criteriaSetName = 'mixed_wave';
    const gatePrompt = buildQualityGatePrompt(intent, waveOutputs, agentInfo);
    const gateResult = await runAgent('analyst', gatePrompt, { sessionId, formatName: 'analyst' });
    const analysis = parseOutput<AnalysisOutput>('analyst', gateResult.xml);

    const verdict = getVerdict(criteriaSetName, analysis.overallScore);
    const passed = verdict === 'pass';

    // Identify failed plans from analyst feedback
    const failedPlanIds = passed ? [] : identifyFailedPlans(analysis, completedPlans, criteriaSetName);

    return { passed, analysis, failedPlanIds, costUsd: gateResult.costUsd ?? 0 };
  } catch (err) {
    // If analyst agent itself fails, treat as pass (optimistic — outputs already exist)
    logger.warn('Quality gate analyst failed, treating as pass', { error: String(err) });
    return { passed: true, analysis: null, failedPlanIds: [], costUsd: 0 };
  }
}

/**
 * Identify which plans failed based on analyst feedback.
 * Prefers structured planFeedback scores; falls back to string-matching in wave-level fields.
 */
export function identifyFailedPlans(
  analysis: AnalysisOutput,
  completedPlans: PlanExecutionRecord[],
  criteriaSetName: string = 'output',
): string[] {
  const planIds = completedPlans.map(p => p.planId);

  // Prefer structured plan feedback: plans with score below pass threshold
  if (analysis.planFeedback.length > 0) {
    const failedFromFeedback = analysis.planFeedback
      .filter(pf => planIds.includes(pf.planId) && getVerdict(criteriaSetName, pf.score) !== 'pass')
      .map(pf => pf.planId);

    if (failedFromFeedback.length > 0) return failedFromFeedback;
  }

  // Fallback: string-match in wave-level fields (existing logic)
  const feedbackText = [
    ...analysis.weaknesses,
    analysis.summary,
    ...analysis.recommendations,
  ].join(' ');

  const failedIds = planIds.filter(id => feedbackText.includes(id));

  // If no specific plans identified but gate failed, retry all
  if (failedIds.length === 0) {
    return planIds;
  }

  return failedIds;
}

/**
 * Extract per-plan feedback for a specific plan from the analysis.
 * Falls back to full analyst output when no structured per-plan feedback exists.
 */
export function extractPlanFeedback(analysis: AnalysisOutput, planId: string): string {
  const pf = analysis.planFeedback.find(p => p.planId === planId);

  if (pf) {
    const parts = [`Score: ${pf.score}/100.`];
    if (pf.strengths.length > 0) parts.push(`Strengths: ${pf.strengths.join('; ')}`);
    if (pf.weaknesses.length > 0) parts.push(`Weaknesses: ${pf.weaknesses.join('; ')}`);
    if (pf.recommendations.length > 0) parts.push(`Recommendations: ${pf.recommendations.join('; ')}`);
    if (pf.assessment) parts.push(pf.assessment);
    return parts.join(' ');
  }

  // Fallback: no structured per-plan feedback → full analyst output
  const allAssessments = analysis.criteria
    .map(c => `${c.name} (${c.score}/100): ${c.assessment}`);
  const parts = [`Score: ${analysis.overallScore}/100.`];
  if (allAssessments.length > 0) parts.push(`Assessments: ${allAssessments.join('; ')}`);
  if (analysis.strengths.length > 0) parts.push(`Strengths: ${analysis.strengths.join('; ')}`);
  if (analysis.weaknesses.length > 0) parts.push(`Weaknesses: ${analysis.weaknesses.join('; ')}`);
  if (analysis.recommendations.length > 0) parts.push(`Recommendations: ${analysis.recommendations.join('; ')}`);
  parts.push(analysis.summary);
  return parts.join(' ');
}

// ── Status helpers ───────────────────────────────────────────────────

export function determineWaveStatus(planResults: PlanExecutionRecord[]): 'completed' | 'partial' | 'failed' {
  const completed = planResults.filter(p => p.status === 'completed').length;
  const total = planResults.length;

  if (completed === total) return 'completed';
  if (completed === 0) return 'failed';
  return 'partial';
}

export function determineOverallStatus(waves: WaveResult[]): 'success' | 'partial' | 'failed' {
  const allCompleted = waves.every(w => w.status === 'completed');
  const allFailed = waves.every(w => w.status === 'failed');

  if (allCompleted) return 'success';
  if (allFailed) return 'failed';
  return 'partial';
}

// ── Main execute function ────────────────────────────────────────────

const MAX_RETRIES = 2;

export async function executeWave(sessionId: string): Promise<ExecutionResult> {
  const logger = globalLogger('execute');

  await createCheckpoint(sessionId, 'execute', 'started');

  // 1. Load inputs
  const planEnvelope = await loadStructuredArtifact<ExecutionPlanOutput>(sessionId, 'execution-plan');
  const executionPlan = planEnvelope.data;

  let intent = '';
  if (await artifactExists(sessionId, 'final-intent')) {
    intent = await loadArtifactAsContext(sessionId, 'final-intent');
  }

  const briefing = await getEffectiveBriefing(sessionId);

  // 2. Create output directory if any plan has a deliverable
  const hasDeliverables = executionPlan.plans.some(p => !!p.deliverable);
  let outputDir: string | undefined;
  if (hasDeliverables) {
    outputDir = join(getSessionPath(sessionId), 'output');
    await mkdir(outputDir, { recursive: true });
    logger.info(`Created output directory: ${outputDir}`);
  }

  // 3. Group plans by wave
  const waveGroups = new Map<number, PlanItem[]>();
  for (const plan of executionPlan.plans) {
    const wave = plan.wave ?? 0;
    if (!waveGroups.has(wave)) waveGroups.set(wave, []);
    waveGroups.get(wave)!.push(plan);
  }
  const sortedWaves = [...waveGroups.entries()].sort((a, b) => a[0] - b[0]);

  const waveResults: WaveResult[] = [];
  let totalCostUsd = 0;
  let generationCostUsd = 0;
  let evaluationCostUsd = 0;
  const overallStartTime = Date.now();

  // 3. Execute each wave sequentially
  for (const [waveNum, plans] of sortedWaves) {
    console.log(`\n--- Wave ${waveNum} (${plans.length} plans) ---\n`);

    // Wave-level resume: only skip if wave fully completed (including quality gate)
    if (await artifactExists(sessionId, `wave-${waveNum}-result`)) {
      const saved = await loadStructuredArtifact<WaveResult>(sessionId, `wave-${waveNum}-result`);
      console.log(`Wave ${waveNum}: already completed (${saved.data.status}), skipping`);
      waveResults.push(saved.data);
      totalCostUsd += saved.data.planResults.reduce((sum, p) => sum + p.costUsd, 0);

      if (saved.data.status === 'failed') {
        console.log('Stopping execution — wave completely failed.');
        break;
      }
      continue;
    }

    // Detect resume: wave-result missing but some plan artifacts exist → force re-execution
    const someArtifactsExist = (await Promise.all(
      plans.map(p => artifactExists(sessionId, `exec-${p.id}`))
    )).some(Boolean);

    // Execute all plans in wave in parallel
    const results = await Promise.all(
      plans.map(p => executePlanItem(sessionId, p, intent, briefing, undefined, someArtifactsExist, outputDir))
    );

    let planResults = results.map(r => r.record);
    const wavePlanCost = results.reduce((sum, r) => sum + r.costUsd, 0);
    totalCostUsd += wavePlanCost;
    generationCostUsd += wavePlanCost;

    // Log individual plan results
    for (const pr of planResults) {
      const costStr = pr.costUsd > 0 ? `, $${pr.costUsd.toFixed(4)}` : '';
      console.log(`  [${pr.planId}] ${pr.title} — ${pr.status}${costStr}`);
    }

    // Metric 2: Specialization resolutions
    const resolutions = results.map(r => ({
      planId: r.record.planId,
      raw: plans.find(p => p.id === r.record.planId)?.executorType,
      canonical: r.resolution.canonical,
      method: r.resolution.method,
    }));
    await saveStructuredArtifact(sessionId, 'metric', `wave-${waveNum}-resolutions`, 'metric', { resolutions });

    // Metric 6: Silent fallback alert
    const fallbacks = resolutions.filter(r => r.method === 'default');
    if (fallbacks.length > 0) {
      logger.error(`Silent fallback detected in wave ${waveNum}: ${fallbacks.map(f => f.raw).join(', ')}`);
    }

    // Build agent info for quality gate — describes what each plan's specialization is
    const agentInfo = results.map(r => ({
      planId: r.record.planId,
      executorType: r.record.executorType,
      specialization: r.resolution.canonical,
    }));

    // Quality gate
    const completedPlans = planResults.filter(p => p.status === 'completed');
    if (completedPlans.length > 0) {
      console.log(`\nRunning quality gate for wave ${waveNum}...`);
      const gate = await runWaveQualityGate(sessionId, intent, completedPlans, agentInfo);
      evaluationCostUsd += gate.costUsd;

      if (gate.analysis) {
        console.log(`Quality gate: ${gate.analysis.overallScore}/100 — ${gate.passed ? 'PASS' : 'FAIL'}`);

        // Metric 3: First-pass rate
        await saveStructuredArtifact(sessionId, 'metric', `wave-${waveNum}-pass`, 'metric', {
          waveIndex: waveNum,
          agents: agentInfo.map(a => a.specialization),
          passed: gate.passed,
          score: gate.analysis.overallScore,
          attempt: 1,
        });

        // Metric 4: Score distribution
        if (gate.analysis.criteria?.length) {
          const criterionScores = gate.analysis.criteria.map(c => c.score);
          await saveStructuredArtifact(sessionId, 'metric', `wave-${waveNum}-score-distribution`, 'metric', {
            scores: criterionScores,
            stdDev: computeStdDev(criterionScores),
            lowScoreRatio: computeLowScoreRatio(criterionScores),
          });
        }
      }

      // Retry logic if gate failed
      if (!gate.passed && gate.failedPlanIds.length > 0) {
        const waveFeedback = gate.analysis
          ? [
              `Score: ${gate.analysis.overallScore}/100.`,
              gate.analysis.weaknesses?.length
                ? `Weaknesses: ${gate.analysis.weaknesses.join('; ')}`
                : '',
              gate.analysis.recommendations?.length
                ? `Fix: ${gate.analysis.recommendations.join('; ')}`
                : '',
              gate.analysis.strengths?.length
                ? `Preserve: ${gate.analysis.strengths.join('; ')}`
                : '',
            ].filter(Boolean).join('\n')
          : 'Quality gate failed.';

        for (let retry = 0; retry < MAX_RETRIES; retry++) {
          console.log(`\nRetry ${retry + 1}/${MAX_RETRIES} for plans: ${gate.failedPlanIds.join(', ')}`);

          const failedPlans = plans.filter(p => gate.failedPlanIds.includes(p.id));
          const retryResults = await Promise.all(
            failedPlans.map(p => {
              const feedback = gate.analysis
                ? extractPlanFeedback(gate.analysis, p.id)
                : 'Quality gate failed.';
              return executePlanItem(sessionId, p, intent, briefing, feedback, undefined, outputDir);
            })
          );

          const retryCost = retryResults.reduce((sum, r) => sum + r.costUsd, 0);
          totalCostUsd += retryCost;
          generationCostUsd += retryCost;

          // Update plan results with retry results
          for (const retryResult of retryResults) {
            const idx = planResults.findIndex(pr => pr.planId === retryResult.record.planId);
            if (idx !== -1) {
              retryResult.record.retries = (planResults[idx].retries || 0) + 1;
              retryResult.record.evaluations = [
                ...planResults[idx].evaluations,
                { score: gate.analysis?.overallScore ?? 0, verdict: 'fail', feedback: waveFeedback },
              ];
              planResults[idx] = retryResult.record;
            }
          }

          // Re-check gate after retries
          const retryCompletedPlans = planResults.filter(p => p.status === 'completed');
          if (retryCompletedPlans.length > 0) {
            const retryGate = await runWaveQualityGate(sessionId, intent, retryCompletedPlans, agentInfo);
            evaluationCostUsd += retryGate.costUsd;
            if (retryGate.analysis) {
              console.log(`Retry gate: ${retryGate.analysis.overallScore}/100 — ${retryGate.passed ? 'PASS' : 'FAIL'}`);

              // Metric 3: Retry pass record
              await saveStructuredArtifact(sessionId, 'metric', `wave-${waveNum}-pass-retry-${retry + 1}`, 'metric', {
                waveIndex: waveNum,
                agents: agentInfo.map(a => a.specialization),
                passed: retryGate.passed,
                score: retryGate.analysis.overallScore,
                attempt: retry + 2,
              });
            }
            if (retryGate.passed) break;
            // Update failedPlanIds for next retry
            gate.failedPlanIds.length = 0;
            gate.failedPlanIds.push(...retryGate.failedPlanIds);
          }
        }
      }
    }

    const waveStatus = determineWaveStatus(planResults);
    waveResults.push({
      wave: waveNum,
      status: waveStatus,
      planResults,
    });

    // Persist wave result so resume can skip this wave
    await saveStructuredArtifact(sessionId, 'execution', `wave-${waveNum}-result`, 'wave_result',
      waveResults[waveResults.length - 1]);

    console.log(`Wave ${waveNum}: ${waveStatus}`);

    // If wave completely failed, stop — dependent waves can't run
    if (waveStatus === 'failed') {
      logger.warn(`Wave ${waveNum} completely failed, stopping execution`);
      console.log('Stopping execution — wave completely failed.');
      break;
    }
  }

  // 4. Build and save execution result
  const totalDurationMs = Date.now() - overallStartTime;
  const overallStatus = determineOverallStatus(waveResults);

  const completedCount = waveResults.reduce(
    (sum, w) => sum + w.planResults.filter(p => p.status === 'completed').length,
    0,
  );
  const totalCount = executionPlan.plans.length;

  const executionResult: ExecutionResult = {
    summary: `Executed ${completedCount}/${totalCount} plans across ${waveResults.length} waves. Status: ${overallStatus}.`,
    overallStatus,
    waves: waveResults,
    totalCostUsd,
    totalDurationMs,
  };

  await saveStructuredArtifact(sessionId, 'execution', 'execution-result', 'execution_result', executionResult);

  // Metric 5: Cost ratio (generation vs evaluation)
  const costRatio = evaluationCostUsd > 0 ? generationCostUsd / evaluationCostUsd : 0;
  await saveStructuredArtifact(sessionId, 'metric', 'cost-ratio', 'metric', {
    generationCost: generationCostUsd,
    evaluationCost: evaluationCostUsd,
    ratio: costRatio,
  });
  if (costRatio > 1.5) {
    logger.warn(`Cost ratio ${costRatio.toFixed(2)} exceeds 1.5 threshold`);
  }

  await createCheckpoint(sessionId, 'execute', 'ended');

  return executionResult;
}

// ── Dev CLI entry point ─────────────────────────────────────────────

export async function execute(args: string[]): Promise<void> {
  const sessionId = requireSessionArg(args, 'execute --session <id>');

  console.log(`\n=== Execute Phase ===\n`);
  console.log(`Session: ${sessionId}\n`);

  const result = await executeWave(sessionId);

  console.log(`\n=== Execution Complete ===`);
  console.log(`Status: ${result.overallStatus}`);
  console.log(`Plans: ${result.waves.reduce((s, w) => s + w.planResults.filter(p => p.status === 'completed').length, 0)}/${result.waves.reduce((s, w) => s + w.planResults.length, 0)} completed`);
  console.log(`Cost: $${result.totalCostUsd.toFixed(4)}`);
  console.log(`Duration: ${(result.totalDurationMs / 1000).toFixed(1)}s`);
}
