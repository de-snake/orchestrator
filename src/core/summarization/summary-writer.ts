/**
 * Summary writer - generates markdown summary files
 */

import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { getSessionPath } from '../session.js';
import type { SessionAnalysis } from './session-analyzer.js';
import type { Decision } from './decision-extractor.js';
import type { Module } from './module-decomposer.js';
import type { ExecutionPlanOutput } from '../agent-formats.js';

export interface SummaryFiles {
  readme: string;
  decisions: string;
  timeline: string;
  gaps: string;
  modules: Map<string, string>;
}

/**
 * Generate all summary file contents
 */
export async function generateSummary(
  sessionId: string,
  analysis: SessionAnalysis,
  decisions: Decision[],
  modules: Module[]
): Promise<SummaryFiles> {
  return {
    readme: generateReadme(sessionId, analysis),
    decisions: generateDecisions(decisions),
    timeline: generateTimeline(analysis),
    gaps: generateGaps(analysis),
    modules: generateModuleFiles(modules, analysis),
  };
}

/**
 * Write all summary files to the session's summary/ directory
 */
export async function writeSummaryFiles(
  sessionId: string,
  files: SummaryFiles
): Promise<void> {
  const summaryDir = join(getSessionPath(sessionId), 'summary');
  const modulesDir = join(summaryDir, 'modules');

  // Create directories
  await mkdir(summaryDir, { recursive: true });
  await mkdir(modulesDir, { recursive: true });

  // Write main files
  await writeFile(join(summaryDir, 'README.md'), files.readme, 'utf-8');
  await writeFile(join(summaryDir, 'decisions.md'), files.decisions, 'utf-8');
  await writeFile(join(summaryDir, 'timeline.md'), files.timeline, 'utf-8');
  await writeFile(join(summaryDir, 'gaps.md'), files.gaps, 'utf-8');

  // Write module files
  for (const [name, content] of files.modules) {
    const fileName = name.toLowerCase().replace(/\s+/g, '-') + '.md';
    await writeFile(join(modulesDir, fileName), content, 'utf-8');
  }
}

/**
 * Generate README.md content
 */
function generateReadme(sessionId: string, analysis: SessionAnalysis): string {
  const lines: string[] = [];

  // Title
  const title = extractTitle(analysis);
  lines.push(`# Session Summary: ${title}`);
  lines.push('');

  // Session metadata
  lines.push(`**Session ID**: ${sessionId}`);
  lines.push(`**Date**: ${formatDate(analysis.state.createdAt)}`);
  lines.push(`**Status**: ${analysis.state.currentPhase}`);
  if (analysis.work.totalCost > 0) {
    lines.push(`**Total Cost**: $${analysis.work.totalCost.toFixed(4)}`);
  }
  if (analysis.work.totalDuration > 0) {
    lines.push(`**Duration**: ${formatDuration(analysis.work.totalDuration)}`);
  }
  lines.push('');

  // Original Request
  lines.push('## Original Request');
  lines.push('');
  lines.push(analysis.request.original);
  lines.push('');

  // Refined Intent
  if (analysis.request.refined !== analysis.request.original) {
    lines.push('## Refined Intent');
    lines.push('');
    lines.push(analysis.request.refined);
    lines.push('');
  }

  // Planned vs Built table (when execution plan + result available)
  if (analysis.executionPlan && analysis.executionResult) {
    const planStatusMap = new Map<string, string>();
    for (const wave of analysis.executionResult.waves) {
      for (const pr of wave.planResults) {
        planStatusMap.set(pr.planId, pr.status);
      }
    }

    lines.push('## Planned vs Built');
    lines.push('');
    lines.push('| Plan | Status |');
    lines.push('|------|--------|');
    for (const plan of analysis.executionPlan.plans) {
      const status = planStatusMap.get(plan.id);
      let marker: string;
      if (status === 'completed') marker = '✓';
      else if (status === 'failed') marker = '✗';
      else if (status === 'skipped') marker = '○';
      else marker = '—';
      lines.push(`| ${plan.title} | ${marker} |`);
    }
    lines.push('');
  } else if (analysis.outcomes.deliverables.length > 0) {
    // Fallback: simple deliverables list
    lines.push('## What Was Delivered');
    lines.push('');
    for (const deliverable of analysis.outcomes.deliverables) {
      lines.push(`- ${deliverable}`);
    }
    lines.push('');
  }

  // Key Outcomes
  if (analysis.executionResult) {
    lines.push('## Key Outcomes');
    lines.push('');
    lines.push(analysis.executionResult.summary);
    lines.push('');

    if (analysis.request.successCriteria.length > 0) {
      lines.push('### Success Criteria');
      lines.push('');
      for (const criterion of analysis.request.successCriteria) {
        lines.push(`- ${criterion}`);
      }
      lines.push('');
    }
  }

  // Navigation
  lines.push('## Documentation');
  lines.push('');
  lines.push('- [Key Decisions](./decisions.md) - Architectural and design decisions');
  lines.push('- [Timeline](./timeline.md) - Chronological flow of work');
  lines.push('- [Gaps](./gaps.md) - What wasn\'t addressed, open questions');
  lines.push('- [Modules](./modules/) - Per-component documentation');
  lines.push('');

  return lines.join('\n');
}

