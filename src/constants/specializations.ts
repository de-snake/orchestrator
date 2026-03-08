/**
 * Specialization Taxonomy — single flat registry, alias table,
 * fuzzy matching, and 4-step resolution pipeline.
 *
 * 28 canonical specializations across 4 agent types:
 * - researcher (4): scope, architecture, stack, pitfalls
 * - coder (4): refactor, greenfield, testing, integration
 * - analyst (16): clarification, plan-evaluator, quality-gate, requirements-distiller, shape-generator, distinctness-evaluator, fit-checker, shape-selector, shape-detailer, breadboarder, slicer, big-picture-synthesizer, per-slice-planner, usability-evaluator, goal-verifier, shaping-importer
 * - writer (4): distiller, briefing, synthesis, documenter
 *
 * Tools are determined dynamically via resolveTools() — not stored here.
 *
 * DEPRECATED (commented out):
 * - plan-generator: Replaced by per-slice-planner in V5 (JIT planning instead of monolithic atomize)
 */

import { globalLogger } from '../core/logger.js';
import { TOOL_REGISTRY } from './tool-registry.js';

// ── Config interface ────────────────────────────────────────────────

export interface SpecializationPromptParams {
  task: string;
  acceptanceCriteria: string[];
  prerequisiteOutputs?: string[];
}

export interface SpecializationConfig {
  /** Human-readable description for the specialization catalog */
  description: string;
  /** Agent implementation to use — loads agents/{agentName}.md + AGENT_CONFIGS */
  agentName: string;
  /** Output format name for parseOutput() */
  formatName: string;
  /** Maximum conversation turns */
  maxTurns: number;
  /** Whether to skip interactive permission prompts */
  skipPermissions: boolean;
  /** Optional model override (opus, sonnet, haiku) — overrides agent base model */
  model?: string;
  /** Optional prompt builder for specialization-specific preamble */
  prompt?: (params: SpecializationPromptParams) => string;
  /** Alias names that resolve to this specialization */
  aliases: string[];
}

// ── Flat specialization registry ────────────────────────────────────

