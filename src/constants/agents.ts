/**
 * Agent configuration
 *
 * Defines tool bounds, model, timeout, and permissions for each agent type.
 * Replaces the JSON-based agents/tools.json with type-safe TypeScript.
 */

export interface AgentBounds {
  /** Allowed tools (null = all tools, [] = no tools) */
  tools: string[] | null;
  /** Model to use (opus, sonnet, haiku) — only for internal agents (formatter, extractor) */
  model?: string;
  /** Maximum conversation turns */
  maxTurns?: number;
  /** Timeout in milliseconds */
  timeout?: number;
  /** Skip permission prompts */
  skipPermissions?: boolean;
}

/**
 * Agent configurations
 *
 * Each agent has:
 * - tools: which Claude tools it can use (null = all, [] = none)
 * - maxTurns: maximum conversation turns
 * - timeout: timeout in milliseconds
 * - skipPermissions: whether to skip interactive permission prompts
 *
 * Note: Models are defined in specializations (specializations.ts), not here.
 * Only internal agents (formatter, extractor) specify models directly.
 */
export const AGENT_CONFIGS: Record<string, AgentBounds> = {
  analyst: {
    tools: null, // tools set per-call via resolveTools()
    maxTurns: 100,
    skipPermissions: true,
    timeout: 1800000, // 30 minutes
  },

  writer: {
    tools: null, // tools set per-call via resolveTools()
    maxTurns: 100,
    skipPermissions: true,
    timeout: 1800000,
  },

  formatter: {
    tools: null, // all tools
    model: 'haiku', // Internal agent for format recovery
    maxTurns: 10,
    skipPermissions: true,
    timeout: 1800000,
  },

  researcher: {
    tools: null, // tools always set per-call via resolveTools()
    maxTurns: 100,
    timeout: 1800000,
    skipPermissions: true,
  },

  coder: {
    tools: null, // tools always set per-call via resolveTools()
    maxTurns: 100,
    timeout: 1800000,
    skipPermissions: true,
  },

  extractor: {
    tools: [], // no tools - pure text processing
    model: 'haiku', // Internal agent for domain extraction
    maxTurns: 1,
    skipPermissions: true,
    timeout: 60000, // 1 minute
  },
};

/**
 * Get agent bounds by name
 * Returns default bounds if agent not found
 */
export function getAgentBounds(agentName: string): AgentBounds {
  return AGENT_CONFIGS[agentName] ?? { tools: null };
}

/**
 * Merge base bounds with per-call overrides
 */
export function mergeAgentBounds(base: AgentBounds, override?: Partial<AgentBounds>): AgentBounds {
  if (!override) return base;
  return {
    tools: override.tools !== undefined ? override.tools : base.tools,
    model: override.model !== undefined ? override.model : base.model,
    maxTurns: override.maxTurns !== undefined ? override.maxTurns : base.maxTurns,
    timeout: override.timeout !== undefined ? override.timeout : base.timeout,
    skipPermissions: override.skipPermissions !== undefined ? override.skipPermissions : base.skipPermissions,
  };
}
