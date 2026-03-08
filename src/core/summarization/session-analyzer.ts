/**
 * Session analyzer - extracts structured analysis from session artifacts
 */

import { loadSession, getSessionPath } from '../session.js';
import {
  loadStructuredArtifact,
  loadArtifactAsContext,
  artifactExists,
  listArtifacts,
} from '../artifact.js';
import { readFile } from 'fs/promises';
import { join } from 'path';
import type {
  ExecutionResult,
  ExecutionPlanOutput,
  IntentOutput,
} from '../agent-formats.js';
import type { SessionState, PhaseRecord } from '../../types/index.js';

export interface ArtifactSummary {
  name: string;
  type: string;
  format?: string;
  summary?: string;
}

export interface PhaseWork {
  phase: string;
  status: string;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  artifacts: ArtifactSummary[];
}

export interface SessionAnalysis {
  request: {
    original: string;
    refined: string;
    successCriteria: string[];
  };
  work: {
    phases: PhaseWork[];
    artifacts: ArtifactSummary[];
    totalDuration: number;
    totalCost: number;
  };
  outcomes: {
    deliverables: string[];
    gaps: string[];
  };
  state: SessionState;
  executionResult?: ExecutionResult;
  executionPlan?: ExecutionPlanOutput;
  intent?: IntentOutput;
}

/**
 * Analyze a completed session and extract structured information
 */
export async function analyzeSession(sessionId: string): Promise<SessionAnalysis> {
  // Load session state
  const state = await loadSession(sessionId);

  // Load original prompt
  let originalPrompt = '';
  if (await artifactExists(sessionId, 'original-prompt')) {
    originalPrompt = await loadArtifactAsContext(sessionId, 'original-prompt');
  }

  // Load refined prompt or final intent
  let refinedPrompt = '';
  let intent: IntentOutput | undefined;
  let successCriteria: string[] = [];

  if (await artifactExists(sessionId, 'final-intent')) {
    const intentEnvelope = await loadStructuredArtifact<IntentOutput>(sessionId, 'final-intent');
    intent = intentEnvelope.data;
    refinedPrompt = intent.goal;
    successCriteria = intent.successCriteria;
  } else if (await artifactExists(sessionId, 'refined-prompt')) {
    refinedPrompt = await loadArtifactAsContext(sessionId, 'refined-prompt');
  } else {
    refinedPrompt = originalPrompt;
  }

  // Load execution plan
  let executionPlan: ExecutionPlanOutput | undefined;
  if (await artifactExists(sessionId, 'execution-plan')) {
    const planEnvelope = await loadStructuredArtifact<ExecutionPlanOutput>(sessionId, 'execution-plan');
    executionPlan = planEnvelope.data;
  }

  // Load execution result
  let executionResult: ExecutionResult | undefined;
  let totalCost = 0;
  let totalDuration = 0;
  const deliverables: string[] = [];
  const gaps: string[] = [];

  if (await artifactExists(sessionId, 'execution-result')) {
    const resultEnvelope = await loadStructuredArtifact<ExecutionResult>(sessionId, 'execution-result');
    executionResult = resultEnvelope.data;
    totalCost = executionResult.totalCostUsd;
    totalDuration = executionResult.totalDurationMs;

    // Extract deliverables (completed plans) and gaps (failed/skipped plans)
    for (const wave of executionResult.waves) {
      for (const plan of wave.planResults) {
        if (plan.status === 'completed') {
          deliverables.push(plan.title);
        } else {
          // Look up plan description from execution plan if available
          const planDetail = executionPlan?.plans.find(p => p.id === plan.planId);
          const desc = planDetail?.description;
          if (desc) {
            gaps.push(`**${plan.title}** (${plan.status}) — ${desc}`);
          } else {
            gaps.push(`**${plan.title}** (${plan.status})`);
          }
        }
      }
    }
  }

  // Build phase work summary
  const phases = await buildPhaseWork(sessionId, state);

  // List all artifacts
  const artifactNames = await listArtifacts(sessionId);
  const artifacts = await categorizeArtifacts(sessionId, artifactNames);

  return {
    request: {
      original: originalPrompt,
      refined: refinedPrompt,
      successCriteria,
    },
    work: {
      phases,
      artifacts,
      totalDuration,
      totalCost,
    },
    outcomes: {
      deliverables,
      gaps,
    },
    state,
    executionResult,
    executionPlan,
    intent,
  };
}