export const SPECIALIZATION_REGISTRY: Record<string, SpecializationConfig> = {
  // ── Researcher specializations ──
  scope: {
    description: 'Local codebase analyst. Finds answers by reading files and searching patterns.',
    agentName: 'researcher', formatName: 'researcher',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['internal', 'codebase', 'local', 'codealive', 'features'],
  },
  architecture: {
    description: 'System design researcher. Analyzes architectural patterns against best practices.',
    agentName: 'researcher', formatName: 'researcher',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['design', 'system-design', 'patterns', 'arch', 'structure'],
  },
  stack: {
    description: 'Technology evaluator. Assesses libraries and frameworks using documentation.',
    agentName: 'researcher', formatName: 'researcher',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['tech', 'technology', 'libraries', 'context7', 'frameworks'],
  },
  pitfalls: {
    description: 'Risk analyst. Identifies pitfalls and edge cases using external sources.',
    agentName: 'researcher', formatName: 'researcher',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['risks', 'security', 'mistakes', 'external', 'gotchas'],
  },

  // ── Coder specializations ──
  refactor: {
    description: 'Refactoring specialist. Restructures existing code preserving behavior.',
    agentName: 'coder', formatName: 'coder',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['restructure', 'cleanup', 'coder', 'improve', 'reorganize'],
  },
  greenfield: {
    description: 'Implementation specialist. Builds new functionality following project conventions.',
    agentName: 'coder', formatName: 'coder',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['new', 'scaffold', 'implement', 'build', 'create'],
  },
  testing: {
    description: 'Test engineer. Writes thorough tests for happy paths, edge cases, and errors.',
    agentName: 'coder', formatName: 'coder',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: false,
    aliases: ['test', 'tests', 'unit-test', 'test-coverage', 'qa'],
  },
  integration: {
    description: 'Integration specialist. Connects components and verifies interface contracts.',
    agentName: 'coder', formatName: 'coder',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['connect', 'wiring', 'glue', 'compose', 'wire'],
  },

  // ── Analyst specializations ──
  clarification: {
    description: 'Generates clarifying questions to refine ambiguous prompts.',
    agentName: 'analyst', formatName: 'clarification',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['questions', 'question-gen', 'clarify', 'ask', 'inquire'],
  },
  // DEPRECATED: Replaced by per-slice-planner in V5 (JIT planning instead of monolithic atomize)
  // 'plan-generator': {
  //   description: 'Decomposes intent into parallel execution waves with dependency ordering.',
  //   agentName: 'analyst', formatName: 'planner',
  //   model: 'opus',
  //   maxTurns: 20, skipPermissions: true,
  //   aliases: ['atomize', 'decompose', 'planner'],
  // },
  'plan-evaluator': {
    description: 'Evaluates execution plan quality against coverage, granularity, and dependency criteria.',
    agentName: 'analyst', formatName: 'analyst',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['evaluate', 'plan-eval', 'assess-plan', 'review-plan', 'plan-quality'],
  },
  'quality-gate': {
    description: 'Evaluates wave outputs against acceptance criteria.',
    agentName: 'analyst', formatName: 'analyst',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['gate', 'quality', 'check-quality', 'verify', 'acceptance'],
  },

  // ── Shaping specializations ──
  'requirements-distiller': {
    description: 'Distills numbered requirements from intent and research briefing.',
    agentName: 'analyst', formatName: 'requirements',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['req-distiller', 'requirements', 'reqs', 'distill-reqs', 'extract-requirements'],
  },
  'shape-generator': {
    description: 'Generates 2-3 structurally distinct solution shapes from requirements and research.',
    agentName: 'analyst', formatName: 'shapes',
    model: 'opus',
    maxTurns: 100, skipPermissions: true,
    aliases: ['shaper', 'shape-gen', 'generate-shapes', 'shapes', 'options'],
  },
  'distinctness-evaluator': {
    description: 'Evaluates structural distinctness between solution shapes.',
    agentName: 'analyst', formatName: 'analyst',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['distinctness', 'shape-eval', 'compare-shapes', 'diversity', 'check-distinctness'],
  },
  'fit-checker': {
    description: 'Evaluates shapes against requirements with evidence-first binary verdicts. Critical stance.',
    agentName: 'analyst', formatName: 'fit_check_matrix',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['fit-check', 'fit', 'check-fit', 'validate-shapes', 'requirements-check'],
  },
  'shape-selector': {
    description: 'Selects best shape from fit check results. Flags unknown mechanisms for spike resolution.',
    agentName: 'analyst', formatName: 'selected_shape',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['selector', 'shape-select', 'choose-shape', 'pick-shape', 'select'],
  },
  'shape-detailer': {
    description: 'Elaborates selected shape into detailed parts with confidence markers, shared resource map, inherited context, and validation gates.',
    agentName: 'analyst', formatName: 'detailed_shape',
    model: 'opus',
    maxTurns: 100, skipPermissions: true,
    aliases: ['detailer', 'detail-shape', 'elaborate', 'expand-shape', 'detail'],
  },
  'breadboarder': {
    description: 'Maps detailed shape parts into interface and implementation affordances per module boundary with wiring diagram.',
    agentName: 'analyst', formatName: 'breadboard',
    model: 'opus',
    maxTurns: 100, skipPermissions: true,
    aliases: ['breadboard', 'board', 'affordances', 'wire', 'map-affordances'],
  },
  'slicer': {
    description: 'Breaks a breadboard into vertical implementation slices with verification commands. Each slice is a testable increment.',
    agentName: 'analyst', formatName: 'slices',
    model: 'opus',
    maxTurns: 100, skipPermissions: true,
    aliases: ['slice', 'slice-breadboard', 'slices', 'vertical-slices', 'increments'],
  },
  'big-picture-synthesizer': {
    description: 'Synthesizes all shaping artifacts (requirements, fit check, shape, breadboard, slices) into a single-page architectural overview.',
    agentName: 'analyst', formatName: 'big_picture',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['big-picture', 'synthesize-shape', 'overview', 'summary', 'architecture-overview'],
  },
  'per-slice-planner': {
    description: 'JIT planner that decomposes one vertical slice into plan items with prerequisites. Informed by big picture context and prior slice outputs.',
    agentName: 'analyst', formatName: 'planner',
    model: 'opus',
    maxTurns: 100, skipPermissions: true,
    aliases: ['slice-planner', 'jit-planner', 'planner', 'plan-slice', 'slice-plan'],
  },
  'usability-evaluator': {
    description: 'Assesses output complexity and generates usage documentation for complex outputs. Evaluates whether output is intuitive or needs walkthrough.',
    agentName: 'analyst', formatName: 'usability',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['usability', 'usability-gate', 'ux', 'ease-of-use', 'complexity'],
  },
  'goal-verifier': {
    description: 'Verifies implementation against requirements using goal-backward methodology. Checks what must be TRUE and cites evidence from the codebase.',
    agentName: 'analyst', formatName: 'verification',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['verify-goals', 'requirement-verifier', 'goal-check', 'verify-requirements', 'traceability'],
  },
  'shaping-importer': {
    description: 'Parses human-authored shaping markdown into structured orchestrator artifact formats. One-time import operation.',
    agentName: 'analyst', formatName: 'requirements',
    model: 'sonnet',
    maxTurns: 20, skipPermissions: true,
    aliases: ['importer', 'import-shaping', 'parse-shaping', 'markdown-parser'],
  },

  // ── Writer specializations ──
  distiller: {
    description: 'Refines prompts and extracts structured intent from Q&A clarifications.',
    agentName: 'writer', formatName: 'refinement',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['refine', 'refinement', 'intent', 'prompt-refiner', 'clarify-intent'],
  },
  briefing: {
    description: 'Synthesizes research findings into coherent briefing documents.',
    agentName: 'writer', formatName: 'writer',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['brief', 'research-synthesis', 'research-brief', 'summarize-research', 'context-brief'],
  },
  synthesis: {
    description: 'Assembles final deliverable from execution outputs.',
    agentName: 'writer', formatName: 'writer',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['synthesize', 'final-synthesis', 'assemble', 'combine', 'deliverable'],
  },
  documenter: {
    description: 'Generates project-level documentation (README, ARCHITECTURE, STATUS) from session analysis and execution outputs.',
    agentName: 'writer', formatName: 'project_docs',
    model: 'sonnet',
    maxTurns: 100, skipPermissions: true,
    aliases: ['project-docs', 'doc-gen', 'document', 'project-documentation'],
  },
};

