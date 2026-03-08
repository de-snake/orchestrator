/**
 * Tests for domain-extractor.ts - Domain Extraction Module
 */

import { describe, it, expect } from 'vitest';
import {
  getBundleDefinitionsForExtracted,
  getSourceDefinitionsForExtracted,
  buildSourceDocumentation,
  getCombinedTools,
  resolveMcpBundles,
  type ExtractedBundles,
  type ExtractedDomain,
  type AgentContext,
} from './domain-extractor.js';
import { TOOL_REGISTRY, BASE_BUNDLE_NAMES, MCP_BUNDLE_NAMES, type ToolBundle } from '../constants/index.js';

// ── Mock data ────────────────────────────────────────────────────────

const mockExtractedBundles: ExtractedBundles = {
  domains: [
    { name: 'gearbox', confidence: 'high', reason: 'Prompt mentions Gearbox protocol' },
    { name: 'defi', confidence: 'medium', reason: 'General DeFi patterns apply' },
  ],
  reasoning: 'Multiple domains: Gearbox-specific code in CodeAlive, general DeFi patterns in web',
  bundles: [
    { name: 'codealive-read', priority: 1, reason: 'Primary for Gearbox domain' },
    { name: 'web-read', priority: 2, reason: 'Best practices' },
    { name: 'files-read', priority: 3, reason: 'Local patterns' },
  ],
};

// Backward-compat mock (with `sources` field)
const mockExtractedSources = {
  ...mockExtractedBundles,
  sources: mockExtractedBundles.bundles,
};

// ── resolveMcpBundles (Phase 2: deterministic MCP-only mapping) ──────

describe('resolveMcpBundles', () => {
  it('should match context7-read for library/framework domains', () => {
    const domains: ExtractedDomain[] = [
      { name: 'react', confidence: 'high', reason: 'React framework' },
    ];
    const bundles = resolveMcpBundles(domains);
    const names = bundles.map((b) => b.name);
    expect(names).toContain('context7-read');
  });

  it('should match codealive-read only for Gearbox-related domains', () => {
    const domains: ExtractedDomain[] = [
      { name: 'gearbox', confidence: 'high', reason: 'Gearbox protocol' },
    ];
    const bundles = resolveMcpBundles(domains);
    const names = bundles.map((b) => b.name);
    expect(names).toContain('codealive-read');
  });

  it('should NOT match codealive-read for unrelated domains', () => {
    const domains: ExtractedDomain[] = [
      { name: 'react', confidence: 'high', reason: 'React app' },
    ];
    const bundles = resolveMcpBundles(domains);
    const names = bundles.map((b) => b.name);
    expect(names).not.toContain('codealive-read');
  });

  it('should never return base bundles (files-read, files-write, web-read)', () => {
    const domains: ExtractedDomain[] = [
      { name: 'react', confidence: 'high', reason: 'React' },
      { name: 'gearbox', confidence: 'high', reason: 'Gearbox' },
      { name: 'implement', confidence: 'high', reason: 'Build' },
    ];
    const bundles = resolveMcpBundles(domains);
    const names = bundles.map((b) => b.name);
    expect(names).not.toContain('files-read');
    expect(names).not.toContain('files-write');
    expect(names).not.toContain('web-read');
  });

  it('should only return MCP bundles', () => {
    const domains: ExtractedDomain[] = [
      { name: 'react', confidence: 'high', reason: 'React' },
      { name: 'gearbox', confidence: 'high', reason: 'Gearbox' },
    ];
    const bundles = resolveMcpBundles(domains);
    for (const bundle of bundles) {
      expect((MCP_BUNDLE_NAMES as readonly string[]).includes(bundle.name)).toBe(true);
    }
  });

  it('should normalize domain names (spaces → hyphens)', () => {
    const domains: ExtractedDomain[] = [
      { name: 'credit account', confidence: 'high', reason: 'Needs normalization' },
    ];
    const bundles = resolveMcpBundles(domains);
    const names = bundles.map((b) => b.name);
    expect(names).toContain('codealive-read');
  });

  it('should normalize domain names (underscores → hyphens)', () => {
    const domains: ExtractedDomain[] = [
      { name: 'credit_account', confidence: 'high', reason: 'Underscore in name' },
    ];
    const bundles = resolveMcpBundles(domains);
    const names = bundles.map((b) => b.name);
    expect(names).toContain('codealive-read');
  });

  it('should normalize domain names (case insensitive)', () => {
    const domains: ExtractedDomain[] = [
      { name: 'React', confidence: 'high', reason: 'Capitalized' },
    ];
    const bundles = resolveMcpBundles(domains);
    const names = bundles.map((b) => b.name);
    expect(names).toContain('context7-read');
  });

  it('should return empty array for no matching domains', () => {
    const domains: ExtractedDomain[] = [
      { name: 'banana', confidence: 'high', reason: 'Not a real domain' },
    ];
    const bundles = resolveMcpBundles(domains);
    expect(bundles).toHaveLength(0);
  });

  it('should return empty array for empty domains', () => {
    const bundles = resolveMcpBundles([]);
    expect(bundles).toHaveLength(0);
  });
});

