/**
 * Tool Bundle Registry
 *
 * Tool bundles define HOW agents access information. Each bundle specifies:
 * - tools: What tools can be used to access this bundle
 * - description: For domain extractor - when to select this bundle
 * - documentation: For researcher - how to use this bundle effectively
 * - requirements: Minimum tool usage to verify thorough research
 *
 * Previously named "sources" — renamed to reflect that tool bundles
 * apply to ALL agents (researchers + executors), not just research.
 */

export interface ToolRequirement {
  /** Regex pattern to match tool names (e.g., "Read", "mcp__codealive__.*") */
  pattern: string;
  /** Base minimum count (multiplied by depth+1) */
  min: number;
  /** Human-readable description for feedback */
  description: string;
}

export interface ToolBundle {
  name: string;
  /** Tool patterns (regex-friendly for matching) */
  tools: string[];
  /** For domain extractor: when to use this bundle */
  description: string;
  /** For agents: how to use this bundle effectively */
  documentation: string;
  /** Minimum tool usage requirements */
  requirements: ToolRequirement[];
  /** Domain terms that trigger this bundle. If any extracted domain matches, bundle is included. */
  domains: string[];
}

/** Bundles always included for every agent — basic tools */
export const BASE_BUNDLE_NAMES = ['files-read', 'files-write', 'web-read'] as const;

/** Bundles selected dynamically based on task domains — MCP tools */
export const MCP_BUNDLE_NAMES = ['context7-read', 'codealive-read'] as const;

/** @deprecated Use ToolBundle */
export type SourceDefinition = ToolBundle;

export const TOOL_REGISTRY: Record<string, ToolBundle> = {
  'files-read': {
    name: 'files-read',
    tools: ['Read', 'Grep', 'Glob', 'LS'],
    description:
      'Local project files (read-only). Use when: researching existing implementations, finding patterns in current project, understanding project-specific constraints.',
    documentation: `Used for: examining existing code, finding patterns, understanding project structure.
- Read: examine file contents in depth
- Grep: search for patterns across files
- Glob: find files matching patterns
- LS: list directory contents

Focus on: implementation patterns, dependencies, existing code structure.
Cite exact file paths and line numbers for every finding.`,
    requirements: [
      { pattern: 'Read', min: 3, description: 'file reads' },
      { pattern: 'Grep|Glob', min: 2, description: 'code searches' },
    ],
    domains: [],
  },

  'files-write': {
    name: 'files-write',
    tools: ['Edit', 'Write', 'Bash'],
    description:
      'File mutation and command execution. Use when: implementing features, refactoring code, running builds or tests.',
    documentation: `Used for: editing files, writing new files, running commands.
- Edit: modify existing file contents
- Write: create new files
- Bash: execute shell commands (build, test, run scripts)`,
    requirements: [],
    domains: ['implement', 'refactor', 'build', 'create', 'develop'],
  },

  'web-read': {
    name: 'web-read',
    tools: ['WebSearch', 'WebFetch'],
    description:
      'External web resources. Use when: researching best practices, finding tutorials, accessing official docs, exploring community patterns.',
    documentation: `Used for: discovering external resources, reading documentation, finding best practices.
- WebSearch: discover relevant resources
- WebFetch: read specific pages in depth

Prefer official documentation and reputable sources.
Always cite sources with URLs.`,
    requirements: [
      { pattern: 'WebSearch', min: 1, description: 'web searches' },
      { pattern: 'WebFetch', min: 2, description: 'page fetches' },
    ],
    domains: [],
  },

  'context7-read': {
    name: 'context7-read',
    tools: ['mcp__context7__resolve-library-id', 'mcp__context7__query-docs'],
    description:
      'Library documentation lookup. Use when: researching library APIs, finding framework usage patterns, checking library features.',
    documentation: `Used for: looking up library documentation, API references, framework guides.
- resolve-library-id: find the library ID first (REQUIRED before query-docs)
- query-docs: query documentation with specific questions

Works well for: React, Next.js, TypeScript, and popular libraries.
Always resolve library ID before querying docs.`,
    requirements: [{ pattern: 'mcp__context7__.*', min: 2, description: 'Context7 queries' }],
    domains: ['react', 'nextjs', 'vue', 'angular', 'svelte',
              'express', 'fastify', 'hono', 'nestjs',
              'typescript', 'zod', 'prisma', 'drizzle',
              'vitest', 'jest', 'playwright', 'tailwind',
              'library', 'framework', 'sdk'],
  },

  'codealive-read': {
    name: 'codealive-read',
    tools: [
      'mcp__codealive_gearbox__codebase_search',
      'mcp__codealive_gearbox__codebase_consultant',
      'mcp__codealive_gearbox__get_data_sources',
    ],
    description:
      'Semantic code search for indexed codebases. Use when: prompt mentions Gearbox protocol, credit accounts, leverage, or other indexed projects.',
    documentation: `Used for: semantic code search in indexed repositories, architectural questions about indexed codebases.
- get_data_sources: check what repositories are indexed (call first)
- codebase_search: find code patterns semantically
- codebase_consultant: ask architectural questions

Indexed codebases include: Gearbox protocol.
Always check get_data_sources first to confirm what's available.`,
    requirements: [{ pattern: 'mcp__codealive_gearbox__.*', min: 2, description: 'CodeAlive queries' }],
    domains: ['gearbox', 'gearbox-protocol',
              'credit-account', 'credit-manager', 'creditfacade'],
  },
};

