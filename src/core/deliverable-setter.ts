/**
 * Deliverable Setter Module
 *
 * Post-atomize agent that assigns deliverable files to plan items.
 * Follows the domain extractor pattern: focused agent with small context.
 *
 * Pipeline: Atomizer → Deliverable Setter → Execution → Synthesis
 */

import { runAgent } from './agent-runner.js';
import {
  parseOutput,
  parsedToContext,
  type ExecutionPlanOutput,
  type DeliverableAssignment,
  type Deliverable,
} from './agent-formats.js';
import { deliverableSetterPrompt } from './prompt-registry.js';
import { createLogger } from './logger.js';

/**
 * Assign deliverables to plan items in the execution plan.
 *
 * Runs a focused analyst agent that determines output files based on
 * the intent and plan summary. Merges assignments back into the plan.
 *
 * @returns Updated execution plan with deliverable assignments
 */
export async function assignDeliverables(
  sessionId: string,
  intent: string,
  executionPlan: ExecutionPlanOutput,
): Promise<ExecutionPlanOutput> {
  const logger = createLogger({ sessionId, source: 'deliverable-setter' });

  logger.info('Assigning deliverables to execution plan', {
    planCount: executionPlan.plans.length,
  });

  // Build a compact plan summary for the agent (small context = less hallucination)
  const planSummary = parsedToContext('planner', executionPlan);

  const prompt = deliverableSetterPrompt({ intent, planSummary });

  const result = await runAgent('analyst', prompt, {
    sessionId,
    formatName: 'deliverable_assignment',
    boundsOverride: { tools: [], model: 'haiku', maxTurns: 1, skipPermissions: true },
  });

  const parsed = parseOutput<DeliverableAssignment>('deliverable_assignment', result.xml);

  // Merge assignments into execution plan
  const updatedPlan = mergeDeliverableAssignments(executionPlan, parsed);

  logger.info('Deliverable assignment complete', {
    deliverableCount: updatedPlan.deliverables?.length ?? 0,
    assignedPlans: parsed.assignments.length,
  });

  return updatedPlan;
}

/**
 * Merge deliverable assignments into the execution plan.
 * Pure function — does not mutate the input.
 */
export function mergeDeliverableAssignments(
  executionPlan: ExecutionPlanOutput,
  assignment: DeliverableAssignment,
): ExecutionPlanOutput {
  if (assignment.deliverables.length === 0) {
    return executionPlan;
  }

  // Build assignment lookup: planId → filename
  const assignmentMap = new Map<string, string>();
  for (const a of assignment.assignments) {
    assignmentMap.set(a.planId, a.filename);
  }

  // Update plan items with deliverable assignments
  const updatedPlans = executionPlan.plans.map((plan) => {
    const filename = assignmentMap.get(plan.id);
    if (filename) {
      return { ...plan, deliverable: filename };
    }
    return plan;
  });

  return {
    ...executionPlan,
    plans: updatedPlans,
    deliverables: assignment.deliverables,
  };
}