// ── getBundleDefinitionsForExtracted ──────────────────────────────────

describe('getBundleDefinitionsForExtracted', () => {
  it('should return bundle definitions sorted by priority', () => {
    const defs = getBundleDefinitionsForExtracted(mockExtractedBundles);

    expect(defs).toHaveLength(3);
    expect(defs[0].name).toBe('codealive-read'); // priority 1
    expect(defs[1].name).toBe('web-read'); // priority 2
    expect(defs[2].name).toBe('files-read'); // priority 3
  });

  it('should filter out invalid bundle names', () => {
    const extracted: ExtractedBundles = {
      domains: [],
      reasoning: '',
      bundles: [
        { name: 'files-read', priority: 1, reason: 'Valid' },
        { name: 'invalid' as any, priority: 2, reason: 'Invalid' },
      ],
    };

    const defs = getBundleDefinitionsForExtracted(extracted);
    expect(defs).toHaveLength(1);
    expect(defs[0].name).toBe('files-read');
  });

  it('should handle empty bundles', () => {
    const extracted: ExtractedBundles = {
      domains: [],
      reasoning: '',
      bundles: [],
    };

    const defs = getBundleDefinitionsForExtracted(extracted);
    expect(defs).toHaveLength(0);
  });
});

// ── getSourceDefinitionsForExtracted (backward-compat) ───────────────

describe('getSourceDefinitionsForExtracted (backward-compat)', () => {
  it('should work with bundles field', () => {
    const defs = getSourceDefinitionsForExtracted(mockExtractedBundles);
    expect(defs).toHaveLength(3);
    expect(defs[0].name).toBe('codealive-read');
  });

  it('should work with sources field (backward-compat)', () => {
    const defs = getSourceDefinitionsForExtracted(mockExtractedSources);
    expect(defs).toHaveLength(3);
    expect(defs[0].name).toBe('codealive-read');
  });
});

// ── buildSourceDocumentation ─────────────────────────────────────────

describe('buildSourceDocumentation', () => {
  it('should format documentation with headers', () => {
    const bundles: ToolBundle[] = [TOOL_REGISTRY['files-read'], TOOL_REGISTRY['web-read']];
    const doc = buildSourceDocumentation(bundles);

    expect(doc).toContain('### files-read');
    expect(doc).toContain('### web-read');
    expect(doc).toContain('Read');
    expect(doc).toContain('WebSearch');
  });

  it('should include all documentation content', () => {
    const bundles = [TOOL_REGISTRY['context7-read']];
    const doc = buildSourceDocumentation(bundles);

    expect(doc).toContain('resolve-library-id');
    expect(doc).toContain('query-docs');
  });

  it('should handle empty bundles', () => {
    const doc = buildSourceDocumentation([]);
    expect(doc).toBe('');
  });
});

// ── getCombinedTools ─────────────────────────────────────────────────

