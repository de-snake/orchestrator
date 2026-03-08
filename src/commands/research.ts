/**
 * /research command - Run research for a specific topic
 *
 * Two-layer research architecture:
 * - Topics: WHAT to research (overview, stack, features, architecture, pitfalls)
 * - Bundles: WHERE to research — selected deterministically from extracted domains
 *
 * Usage:
 *   orchestrator research --session <id> --topic <topic> [--sources <s1,s2>] [--depth <0-3>]
 */

import {
  loadStructuredArtifact,
  artifactExists,
  saveStructuredArtifact,
  getEffectiveIntent,
} from '../core/artifact.js';
import { runAgent, AgentError, mergeToolUsage, type ToolUsage } from '../core/agent-runner.js';
import { createCheckpoint } from '../core/checkpoint.js';
import { createLogger } from '../core/logger.js';
import { parseOutput, parsedToContext, type ResearchOutput } from '../core/agent-formats.js';
import { researchPrompt } from '../core/prompt-registry.js';
import {
  resolveTools,
  buildSourceDocumentation,
  type ExtractedBundles,
} from '../core/domain-extractor.js';
import {
  RESEARCH_TOPICS,
  TOOL_REGISTRY,
  listTopics,
  getTopic,
  checkBundleRequirements,
  type TopicName,
  type ToolBundleName,
  type ToolBundle,
  type ResearchTopic,
} from '../constants/index.js';
import { requireSessionArg } from './_shared.js';

// Backward-compat aliases used throughout this file
type SourceName = ToolBundleName;
type SourceDefinition = ToolBundle;

export const DEFAULT_DEPTH = 1;
export const MAX_RESEARCH_RETRIES = 2;

export interface ResearchWithToolUsage {
  research: ResearchOutput | null;
  /** Pre-formatted source block for briefing synthesis */
  formattedSource: string;
  toolUsage: ToolUsage;
  costUsd: number;
}

export interface TopicResearchResult extends ResearchWithToolUsage {
  topic: TopicName;
  sources: SourceName[];
  domainInfo: ExtractedBundles | null;
  requirementsMet: boolean;
}

/**
 * Wrap typed research output as a source block for briefing synthesis
 */
function formatResearchSource(name: string, research: ResearchOutput): string {
  const context = parsedToContext('researcher', research);
  return `<source name="${name}-research">\n${context}\n</source>`;
}

/**
 * Load research result from artifact (for resume)
 */
export async function loadResearchFromArtifact(
  sessionId: string,
  scopeName: string,
): Promise<ResearchWithToolUsage | null> {
  const artifactName = `${scopeName}-research`;
  if (!(await artifactExists(sessionId, artifactName))) {
    return null;
  }

  const envelope = await loadStructuredArtifact<ResearchOutput>(sessionId, artifactName);
  const research: ResearchOutput = envelope.data;

  return {
    research,
    formattedSource: formatResearchSource(scopeName, research),
    toolUsage: (envelope.toolUsage ?? {
      calls: [],
      deniedCalls: [],
      summary: { total: 0, byTool: {} },
    }) as ToolUsage,
    costUsd: envelope.costUsd ?? 0,
  };
}

/**
 * Build scope instructions from topic and sources for the new architecture
 */
function buildScopeInstructions(
  topic: ResearchTopic,
  sources: SourceDefinition[],
  depth: number,
): string {
  const sourceDocumentation = buildSourceDocumentation(sources);

  const reqLines: string[] = [];
  for (const source of sources) {
    for (const req of source.requirements) {
      const need = req.min * (depth + 1);
      reqLines.push(`- At least ${need} ${req.description} (${source.name})`);
    }
  }

  return `
## Research Topic: ${topic.name}
${topic.promptInstructions}

## Information Sources
Use the following sources to gather information:

${sourceDocumentation}

## Requirements (Depth ${depth})
You MUST meet these minimum requirements:
${reqLines.join('\n')}

Do not stop until you have thoroughly explored using the appropriate tools.
`;
}

/**
 * Format retry feedback for the new architecture
 */
