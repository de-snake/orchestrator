/**
 * Plan Validation — 5 deterministic structural pre-checks that run BEFORE LLM scoring.
 * Zero-cost CPU checks: unique IDs, valid prerequisites, acyclic graph,
 * valid executor types, non-empty acceptance criteria.
 */

import type { PlanItem } from './agent-formats.js';
import { computeWaves } from './agent-formats.js';
import { resolveSpecialization } from '../constants/specializations.js';

// ── Types ───────────────────────────────────────────────────────────

export interface ValidationError {
  rule: 'unique-ids' | 'valid-prerequisites' | 'acyclic-graph' | 'valid-executor-type' | 'acceptance-criteria' | 'deliverable-conflict';
  itemId?: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

// ── Rule 1: Unique IDs ─────────────────────────────────────────────

function checkUniqueIds(plans: PlanItem[]): ValidationError[] {
  const errors: ValidationError[] = [];
  const seen = new Set<string>();
  for (const plan of plans) {
    if (seen.has(plan.id)) {
      errors.push({
        rule: 'unique-ids',
        itemId: plan.id,
        message: `Duplicate plan ID "${plan.id}"`,
      });
    }
    seen.add(plan.id);
  }
  return errors;
}

// ── Rule 2: Valid Prerequisites ─────────────────────────────────────

function checkValidPrerequisites(plans: PlanItem[]): ValidationError[] {
  const errors: ValidationError[] = [];
  const allIds = new Set(plans.map(p => p.id));
  for (const plan of plans) {
    for (const prereq of plan.prerequisites) {
      if (prereq === plan.id) {
        errors.push({
          rule: 'valid-prerequisites',
          itemId: plan.id,
          message: `Plan "${plan.id}" lists itself as a prerequisite`,
        });
      } else if (!allIds.has(prereq)) {
        errors.push({
          rule: 'valid-prerequisites',
          itemId: plan.id,
          message: `Plan "${plan.id}" has unknown prerequisite "${prereq}"`,
        });
      }
    }
  }
  return errors;
}

// ── Rule 3: Acyclic Graph ───────────────────────────────────────────

function checkAcyclicGraph(plans: PlanItem[]): ValidationError[] {
  const errors: ValidationError[] = [];
  try {
    computeWaves(plans);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errors.push({
      rule: 'acyclic-graph',
      message,
    });
  }
  return errors;
}

// ── Rule 4: Valid Executor Types ────────────────────────────────────

function checkValidExecutorTypes(plans: PlanItem[]): ValidationError[] {
  const errors: ValidationError[] = [];
  for (const plan of plans) {
    const resolved = resolveSpecialization(plan.executorType);
    if (resolved.wasDefault) {
      errors.push({
        rule: 'valid-executor-type',
        itemId: plan.id,
        message: `Plan "${plan.id}" has unresolvable executor type "${plan.executorType}"`,
      });
    }
  }
  return errors;
}

// ── Rule 5: Acceptance Criteria ─────────────────────────────────────

function checkAcceptanceCriteria(plans: PlanItem[]): ValidationError[] {
  const errors: ValidationError[] = [];
  for (const plan of plans) {
    if (!plan.acceptanceCriteria || plan.acceptanceCriteria.length === 0) {
      errors.push({
        rule: 'acceptance-criteria',
        itemId: plan.id,
        message: `Plan "${plan.id}" has no acceptance criteria`,
      });
    }
  }
  return errors;
}

// ── Rule 6: Deliverable Conflicts ───────────────────────────────────

/**
 * If two plan items share the same deliverable, they must not be in the
 * same wave (one must be a prerequisite of the other). This prevents
 * parallel writes to the same file.
 */
function checkDeliverableConflicts(plans: PlanItem[]): ValidationError[] {
  const errors: ValidationError[] = [];

  // Group plans by deliverable filename
  const byDeliverable = new Map<string, PlanItem[]>();
  for (const plan of plans) {
    if (!plan.deliverable) continue;
    if (!byDeliverable.has(plan.deliverable)) byDeliverable.set(plan.deliverable, []);
    byDeliverable.get(plan.deliverable)!.push(plan);
  }

  // For each shared deliverable, check that no two items share the same wave
  for (const [filename, items] of byDeliverable) {
    if (items.length <= 1) continue;

    // Check for wave conflicts — items without waves are treated as wave 0
    const waveGroups = new Map<number, PlanItem[]>();
    for (const item of items) {
      const wave = item.wave ?? 0;
      if (!waveGroups.has(wave)) waveGroups.set(wave, []);
      waveGroups.get(wave)!.push(item);
    }

    for (const [wave, group] of waveGroups) {
      if (group.length > 1) {
        const ids = group.map(p => p.id).join(', ');
        errors.push({
          rule: 'deliverable-conflict',
          message: `Plans ${ids} share deliverable "${filename}" in wave ${wave} — they must have prerequisite ordering to prevent parallel writes`,
        });
      }
    }
  }

  return errors;
}

// ── Public API ──────────────────────────────────────────────────────

/**
 * Run structural pre-checks EXCEPT executor type validation.
 * Used during the refinement loop when plans have executorType: "pending"
 * (before specialist assignment).
 */
export function validatePlanStructure(plans: PlanItem[]): ValidationResult {
  const errors: ValidationError[] = [
    ...checkUniqueIds(plans),
    ...checkValidPrerequisites(plans),
    ...checkAcyclicGraph(plans),
    ...checkAcceptanceCriteria(plans),
    ...checkDeliverableConflicts(plans),
  ];
  return { valid: errors.length === 0, errors };
}

/**
 * Run all 6 structural pre-checks on a plan array. No short-circuit —
 * all rules run so the LLM gets complete feedback in one pass.
 */
export function validatePlan(plans: PlanItem[]): ValidationResult {
  const errors: ValidationError[] = [
    ...checkUniqueIds(plans),
    ...checkValidPrerequisites(plans),
    ...checkAcyclicGraph(plans),
    ...checkValidExecutorTypes(plans),
    ...checkAcceptanceCriteria(plans),
    ...checkDeliverableConflicts(plans),
  ];
  return { valid: errors.length === 0, errors };
}

/**
 * Format validation errors as structured text for the refinement loop.
 * Returns empty string when valid.
 */
export function formatValidationFeedback(result: ValidationResult): string {
  if (result.valid) return '';

  const lines = ['STRUCTURAL VALIDATION FAILED — fix these issues before resubmitting:', ''];
  for (const err of result.errors) {
    const prefix = err.itemId ? `[${err.itemId}]` : '[plan]';
    lines.push(`- ${prefix} ${err.rule}: ${err.message}`);
  }
  return lines.join('\n');
}
