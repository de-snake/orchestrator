/**
 * Specialist Assigner Module
 *
 * Post-atomize agent that assigns specialization types to plan items.
 * Follows the deliverable-setter pattern: focused agent with small context.
 *
 * Pipeline: Atomizer → **Specialist Assigner** → Deliverable Setter → Execution → Synthesis
 */

import { runAgent } from './agent-runner.js';
import {
  parseOutput,
  parsedToContext,
  type ExecutionPlanOutput,
  type SpecialistAssignment,
} from './agent-formats.js';
import { specialistAssignerPrompt } from './prompt-registry.js';
import { buildSpecializationCatalog } from '../constants/specializations.js';
import { createLogger } from './logger.js';

/**
 * Assign specializations to plan items in the execution plan.
 *
 * Runs a focused analyst agent that determines the best specialization
 * for each plan item based on the intent and plan summary.
 * Merges assignments back into the plan's executorType fields.
 *
 * @returns Updated execution plan with specialization assignments
 */
export async function assignSpecializations(
  sessionId: string,
  intent: string,
  executionPlan: ExecutionPlanOutput,
): Promise<ExecutionPlanOutput> {
  const logger = createLogger({ sessionId, source: 'specialist-assigner' });

  logger.info('Assigning specializations to execution plan', {
    planCount: executionPlan.plans.length,
  });

  // Build a compact plan summary for the agent (small context = less hallucination)
  const planSummary = parsedToContext('planner', executionPlan);
  const specializationCatalog = buildSpecializationCatalog();

  const prompt = specialistAssignerPrompt({ intent, planSummary, specializationCatalog });

  const result = await runAgent('analyst', prompt, {
    sessionId,
    formatName: 'specialist_assignment',
    boundsOverride: { tools: [], model: 'haiku', maxTurns: 1, skipPermissions: true },
  });

  const parsed = parseOutput<SpecialistAssignment>('specialist_assignment', result.xml);

  // Merge assignments into execution plan
  const updatedPlan = mergeSpecialistAssignments(executionPlan, parsed);

  logger.info('Specialist assignment complete', {
    assignedPlans: parsed.assignments.length,
  });

  return updatedPlan;
}

/**
 * Merge specialist assignments into the execution plan.
 * Pure function — does not mutate the input.
 */
export function mergeSpecialistAssignments(
  executionPlan: ExecutionPlanOutput,
  assignment: SpecialistAssignment,
): ExecutionPlanOutput {
  if (assignment.assignments.length === 0) {
    return executionPlan;
  }

  // Build assignment lookup: planId → specialization
  const assignmentMap = new Map<string, string>();
  for (const a of assignment.assignments) {
    assignmentMap.set(a.planId, a.specialization);
  }

  // Update plan items with specialization assignments
  const updatedPlans = executionPlan.plans.map((plan) => {
    const specialization = assignmentMap.get(plan.id);
    if (specialization) {
      return { ...plan, executorType: specialization };
    }
    return plan;
  });

  return {
    ...executionPlan,
    plans: updatedPlans,
  };
}