function buildRetryFeedback(
  sources: SourceDefinition[],
  byTool: Record<string, number>,
  depth: number,
  attempt: number,
): string {
  const missing: string[] = [];
  const counts: string[] = [];

  for (const source of sources) {
    const check = checkBundleRequirements(byTool, source, depth);
    for (const [desc, { got, need }] of Object.entries(check.counts)) {
      counts.push(`${desc}: ${got}/${need}`);
      if (got < need) {
        missing.push(`${desc}: got ${got}, need ${need}`);
      }
    }
  }

  return `
## IMPORTANT: Previous attempt did not meet requirements

Attempt ${attempt} did not perform enough research. Missing:
${missing.map((m) => `- ${m}`).join('\n')}

Current progress: ${counts.join(', ')}

Please continue researching until you meet ALL requirements. Do not summarize early.
`;
}

/**
 * Check if all source requirements are met
 */
function checkAllSourceRequirements(
  sources: SourceDefinition[],
  byTool: Record<string, number>,
  depth: number,
): { passed: boolean; missing: string[] } {
  const allMissing: string[] = [];

  for (const source of sources) {
    const check = checkBundleRequirements(byTool, source, depth);
    allMissing.push(...check.missing);
  }

  return { passed: allMissing.length === 0, missing: allMissing };
}

/**
 * Run topic-based research with domain extraction
 *
 * Step 1: Domain extractor identifies domains → deterministic bundle selection
 * Step 2: Researcher executes research using those bundles
 */
export async function runTopicResearch(
  prompt: string,
  sessionId: string,
  topicName: TopicName,
  depth: number = DEFAULT_DEPTH,
  options?: {
    contextBriefing?: string;
    artifactPrefix?: string;
    overrideSources?: SourceName[];
  },
): Promise<TopicResearchResult> {
  const logger = createLogger({ sessionId, source: 'research' });
  const prefix = options?.artifactPrefix ?? '';
  const topic = RESEARCH_TOPICS[topicName];

  if (!topic) {
    throw new Error(`Unknown topic: ${topicName}`);
  }

  // Resolve tools via unified pipeline (2-phase: LLM domains → deterministic bundles)
  const resolved = await resolveTools(
    prompt,
    { name: topic.name, description: topic.description },
    sessionId,
    {
      overrideBundles: options?.overrideSources,
    },
  );

  const sources: SourceDefinition[] = resolved.bundles;
  const domainInfo: ExtractedBundles | null = resolved.extraction;
  const combinedTools = resolved.tools;

  // Build scope instructions with selected sources
  const scopeInstructions = buildScopeInstructions(topic, sources, depth);

  const basePrompt = researchPrompt({
    prompt,
    scopeInstructions,
    contextBriefing: options?.contextBriefing,
  });

  let totalToolUsage: ToolUsage = { calls: [], deniedCalls: [], summary: { total: 0, byTool: {} } };
  let totalCost = 0;

  await createCheckpoint(sessionId, 'context', `research_${topicName}_started`);

  // Step 2: Run researcher with retry loop
  for (let attempt = 0; attempt <= MAX_RESEARCH_RETRIES; attempt++) {
    logger.info(`Running ${topicName} research (attempt ${attempt + 1}, depth ${depth})`);

    let currentPrompt = basePrompt;
    if (attempt > 0) {
      currentPrompt = basePrompt + buildRetryFeedback(sources, totalToolUsage.summary.byTool, depth, attempt);
    }

    let result;
    try {
      result = await runAgent('researcher', currentPrompt, {
        sessionId,
        formatName: 'researcher',
        boundsOverride: {
          tools: combinedTools.length > 0 ? combinedTools : undefined,
        },
        bundleNames: sources.map((s) => s.name),
      });
    } catch (err) {
      if (err instanceof AgentError) {
        mergeToolUsage(totalToolUsage, err.toolUsage);
        totalCost += err.costUsd;
        logger.warn(`${topicName} research failed`, { error: err.message, attempt });
        continue;
      }
      throw err;
    }

    // Accumulate tool usage
    mergeToolUsage(totalToolUsage, result.toolUsage);
    totalCost += result.costUsd ?? 0;

    // Check requirements
    const check = checkAllSourceRequirements(sources, totalToolUsage.summary.byTool, depth);

    if (check.passed || attempt === MAX_RESEARCH_RETRIES) {
      if (check.passed) {
        logger.info(`${topicName} research requirements met`);
      } else {
        logger.warn('Max retries reached, returning partial results', { missing: check.missing });
      }

      const research = parseOutput<ResearchOutput>('researcher', result.xml);
      const artifactName = `${prefix}${topicName}-research`;

      await saveStructuredArtifact(sessionId, 'research', artifactName, 'researcher', research, {
        metadata: {
          topic: topicName,
          sources: sources.map((s) => s.name).join(','),
          domains: domainInfo?.domains.map((d) => d.name).join(',') ?? '',
        },
        toolUsage: totalToolUsage,
        costUsd: totalCost,
      });
      await createCheckpoint(sessionId, 'context', `research_${topicName}_ended`);

      return {
        topic: topicName,
        sources: sources.map((s) => s.name) as SourceName[],
        domainInfo,
        research,
        formattedSource: formatResearchSource(`${prefix}${topicName}`, research),
        toolUsage: totalToolUsage,
        costUsd: totalCost,
        requirementsMet: check.passed,
      };
    }

    logger.warn(`${topicName} research requirements not met`, { missing: check.missing, attempt });
  }

  throw new Error(`${topicName} research failed: exhausted all ${MAX_RESEARCH_RETRIES + 1} attempts`);
}