describe('getCombinedTools', () => {
  it('should combine tools from multiple bundles', () => {
    const bundles = [TOOL_REGISTRY['files-read'], TOOL_REGISTRY['web-read']];
    const tools = getCombinedTools(bundles);

    expect(tools).toContain('Read');
    expect(tools).toContain('Grep');
    expect(tools).toContain('Glob');
    expect(tools).toContain('LS');
    expect(tools).toContain('WebSearch');
    expect(tools).toContain('WebFetch');
  });

  it('should deduplicate tools', () => {
    const bundles = [TOOL_REGISTRY['files-read'], TOOL_REGISTRY['files-read']];
    const tools = getCombinedTools(bundles);

    // Should only have unique tools
    expect(tools.filter((t) => t === 'Read')).toHaveLength(1);
  });

  it('should handle empty bundles', () => {
    const tools = getCombinedTools([]);
    expect(tools).toHaveLength(0);
  });

  it('should include MCP tools when codealive-read bundle is used', () => {
    const bundles = [TOOL_REGISTRY['codealive-read']];
    const tools = getCombinedTools(bundles);

    expect(tools.some((t) => t.includes('mcp__codealive_gearbox__'))).toBe(true);
  });

  it('should include mutation tools from files-write bundle', () => {
    const bundles = [TOOL_REGISTRY['files-write']];
    const tools = getCombinedTools(bundles);

    expect(tools).toContain('Edit');
    expect(tools).toContain('Write');
    expect(tools).toContain('Bash');
  });

  it('should include all base tools when all base bundles are combined', () => {
    const baseBundles = BASE_BUNDLE_NAMES.map((n) => TOOL_REGISTRY[n]);
    const tools = getCombinedTools(baseBundles);

    expect(tools).toContain('Read');
    expect(tools).toContain('Write');
    expect(tools).toContain('Edit');
    expect(tools).toContain('Bash');
    expect(tools).toContain('Grep');
    expect(tools).toContain('Glob');
    expect(tools).toContain('WebSearch');
    expect(tools).toContain('WebFetch');
  });
});

// ── AgentContext type ────────────────────────────────────────────────

describe('AgentContext interface', () => {
  it('should work with basic context (no instructions)', () => {
    const context: AgentContext = {
      name: 'greenfield',
      description: 'Implementation specialist. Builds new functionality following project conventions.',
    };
    expect(context.name).toBe('greenfield');
    expect(context.instructions).toBeUndefined();
  });

  it('should work with research topic context (with instructions)', () => {
    const context: AgentContext = {
      name: 'scope',
      description: 'Local codebase analyst.',
      instructions: 'Search for patterns in the codebase.',
    };
    expect(context.name).toBe('scope');
    expect(context.instructions).toBeDefined();
  });

  it('should not have family field', () => {
    const context: AgentContext = {
      name: 'test',
      description: 'Test agent',
    };
    expect(context).not.toHaveProperty('family');
  });
});

// ── ExtractedBundles type ────────────────────────────────────────────

describe('ExtractedBundles type', () => {
  it('should support multi-domain extraction', () => {
    const extracted: ExtractedBundles = {
      domains: [
        { name: 'react', confidence: 'high', reason: 'React framework mentioned' },
        { name: 'typescript', confidence: 'medium', reason: 'TypeScript patterns' },
        { name: 'ui', confidence: 'low', reason: 'UI components' },
      ],
      reasoning: 'Multiple frameworks and patterns',
      bundles: [
        { name: 'context7-read', priority: 1, reason: 'React/TS docs' },
        { name: 'web-read', priority: 2, reason: 'Best practices' },
      ],
    };

    expect(extracted.domains).toHaveLength(3);
    expect(extracted.domains[0].confidence).toBe('high');
    expect(extracted.domains[1].confidence).toBe('medium');
    expect(extracted.domains[2].confidence).toBe('low');
  });

  it('should support priority ordering in bundles', () => {
    const extracted: ExtractedBundles = {
      domains: [{ name: 'test', confidence: 'high', reason: 'test' }],
      reasoning: 'test',
      bundles: [
        { name: 'web-read', priority: 3, reason: 'Fallback' },
        { name: 'files-read', priority: 1, reason: 'Primary' },
        { name: 'context7-read', priority: 2, reason: 'Secondary' },
      ],
    };

    const sorted = [...extracted.bundles].sort((a, b) => a.priority - b.priority);
    expect(sorted[0].name).toBe('files-read');
    expect(sorted[1].name).toBe('context7-read');
    expect(sorted[2].name).toBe('web-read');
  });
});
