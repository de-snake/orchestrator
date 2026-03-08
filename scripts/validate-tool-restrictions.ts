#!/usr/bin/env bun
/**
 * Validate tool restrictions — checks existing session artifacts for tool usage
 * violations against the specialization tool whitelist.
 *
 * Reports:
 *   BREAKING — Write/Edit/Bash used by a read-only specialization
 *   DEGRADED — supplementary tool used outside whitelist (e.g. WebSearch on scope)
 *
 * Exit code 1 if any BREAKING violations found.
 *
 * Usage: bun run scripts/validate-tool-restrictions.ts [--session <id>]
 */

import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { resolveSpecialization } from '../src/core/specialization.js';

const SESSIONS_DIR = join(import.meta.dirname, '../sessions');
const MUTATION_TOOLS = new Set(['Write', 'Edit', 'Bash']);

interface Violation {
  sessionId: string;
  planId: string;
  executorType: string;
  tool: string;
  count: number;
  severity: 'BREAKING' | 'DEGRADED';
}

async function loadJsonArtifact(sessionId: string, name: string): Promise<unknown> {
  const filePath = join(SESSIONS_DIR, sessionId, 'artifacts', `${name}.txt`);
  const raw = await readFile(filePath, 'utf-8');
  return JSON.parse(raw);
}

async function validateSession(sessionId: string): Promise<Violation[]> {
  const violations: Violation[] = [];

  // Load execution plan to get planId → executorType mapping
  let rawPlan: unknown;
  try {
    rawPlan = await loadJsonArtifact(sessionId, 'execution-plan');
  } catch {
    console.log(`  [skip] No execution-plan artifact in ${sessionId}`);
    return [];
  }

  // Handle both envelope format ({ data: { plans } }) and direct format ({ plans })
  const planObj = rawPlan as Record<string, unknown>;
  const plans = (planObj.data as Record<string, unknown>)?.plans ?? planObj.plans;
  if (!Array.isArray(plans)) {
    console.log(`  [skip] Could not find plans array in ${sessionId}`);
    return [];
  }

  const planMap = new Map<string, string>();
  for (const plan of plans as Array<{ id: string; executorType: string }>) {
    planMap.set(plan.id, plan.executorType);
  }

  // Scan exec-* artifacts for tool usage
  const artifactsDir = join(SESSIONS_DIR, sessionId, 'artifacts');
  const files = await readdir(artifactsDir);
  const execFiles = files.filter(f => f.startsWith('exec-') && f.endsWith('.txt') && !f.includes('result'));

  for (const file of execFiles) {
    const planId = file.replace('exec-', '').replace('.txt', '');
    const executorType = planMap.get(planId);
    if (!executorType) continue;

    // Resolve specialization to get allowed tools
    const { config } = resolveSpecialization(executorType);
    const allowedTools = new Set(config.tools);

    // Load artifact and check toolUsage
    let artifact: { toolUsage?: { summary?: { byTool?: Record<string, number> } } };
    try {
      artifact = await loadJsonArtifact(sessionId, `exec-${planId}`) as typeof artifact;
    } catch {
      continue;
    }

    const byTool = artifact.toolUsage?.summary?.byTool;
    if (!byTool) continue;

    for (const [tool, count] of Object.entries(byTool)) {
      if (!allowedTools.has(tool)) {
        violations.push({
          sessionId,
          planId,
          executorType,
          tool,
          count,
          severity: MUTATION_TOOLS.has(tool) ? 'BREAKING' : 'DEGRADED',
        });
      }
    }
  }

  return violations;
}

async function main() {
  const args = process.argv.slice(2);
  let targetSession: string | undefined;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--session' && args[i + 1]) {
      targetSession = args[i + 1];
      i++;
    }
  }

  const sessionIds = targetSession
    ? [targetSession]
    : await readdir(SESSIONS_DIR).catch(() => [] as string[]);

  let allViolations: Violation[] = [];

  for (const sessionId of sessionIds) {
    console.log(`Validating session: ${sessionId}`);
    const violations = await validateSession(sessionId);
    allViolations.push(...violations);
  }

  // Report
  const breaking = allViolations.filter(v => v.severity === 'BREAKING');
  const degraded = allViolations.filter(v => v.severity === 'DEGRADED');

  console.log(`\n=== Tool Restriction Validation ===`);
  console.log(`Sessions scanned: ${sessionIds.length}`);
  console.log(`BREAKING violations: ${breaking.length}`);
  console.log(`DEGRADED violations: ${degraded.length}`);

  if (breaking.length > 0) {
    console.log(`\nBREAKING (mutation tool on read-only spec):`);
    for (const v of breaking) {
      console.log(`  ${v.sessionId} / ${v.planId} (${v.executorType}): ${v.tool} x${v.count}`);
    }
  }

  if (degraded.length > 0) {
    console.log(`\nDEGRADED (supplementary tool outside whitelist):`);
    for (const v of degraded) {
      console.log(`  ${v.sessionId} / ${v.planId} (${v.executorType}): ${v.tool} x${v.count}`);
    }
  }

  if (breaking.length > 0) {
    process.exit(1);
  }

  console.log(`\nAll clear.`);
}

main().catch(err => {
  console.error('Validation failed:', err);
  process.exit(2);
});