/**
 * Inject prompt builders into specialization configs.
 * Called by prompt-registry.ts to break the circular dependency
 * (specializations.ts ↔ prompt-registry.ts).
 */
export function setSpecializationPrompts(prompts: Record<string, (params: SpecializationPromptParams) => string>): void {
  for (const [canonical, builder] of Object.entries(prompts)) {
    if (SPECIALIZATION_REGISTRY[canonical]) {
      SPECIALIZATION_REGISTRY[canonical].prompt = builder;
    }
  }
}

// ── Derived helpers ─────────────────────────────────────────────────

/** All canonical specialization names */
export const ALL_CANONICAL = Object.keys(SPECIALIZATION_REGISTRY);

/** Alias lookup — derived from inline aliases on each config entry */
export const SPECIALIZATION_ALIASES: Record<string, string> = Object.fromEntries(
  Object.entries(SPECIALIZATION_REGISTRY).flatMap(([canonical, config]) =>
    config.aliases.map((alias) => [alias, canonical])
  )
);

/** Agent group labels for catalog display */
const AGENT_GROUPS: Array<[string, string]> = [
  ['Research', 'researcher'],
  ['Execution', 'coder'],
  ['Analyst', 'analyst'],
  ['Writer', 'writer'],
];

/** Get all specializations for a given agent name */
export function getSpecsByAgent(agentName: string): [string, SpecializationConfig][] {
  return Object.entries(SPECIALIZATION_REGISTRY).filter(([, s]) => s.agentName === agentName);
}

// ── Legacy re-exports (backward compat) ─────────────────────────────

/** @deprecated Use ALL_CANONICAL */
export const RESEARCHER_SPECIALIZATIONS = ['scope', 'architecture', 'stack', 'pitfalls'] as const;
/** @deprecated Use ALL_CANONICAL */
export const EXECUTOR_SPECIALIZATIONS = ['refactor', 'greenfield', 'testing', 'integration'] as const;
/** @deprecated Use SPECIALIZATION_REGISTRY */
export type ResearcherType = (typeof RESEARCHER_SPECIALIZATIONS)[number];
/** @deprecated Use SPECIALIZATION_REGISTRY */
export type ExecutorType = (typeof EXECUTOR_SPECIALIZATIONS)[number];

