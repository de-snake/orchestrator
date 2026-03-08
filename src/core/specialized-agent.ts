/**
 * Specialized Agent — resolve-specialization → resolve-tools → runAgent
 *
 * Two levels of abstraction:
 *   resolveSpecializedAgent()  — resolution only (for callers that customize prompt)
 *   runSpecializedAgent()      — full resolve + run (for simple call sites)
 */

import { runAgent, type AgentResult, type AgentBounds } from './agent-runner.js';
import {
  resolveSpecialization,
  type ResolvedSpecialization,
} from '../constants/specializations.js';
import { resolveTools, type ResolveToolsResult } from './domain-extractor.js';
import type { ToolBundle } from '../constants/index.js';

// ── Level 1: Resolution only ─────────────────────────────────────────

export interface ResolvedAgent {
  resolved: ResolvedSpecialization;
  tools: string[];
  bundles: ToolBundle[];
}

/**
 * Resolve specialization and tools without running the agent.
 * Use when the caller needs to customize the prompt or agent call after resolution.
 */
export async function resolveSpecializedAgent(
  specializationName: string,
  intentText: string,
  sessionId?: string,
): Promise<ResolvedAgent> {
  const resolved = resolveSpecialization(specializationName);
  // Truncate intent for domain extraction (only needs keywords, not full prompt).
  // Truncate at line boundary to avoid confusing haiku with mid-sentence cutoffs.
  const intentForExtraction = truncateAtLine(intentText, 2000);
  const { tools, bundles } = await resolveTools(intentForExtraction, {
    name: resolved.canonical,
    description: resolved.config.description,
  }, sessionId);

  return { resolved, tools, bundles };
}

// ── Level 2: Full resolve + run ──────────────────────────────────────

/**
 * Resolve specialization + tools, then run the agent.
 * Suitable for call sites that don't need to customize the prompt after resolution.
 */
export async function runSpecializedAgent(
  specializationName: string,
  prompt: string,
  options?: { sessionId?: string; intentForDomainExtraction?: string },
): Promise<{ result: AgentResult; resolved: ResolvedSpecialization }> {
  const intentText = options?.intentForDomainExtraction ?? prompt;
  const { resolved, tools, bundles } = await resolveSpecializedAgent(
    specializationName,
    intentText,
    options?.sessionId,
  );
  const { config } = resolved;

  const boundsOverride: Partial<AgentBounds> = {
    tools,
    maxTurns: config.maxTurns,
    skipPermissions: config.skipPermissions,
  };
  if (config.model) {
    boundsOverride.model = config.model;
  }

  const result = await runAgent(config.agentName, prompt, {
    sessionId: options?.sessionId,
    formatName: config.formatName,
    boundsOverride,
    bundleNames: bundles.map(b => b.name),
  });

  return { result, resolved };
}

// ── Helpers ───────────────────────────────────────────────────────────

/** Truncate text at a newline boundary to avoid mid-sentence cutoffs. */
function truncateAtLine(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const cut = text.lastIndexOf('\n', maxLen);
  return cut > 0 ? text.slice(0, cut) : text.slice(0, maxLen);
}
