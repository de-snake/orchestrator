/**
 * Doc builder — builds project documentation prompt and writes output files
 *
 * Two functions:
 * - buildDocPrompt(): assembles session analysis into a prompt for the documenter agent
 * - writeProjectDocs(): writes README.md, ARCHITECTURE.md, STATUS.md to session output/
 */

import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { getSessionPath } from '../session.js';
import { projectDocsPrompt } from '../prompt-registry.js';
import type { ProjectDocsOutput } from '../agent-formats.js';
import type { SessionAnalysis } from './session-analyzer.js';
import type { Decision } from './decision-extractor.js';
import type { Module } from './module-decomposer.js';

/**
 * Build the prompt for the documenter agent from session analysis data.
 */
export function buildDocPrompt(
  analysis: SessionAnalysis,
  decisions: Decision[],
  modules: Module[],
): string {
  // Original and refined request
  const originalRequest = analysis.request.original || '(no original request)';
  const refinedIntent = analysis.request.refined || analysis.request.original || '(no refined intent)';

  // Plan status: list plan items with execution status
  const planSummary = buildPlanSummary(analysis);

  // Module summary
  const moduleSummary = buildModuleSummary(modules);

  // Decision summary
  const decisionSummary = buildDecisionSummary(decisions);

  return projectDocsPrompt({
    originalRequest,
    refinedIntent,
    planSummary,
    moduleSummary,
    decisionSummary,
  });
}

function buildPlanSummary(analysis: SessionAnalysis): string {
  if (!analysis.executionPlan || !analysis.executionResult) {
    return '(no execution plan available)';
  }

  // Build status map from execution result waves
  const statusMap = new Map<string, string>();
  for (const wave of analysis.executionResult.waves) {
    for (const plan of wave.planResults) {
      statusMap.set(plan.planId, plan.status);
    }
  }

  const lines: string[] = [];
  lines.push(`Overall: ${analysis.executionResult.overallStatus}`);
  lines.push('');

  for (const plan of analysis.executionPlan.plans) {
    const status = statusMap.get(plan.id) || 'not-reached';
    const deliverable = plan.deliverable ? ` → ${plan.deliverable}` : '';
    lines.push(`[${status}] ${plan.id}: ${plan.title} (${plan.executorType})${deliverable}`);
    lines.push(`  ${plan.description}`);
  }

  return lines.join('\n');
}

function buildModuleSummary(modules: Module[]): string {
  if (modules.length === 0) return '(no modules identified)';

  const lines: string[] = [];
  for (const mod of modules) {
    lines.push(`## ${mod.name}`);
    lines.push(`Purpose: ${mod.purpose}`);
    if (mod.files.length > 0) {
      lines.push(`Files: ${mod.files.join(', ')}`);
    }
    if (mod.connections.length > 0) {
      lines.push('Connections:');
      for (const conn of mod.connections) {
        lines.push(`  → ${conn.target}: ${conn.reason}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

function buildDecisionSummary(decisions: Decision[]): string {
  if (decisions.length === 0) return '(no key decisions recorded)';

  const lines: string[] = [];
  for (const d of decisions) {
    lines.push(`### ${d.title}`);
    lines.push(`Choice: ${d.choice}`);
    lines.push(`Reasoning: ${d.reasoning}`);
    if (d.alternatives && d.alternatives.length > 0) {
      lines.push(`Alternatives considered: ${d.alternatives.join(', ')}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

/**
 * Write project documentation files to the session output directory.
 * Only writes files with non-empty content.
 */
export async function writeProjectDocs(
  sessionId: string,
  docs: ProjectDocsOutput,
): Promise<void> {
  const outputDir = join(getSessionPath(sessionId), 'output');
  await mkdir(outputDir, { recursive: true });

  if (docs.readme) {
    await writeFile(join(outputDir, 'README.md'), docs.readme, 'utf-8');
  }
  if (docs.architecture) {
    await writeFile(join(outputDir, 'ARCHITECTURE.md'), docs.architecture, 'utf-8');
  }
  if (docs.status) {
    await writeFile(join(outputDir, 'STATUS.md'), docs.status, 'utf-8');
  }
}