/**
 * Build phase work timeline from state and artifacts
 */
async function buildPhaseWork(sessionId: string, state: SessionState): Promise<PhaseWork[]> {
  const phaseWork: PhaseWork[] = [];
  const artifactNames = await listArtifacts(sessionId);

  // Map artifacts to phases based on naming conventions
  const phaseArtifactMap: Record<string, string[]> = {
    init: ['original-prompt'],
    question: ['generated-questions', 'qa-pairs'],
    context: ['context-briefing', 'internal-research', 'external-research', 'context7-research'],
    deepQuestion: ['deep-questions', 'deep-qa-pairs'],
    deepContext: artifactNames.filter(n => n.startsWith('deep-') && n.includes('-research')),
    atomize: ['execution-plan', 'atomizer-quality', 'enhanced-briefing', 'final-intent'],
    execute: artifactNames.filter(n => n.startsWith('exec-')),
    synthesize: ['synthesis-result', 'execution-result'],
  };

  for (const phase of state.phases) {
    const phaseArtifacts = phaseArtifactMap[phase.phase] ?? [];
    const existingArtifacts = phaseArtifacts.filter(name => artifactNames.includes(name));

    const artifacts: ArtifactSummary[] = existingArtifacts.map(name => ({
      name,
      type: getArtifactType(name),
    }));

    let durationMs: number | undefined;
    if (phase.startedAt && phase.endedAt) {
      durationMs = new Date(phase.endedAt).getTime() - new Date(phase.startedAt).getTime();
    }

    phaseWork.push({
      phase: phase.phase,
      status: phase.status,
      startedAt: phase.startedAt,
      endedAt: phase.endedAt,
      durationMs,
      artifacts,
    });
  }

  return phaseWork;
}

/**
 * Categorize all artifacts by type and format
 */
async function categorizeArtifacts(sessionId: string, artifactNames: string[]): Promise<ArtifactSummary[]> {
  const summaries: ArtifactSummary[] = [];

  for (const name of artifactNames) {
    const type = getArtifactType(name);
    let format: string | undefined;

    try {
      const content = await loadArtifactAsContext(sessionId, name);
      // Try to detect format from envelope
      try {
        const artifactPath = join(getSessionPath(sessionId), 'artifacts', `${name}.txt`);
        const raw = await readFile(artifactPath, 'utf-8');
        const envelope = JSON.parse(raw);
        if (envelope.format) {
          format = envelope.format;
        }
      } catch {
        // Not a structured artifact
      }

      summaries.push({
        name,
        type,
        format,
        summary: content.slice(0, 200) + (content.length > 200 ? '...' : ''),
      });
    } catch {
      summaries.push({ name, type });
    }
  }

  return summaries;
}

/**
 * Infer artifact type from name
 */
function getArtifactType(name: string): string {
  if (name.includes('prompt')) return 'intent';
  if (name.includes('research')) return 'research';
  if (name.includes('briefing')) return 'briefing';
  if (name.includes('questions') || name.includes('qa-pairs')) return 'clarification';
  if (name.includes('intent')) return 'intent';
  if (name.includes('plan') || name.includes('atomize')) return 'plan';
  if (name.startsWith('exec-')) return 'execution';
  if (name.includes('synthesis') || name.includes('result')) return 'output';
  if (name.includes('quality') || name.includes('ratio')) return 'metric';
  return 'other';
}