/** Deprecated bundle name aliases — maps old names to new names */
const BUNDLE_ALIASES: Record<string, string> = {
  context7: 'context7-read',
  codealive: 'codealive-read',
  'codealive-gearbox': 'codealive-read',
};

/** @deprecated Use TOOL_REGISTRY */
export const SOURCES_REGISTRY = TOOL_REGISTRY;

export type ToolBundleName = keyof typeof TOOL_REGISTRY;

/** @deprecated Use ToolBundleName */
export type SourceName = ToolBundleName;

/**
 * Get all bundle names
 */
export function listBundles(): ToolBundleName[] {
  return Object.keys(TOOL_REGISTRY) as ToolBundleName[];
}

/** @deprecated Use listBundles */
export function listSources(): ToolBundleName[] {
  return listBundles();
}

/**
 * Get a bundle by name (supports deprecated aliases)
 */
export function getBundle(name: string): ToolBundle | undefined {
  return TOOL_REGISTRY[name] ?? TOOL_REGISTRY[BUNDLE_ALIASES[name]];
}

/** @deprecated Use getBundle */
export function getSource(name: string): ToolBundle | undefined {
  return getBundle(name);
}

/**
 * Get available bundles based on MCP availability.
 * BASE bundles are always available; MCP bundles require their server to be present.
 *
 * @param availableMcps - List of available MCP server names (e.g., ['context7', 'codealive-gearbox'])
 * @returns List of bundle names that can be used
 */
export function getAvailableBundles(availableMcps: string[]): ToolBundleName[] {
  const MCP_REQUIREMENTS: Record<string, string> = {
    'context7-read': 'context7',
    'codealive-read': 'codealive-gearbox',
  };

  const base: ToolBundleName[] = [...BASE_BUNDLE_NAMES] as ToolBundleName[];
  const mcp = (MCP_BUNDLE_NAMES as readonly string[]).filter((name) => {
    const requiredMcp = MCP_REQUIREMENTS[name];
    return requiredMcp ? availableMcps.includes(requiredMcp) : false;
  }) as ToolBundleName[];

  return [...base, ...mcp];
}

/** @deprecated Use getAvailableBundles */
export function getAvailableSources(availableMcps: string[]): ToolBundleName[] {
  return getAvailableBundles(availableMcps);
}

/**
 * Get bundle definitions for a list of bundle names
 */
export function getBundleDefinitions(names: ToolBundleName[]): ToolBundle[] {
  return names.map((name) => TOOL_REGISTRY[name]).filter((s): s is ToolBundle => s !== undefined);
}

/** @deprecated Use getBundleDefinitions */
export function getSourceDefinitions(names: ToolBundleName[]): ToolBundle[] {
  return getBundleDefinitions(names);
}

/**
 * Count tools matching a pattern in a tool usage record
 */
export function countMatchingTools(byTool: Record<string, number>, pattern: string): number {
  const regex = new RegExp(`^(${pattern})$`);
  return Object.entries(byTool)
    .filter(([tool]) => regex.test(tool))
    .reduce((sum, [, count]) => sum + count, 0);
}

/**
 * Check if tool usage meets bundle requirements for given depth
 */
export function checkBundleRequirements(
  byTool: Record<string, number>,
  bundle: ToolBundle,
  depth: number
): { passed: boolean; missing: string[]; counts: Record<string, { got: number; need: number }> } {
  const missing: string[] = [];
  const counts: Record<string, { got: number; need: number }> = {};

  for (const req of bundle.requirements) {
    const got = countMatchingTools(byTool, req.pattern);
    const need = req.min * (depth + 1);

    counts[req.description] = { got, need };

    if (got < need) {
      missing.push(`${req.description}: got ${got}, need ${need}`);
    }
  }

  return { passed: missing.length === 0, missing, counts };
}

/** @deprecated Use checkBundleRequirements */
export function checkSourceRequirements(
  byTool: Record<string, number>,
  source: ToolBundle,
  depth: number
): { passed: boolean; missing: string[]; counts: Record<string, { got: number; need: number }> } {
  return checkBundleRequirements(byTool, source, depth);
}