// ── Damerau-Levenshtein (inline, no dependencies) ───────────────────

export function damerauLevenshtein(a: string, b: string): number {
  const la = a.length,
    lb = b.length;
  const d: number[][] = Array.from({ length: la + 1 }, () => Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) d[i][0] = i;
  for (let j = 0; j <= lb; j++) d[0][j] = j;
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1, // deletion
        d[i][j - 1] + 1, // insertion
        d[i - 1][j - 1] + cost // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + cost); // transposition
      }
    }
  }
  return d[la][lb];
}

// ── Resolution pipeline ─────────────────────────────────────────────

export interface ResolvedSpecialization {
  canonical: string;
  config: SpecializationConfig;
  wasDefault: boolean;
  method: 'exact' | 'alias' | 'levenshtein' | 'default';
}

export function resolveSpecialization(raw: string): ResolvedSpecialization {
  const logger = globalLogger('specialization');

  // Input sanitization
  const normalized = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');

  // Step 1: Exact match against all canonical names
  if (SPECIALIZATION_REGISTRY[normalized]) {
    return {
      canonical: normalized,
      config: SPECIALIZATION_REGISTRY[normalized],
      wasDefault: false,
      method: 'exact',
    };
  }

  // Step 2: Alias lookup
  const aliased = SPECIALIZATION_ALIASES[normalized];
  if (aliased) {
    logger.info(`Specialization alias resolved: "${raw}" → "${aliased}"`);
    return {
      canonical: aliased,
      config: SPECIALIZATION_REGISTRY[aliased],
      wasDefault: false,
      method: 'alias',
    };
  }

  // Step 3: Levenshtein distance <= 2 against all canonical names
  let bestMatch = '';
  let bestDist = Infinity;
  for (const canonical of ALL_CANONICAL) {
    const dist = damerauLevenshtein(normalized, canonical);
    if (dist < bestDist) {
      bestDist = dist;
      bestMatch = canonical;
    }
  }
  if (bestDist <= 2) {
    logger.warn(`Specialization fuzzy-matched: "${raw}" → "${bestMatch}" (distance=${bestDist})`);
    return {
      canonical: bestMatch,
      config: SPECIALIZATION_REGISTRY[bestMatch],
      wasDefault: false,
      method: 'levenshtein',
    };
  }

  // Step 4: Loud default to 'scope' with WARN
  logger.warn(
    `Unknown specialization "${raw}" — defaulting to "scope". Add to SPECIALIZATION_ALIASES if intentional.`
  );
  return {
    canonical: 'scope',
    config: SPECIALIZATION_REGISTRY.scope,
    wasDefault: true,
    method: 'default',
  };
}

// ── Specialization catalog (for plan generator prompt) ───────────────

function formatSpecEntry(key: string, config: SpecializationConfig): string {
  return `### ${key}
${config.description}
- Max turns: ${config.maxTurns}`;
}

/**
 * Build a formatted catalog of all specializations and tool bundles
 * for inclusion in the plan generator prompt.
 */
export function buildSpecializationCatalog(): string {
  const sections: string[] = [];

  for (const [groupLabel, agentName] of AGENT_GROUPS) {
    sections.push(`\n## ${groupLabel} Specializations\n`);
    for (const [key, config] of getSpecsByAgent(agentName)) {
      sections.push(formatSpecEntry(key, config));
    }
  }

  // Tool bundles — only show MCP bundles since base tools are always available
  sections.push('\n## Available Tool Bundles');
  sections.push('All agents get base tools (Read, Write, Edit, Bash, Grep, Glob, WebSearch, WebFetch). MCP tools are selected dynamically:');
  for (const [name, bundle] of Object.entries(TOOL_REGISTRY)) {
    if (name === 'files-read' || name === 'files-write' || name === 'web-read') continue;
    sections.push(`- ${name}: ${bundle.description.split('.')[0]}.`);
  }

  return sections.join('\n');
}
