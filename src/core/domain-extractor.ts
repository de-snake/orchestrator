/**
 * Domain Extractor Module
 *
 * Two-phase tool resolution:
 *   Phase 1 (LLM): Extract domain terms from task intent
 *   Phase 2 (Code): Score domains against bundle rules → select bundles deterministically
 *
 * Works for ALL agent types — researchers and executors alike.
 */

import { runAgent } from './agent-runner.js';
import { parseOutput, type DomainAnalysisOutput } from './agent-formats.js';
import { domainExtractorPrompt } from './prompt-registry.js';
import {
  type ResearchTopic,
  type ToolBundle,
  type ToolBundleName,
  TOOL_REGISTRY,
  BASE_BUNDLE_NAMES,
  MCP_BUNDLE_NAMES,
} from '../constants/index.js';
import { createLogger } from './logger.js';

// ── Types ────────────────────────────────────────────────────────────

/**
 * Generic agent context for domain extraction.
 * Works for all agent types (researchers, executors, analysts, writers).
 */
export interface AgentContext {
  name: string;           // e.g., "scope" or "greenfield"
  description: string;    // From SpecializationConfig.description or ResearchTopic.description
  instructions?: string;  // From ResearchTopic.promptInstructions (optional for executors)
}

export interface ExtractedDomain {
  name: string;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

export interface ExtractedBundle {
  name: ToolBundleName;
  priority: number;
  reason: string;
}

export interface ExtractedBundles {
  domains: ExtractedDomain[];
  reasoning: string;
  bundles: ExtractedBundle[];
}

// Backward-compat aliases
/** @deprecated Use ExtractedBundle */
export type ExtractedSource = ExtractedBundle;
/** @deprecated Use ExtractedBundles */
export type ExtractedSources = ExtractedBundles & { sources: ExtractedBundle[] };

// ── Phase 2: Deterministic domain→bundle mapping ─────────────────────

/**
 * Map extracted domains to MCP bundles only.
 * Base bundles (files-read, files-write, web-read) are always included separately.
 * This function only selects dynamic MCP bundles (context7, codealive).
 */
export function resolveMcpBundles(
  domains: ExtractedDomain[],
): ToolBundle[] {
  const normalized = domains.map((d) => d.name.toLowerCase().replace(/[\s_]/g, '-'));

  return MCP_BUNDLE_NAMES
    .map((name) => TOOL_REGISTRY[name])
    .filter((bundle) => normalized.some((d) => bundle.domains.includes(d)));
}

/**
 * @deprecated Use resolveMcpBundles
 */
export function resolveBundlesFromDomains(
  domains: ExtractedDomain[],
): ToolBundle[] {
  return resolveMcpBundles(domains);
}

// ── Phase 1: LLM domain extraction ──────────────────────────────────

/**
 * Extract relevant domains from task intent using LLM (Phase 1 only).
 * Does NOT select bundles — that's done deterministically by resolveBundlesFromDomains().
 */
export async function extractDomainBundles(
  intent: string,
  context: AgentContext,
  sessionId?: string,
): Promise<ExtractedBundles> {
  const logger = createLogger({ sessionId, source: 'domain-extractor' });

  logger.info(`Extracting domains for: ${context.name}`, {
    intentLength: intent.length,
  });

  const topicForPrompt = {
    name: context.name,
    description: context.description,
    promptInstructions: context.instructions ?? '',
  };

  const prompt = domainExtractorPrompt({ intent, topic: topicForPrompt });

  const result = await runAgent('extractor', prompt, {
    sessionId,
    formatName: 'domain_analysis',
    boundsOverride: { tools: [], maxTurns: 1, skipPermissions: true },
  });

  const parsed = parseOutput<DomainAnalysisOutput>('domain_analysis', result.xml);

  // Phase 2: deterministic MCP bundle resolution
  const matchedBundles = resolveMcpBundles(parsed.domains);

  // Convert to ExtractedBundle format (priority = insertion order)
  const bundles: ExtractedBundle[] = matchedBundles.map((b, i) => ({
    name: b.name as ToolBundleName,
    priority: i + 1,
    reason: `Matched domain terms`,
  }));

  logger.info(`Domain extraction complete`, {
    domainCount: parsed.domains.length,
    bundleCount: bundles.length,
    domains: parsed.domains.map((d) => d.name),
    bundles: bundles.map((b) => b.name),
  });

  return {
    domains: parsed.domains,
    reasoning: parsed.reasoning,
    bundles,
  };
}

// ── Backward-compat wrapper ──────────────────────────────────────────

/**
 * @deprecated Use extractDomainBundles with AgentContext
 */
export async function extractDomainSources(
  intent: string,
  topic: ResearchTopic,
  availableSources: ToolBundle[],
  sessionId?: string,
): Promise<ExtractedBundles & { sources: ExtractedBundle[] }> {
  const result = await extractDomainBundles(
    intent,
    { name: topic.name, description: topic.description, instructions: topic.promptInstructions },
    sessionId,
  );
  return { ...result, sources: result.bundles };
}

// ── Utility functions ────────────────────────────────────────────────

/**
 * Get bundle definitions for extracted bundles
 */
export function getBundleDefinitionsForExtracted(extracted: ExtractedBundles): ToolBundle[] {
  return (extracted.bundles ?? [])
    .sort((a, b) => a.priority - b.priority)
    .map((s) => TOOL_REGISTRY[s.name])
    .filter((s): s is ToolBundle => s !== undefined);
}

/**
 * @deprecated Use getBundleDefinitionsForExtracted
 */
export function getSourceDefinitionsForExtracted(extracted: ExtractedBundles & { sources?: ExtractedBundle[] }): ToolBundle[] {
  const withBundles = { ...extracted, bundles: extracted.bundles ?? extracted.sources ?? [] };
  return getBundleDefinitionsForExtracted(withBundles);
}

/**
 * Build source documentation string for researcher prompt
 */
export function buildSourceDocumentation(sources: ToolBundle[]): string {
  return sources.map((src) => `### ${src.name}\n${src.documentation}`).join('\n\n');
}

/**
 * Get combined tool list for all bundles
 */
export function getCombinedTools(bundles: ToolBundle[]): string[] {
  const toolSet = new Set<string>();
  for (const bundle of bundles) {
    for (const tool of bundle.tools) {
      toolSet.add(tool);
    }
  }
  return Array.from(toolSet);
}

// ── resolveTools — single entry point for tool resolution ────────────

export interface ResolveToolsResult {
  tools: string[];
  bundles: ToolBundle[];
  extraction: ExtractedBundles | null;
}

/**
 * Unified tool resolution pipeline.
 *
 * Always includes base bundles (files-read, files-write, web-read).
 * Domain extraction only selects MCP bundles (context7, codealive).
 *
 * If extraction fails, falls back to base bundles only (no MCP tools).
 *
 * @param intent - The task intent/prompt
 * @param context - Agent context (name, description, optional instructions)
 * @param sessionId - Optional session ID for logging
 * @param options.overrideBundles - Skip extraction, use these bundle names directly (added to base)
 */
export async function resolveTools(
  intent: string,
  context: AgentContext,
  sessionId?: string,
  options?: {
    overrideBundles?: string[];
  },
): Promise<ResolveToolsResult> {
  const logger = createLogger({ sessionId, source: 'resolve-tools' });

  // Always include base bundles
  const baseBundles = BASE_BUNDLE_NAMES.map((n) => TOOL_REGISTRY[n]);

  // Override path: resolve named bundles directly, skip extraction
  if (options?.overrideBundles && options.overrideBundles.length > 0) {
    logger.info(`Using override bundles: ${options.overrideBundles.join(', ')}`);
    const mcpBundles = options.overrideBundles
      .map((name) => TOOL_REGISTRY[name])
      .filter((b): b is ToolBundle => b !== undefined);
    const allBundles = [...baseBundles, ...mcpBundles];
    return { tools: getCombinedTools(allBundles), bundles: allBundles, extraction: null };
  }

  // Normal path: Phase 1 (LLM) → Phase 2 (deterministic MCP selection) → combine with base
  try {
    const extraction = await extractDomainBundles(intent, context, sessionId);
    const mcpBundles = getBundleDefinitionsForExtracted(extraction);

    const allBundles = [...baseBundles, ...mcpBundles];
    const tools = getCombinedTools(allBundles);

    logger.info(`Resolved ${tools.length} tools from ${allBundles.length} bundles`, {
      bundles: allBundles.map((b) => b.name),
    });

    return { tools, bundles: allBundles, extraction };
  } catch (err) {
    logger.warn('Domain extraction failed, falling back to base bundles', { error: String(err) });
    return { tools: getCombinedTools(baseBundles), bundles: baseBundles, extraction: null };
  }
}