export async function execute(args: string[]): Promise<void> {
  const sessionId = requireSessionArg(args, `orchestrator research --session <id> --topic <topic> [--sources <s1,s2>] [--depth <0-3>]`);

  // Parse --depth argument (optional)
  const depthIndex = args.indexOf('--depth');
  const depth = depthIndex !== -1 && args[depthIndex + 1] ? parseInt(args[depthIndex + 1], 10) : DEFAULT_DEPTH;

  // Parse --topic argument
  const topicIndex = args.indexOf('--topic');
  if (topicIndex === -1 || !args[topicIndex + 1]) {
    console.error('Error: --topic required');
    console.error(`Usage: orchestrator research --session <id> --topic <topic> [--sources <s1,s2>] [--depth <0-3>]`);
    console.error(`Available topics: ${listTopics().join(', ')}`);
    process.exit(1);
  }

  const topicName = args[topicIndex + 1] as TopicName;

  // Validate topic
  const topic = getTopic(topicName);
  if (!topic) {
    console.error(`Error: Unknown topic "${topicName}"`);
    console.error(`Available topics: ${listTopics().join(', ')}`);
    process.exit(1);
  }

  // Parse optional --sources override
  const sourcesIndex = args.indexOf('--sources');
  let overrideSources: SourceName[] | undefined;
  if (sourcesIndex !== -1 && args[sourcesIndex + 1]) {
    overrideSources = args[sourcesIndex + 1].split(',') as SourceName[];
    // Validate sources
    for (const s of overrideSources) {
      if (!TOOL_REGISTRY[s]) {
        console.error(`Error: Unknown source "${s}"`);
        console.error(`Available sources: ${Object.keys(TOOL_REGISTRY).join(', ')}`);
        process.exit(1);
      }
    }
  }

  try {
    const prompt = await getEffectiveIntent(sessionId);

    console.log(`\n=== Topic Research (${topicName}, depth: ${depth}) ===\n`);
    console.log(`Topic: ${topic.description}`);
    if (overrideSources) {
      console.log(`Override sources: ${overrideSources.join(', ')}`);
    }

    console.log(`\nRunning ${topicName} research...`);
    const result = await runTopicResearch(prompt, sessionId, topicName, depth, { overrideSources });

    console.log('\n=== Research Complete ===\n');
    console.log(`Saved: ${topicName}-research`);
    console.log(`Sources used: ${result.sources.join(', ')}`);
    if (result.domainInfo) {
      console.log(`Domains identified: ${result.domainInfo.domains.map((d) => d.name).join(', ')}`);
    }
    console.log(`Findings: ${result.research?.findings.length ?? 0}`);

    const toolBreakdown = Object.entries(result.toolUsage.summary.byTool)
      .map(([tool, count]) => `${tool}:${count}`)
      .join(', ');

    console.log(`Tool calls: ${result.toolUsage.summary.total} [${toolBreakdown}]`);
    console.log(`Requirements met: ${result.requirementsMet ? 'Yes' : 'No (partial)'}`);
    console.log(`Cost: $${result.costUsd.toFixed(4)}`);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
}