/**
 * Generate decisions.md content
 */
function generateDecisions(decisions: Decision[]): string {
  const lines: string[] = [];

  lines.push('# Key Decisions');
  lines.push('');
  lines.push('This document captures the key decisions made during this session and their reasoning.');
  lines.push('');

  if (decisions.length === 0) {
    lines.push('*No explicit decisions were identified in the session artifacts.*');
    return lines.join('\n');
  }

  for (let i = 0; i < decisions.length; i++) {
    const decision = decisions[i];
    lines.push(`## Decision ${i + 1}: ${decision.title}`);
    lines.push('');

    if (decision.context) {
      lines.push('**Context**: ' + decision.context);
      lines.push('');
    }

    if (decision.choice) {
      lines.push('**Choice**: ' + decision.choice);
      lines.push('');
    }

    if (decision.reasoning) {
      lines.push('**Reasoning**: ' + decision.reasoning);
      lines.push('');
    }

    if (decision.alternatives && decision.alternatives.length > 0) {
      lines.push('**Alternatives Considered**:');
      for (const alt of decision.alternatives) {
        lines.push(`- ${alt}`);
      }
      lines.push('');
    }

    if (decision.tradeoffs) {
      lines.push('**Trade-offs**: ' + decision.tradeoffs);
      lines.push('');
    }

    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Generate timeline.md content
 */
function generateTimeline(analysis: SessionAnalysis): string {
  const lines: string[] = [];

  lines.push('# Timeline');
  lines.push('');
  lines.push('Chronological flow of work through the session phases.');
  lines.push('');

  for (const phase of analysis.work.phases) {
    const status = phase.status === 'completed' ? '✓' : phase.status === 'failed' ? '✗' : '○';
    const duration = phase.durationMs ? ` (${formatDuration(phase.durationMs)})` : '';

    lines.push(`## ${status} ${formatPhaseName(phase.phase)}${duration}`);
    lines.push('');
    lines.push(`**Started**: ${formatDate(phase.startedAt)}`);
    if (phase.endedAt) {
      lines.push(`**Ended**: ${formatDate(phase.endedAt)}`);
    }
    lines.push('');

    if (phase.artifacts.length > 0) {
      lines.push('**Artifacts**:');
      for (const artifact of phase.artifacts) {
        lines.push(`- \`${artifact.name}\` (${artifact.type})`);
      }
      lines.push('');
    }
  }

  // Execution waves
  if (analysis.executionResult && analysis.executionResult.waves.length > 0) {
    lines.push('## Execution Waves');
    lines.push('');

    for (const wave of analysis.executionResult.waves) {
      const waveStatus = wave.status === 'completed' ? '✓' : wave.status === 'partial' ? '◐' : '✗';
      lines.push(`### ${waveStatus} Wave ${wave.wave}`);
      lines.push('');

      for (const plan of wave.planResults) {
        const planStatus = plan.status === 'completed' ? '✓' : plan.status === 'failed' ? '✗' : '○';
        const cost = plan.costUsd > 0 ? ` - $${plan.costUsd.toFixed(4)}` : '';
        const duration = plan.durationMs > 0 ? ` (${formatDuration(plan.durationMs)})` : '';
        lines.push(`- ${planStatus} **${plan.title}**${duration}${cost}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

/**
 * Generate gaps.md content
 */
function generateGaps(analysis: SessionAnalysis): string {
  const lines: string[] = [];

  lines.push('# Gaps & Open Questions');
  lines.push('');
  lines.push('Items that were not fully addressed or remain as open questions.');
  lines.push('');

  // Failed/skipped plans
  if (analysis.outcomes.gaps.length > 0) {
    lines.push('## Incomplete Items');
    lines.push('');
    for (const gap of analysis.outcomes.gaps) {
      lines.push(`- ${gap}`);
    }
    lines.push('');
  }

  // Never Executed — plans in execution plan with no execution records
  if (analysis.executionPlan && analysis.executionResult) {
    const executedPlanIds = new Set<string>();
    for (const wave of analysis.executionResult.waves) {
      for (const pr of wave.planResults) {
        executedPlanIds.add(pr.planId);
      }
    }

    const neverExecuted = analysis.executionPlan.plans.filter(p => !executedPlanIds.has(p.id));
    if (neverExecuted.length > 0) {
      lines.push('## Never Executed');
      lines.push('');
      for (const plan of neverExecuted) {
        lines.push(`- **${plan.title}** — ${plan.description}`);
      }
      lines.push('');
    }
  }

  // Excluded scope items
  if (analysis.intent?.scope.excluded && analysis.intent.scope.excluded.length > 0) {
    lines.push('## Explicitly Excluded (Out of Scope)');
    lines.push('');
    for (const excluded of analysis.intent.scope.excluded) {
      lines.push(`- ${excluded}`);
    }
    lines.push('');
  }

  // Check for no gaps
  if (analysis.outcomes.gaps.length === 0 &&
      (!analysis.intent?.scope.excluded || analysis.intent.scope.excluded.length === 0)) {
    lines.push('*No explicit gaps or exclusions identified.*');
    lines.push('');
    lines.push('This does not mean the work is complete - review the deliverables against');
    lines.push('the success criteria to identify any implicit gaps.');
  }

  lines.push('');
  lines.push('## Potential Follow-up Work');
  lines.push('');
  lines.push('Based on the session outcomes, consider:');
  lines.push('');
  lines.push('1. Review any partial or failed execution items');
  lines.push('2. Validate deliverables against success criteria');
  lines.push('3. Test edge cases not covered in the original scope');
  lines.push('4. Document any operational concerns discovered during implementation');
  lines.push('');

  return lines.join('\n');
}

/**
 * Generate individual module files
 */
function generateModuleFiles(modules: Module[], analysis: SessionAnalysis): Map<string, string> {
  const files = new Map<string, string>();

  for (const module of modules) {
    const content = generateModuleContent(module, analysis);
    files.set(module.name, content);
  }

  return files;
}

/**
 * Generate content for a single module file (Problem-Solution-Architecture format)
 */
function generateModuleContent(module: Module, analysis: SessionAnalysis): string {
  const lines: string[] = [];

  lines.push(`# ${module.name}`);
  lines.push('');

  // Problem
  lines.push('## Problem');
  lines.push('');
  lines.push(module.purpose);
  lines.push('');

  // Context and constraints from intent
  if (analysis.intent?.constraints && analysis.intent.constraints.length > 0) {
    const relevantConstraints = analysis.intent.constraints.filter(c =>
      c.toLowerCase().includes(module.name.toLowerCase()) ||
      module.implementation.toLowerCase().includes(c.toLowerCase().split(':')[0])
    );
    if (relevantConstraints.length > 0) {
      lines.push('**Relevant Constraints**:');
      for (const constraint of relevantConstraints) {
        lines.push(`- ${constraint}`);
      }
      lines.push('');
    }
  }

  // Solution
  lines.push('## Solution');
  lines.push('');
  lines.push(module.implementation);
  lines.push('');

  if (module.keyChoices.length > 0) {
    lines.push('**Key Implementation Points**:');
    for (const choice of module.keyChoices) {
      lines.push(`- ${choice}`);
    }
    lines.push('');
  }

  // Architecture
  lines.push('## Architecture');
  lines.push('');
  lines.push('### Design Decisions');
  lines.push('');
  if (module.keyChoices.length > 0) {
    lines.push('The following acceptance criteria guided the implementation:');
    lines.push('');
    for (const choice of module.keyChoices) {
      lines.push(`- ${choice}`);
    }
  } else {
    lines.push('See the decisions.md file for architectural choices affecting this module.');
  }
  lines.push('');

  // Files
  if (module.files.length > 0) {
    lines.push('## Files');
    lines.push('');
    for (const file of module.files) {
      lines.push(`- \`${file}\``);
    }
    lines.push('');
  }

  // Related artifacts
  if (module.relatedArtifacts.length > 0) {
    lines.push('## Related Artifacts');
    lines.push('');
    for (const artifact of module.relatedArtifacts) {
      lines.push(`- \`${artifact}\``);
    }
    lines.push('');
  }

  // Dependencies (cross-module connections)
  if (module.connections.length > 0) {
    lines.push('## Dependencies');
    lines.push('');
    for (const conn of module.connections) {
      lines.push(`- **${conn.target}** — ${conn.reason}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ── Helper functions ──────────────────────────────────────────────────

/**
 * Extract a title from the analysis
 */
function extractTitle(analysis: SessionAnalysis): string {
  // Try to extract from refined intent
  const refined = analysis.request.refined;
  if (refined.length < 80) {
    return refined;
  }

  // Take first sentence or truncate
  const firstSentence = refined.split(/[.!?]/)[0];
  if (firstSentence.length < 80) {
    return firstSentence;
  }

  return refined.slice(0, 77) + '...';
}

/**
 * Format a date string for display
 */
function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Format duration in milliseconds to human-readable string
 */
function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3600000) return `${(ms / 60000).toFixed(1)}m`;
  return `${(ms / 3600000).toFixed(1)}h`;
}

/**
 * Format phase name for display
 */
function formatPhaseName(phase: string): string {
  // Convert camelCase to Title Case
  return phase
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, str => str.toUpperCase())
    .trim();
}
