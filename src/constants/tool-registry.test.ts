/**
 * Tests for tool-registry.ts - Tool Bundle Registry
 */

import { describe, it, expect } from 'vitest';
import {
  TOOL_REGISTRY,
  BASE_BUNDLE_NAMES,
  MCP_BUNDLE_NAMES,
  listBundles,
  getBundle,
  getAvailableBundles,
  getBundleDefinitions,
  countMatchingTools,
  checkBundleRequirements,
  // Backward-compat aliases
  SOURCES_REGISTRY,
  listSources,
  getSource,
  getAvailableSources,
  getSourceDefinitions,
  checkSourceRequirements,
  type ToolBundleName,
  type ToolBundle,
} from './tool-registry.js';

describe('TOOL_REGISTRY', () => {
  it('should have 5 bundles defined', () => {
    expect(Object.keys(TOOL_REGISTRY)).toHaveLength(5);
  });

  it('should include all expected bundles', () => {
    expect(TOOL_REGISTRY).toHaveProperty('files-read');
    expect(TOOL_REGISTRY).toHaveProperty('files-write');
    expect(TOOL_REGISTRY).toHaveProperty('web-read');
    expect(TOOL_REGISTRY).toHaveProperty('context7-read');
    expect(TOOL_REGISTRY).toHaveProperty('codealive-read');
  });

  it('each bundle should have required properties', () => {
    for (const [name, bundle] of Object.entries(TOOL_REGISTRY)) {
      expect(bundle.name).toBe(name);
      expect(Array.isArray(bundle.tools)).toBe(true);
      expect(bundle.tools.length).toBeGreaterThan(0);
      expect(typeof bundle.description).toBe('string');
      expect(typeof bundle.documentation).toBe('string');
      expect(Array.isArray(bundle.requirements)).toBe(true);
    }
  });

  it('no bundle has alwaysOn field', () => {
    for (const bundle of Object.values(TOOL_REGISTRY)) {
      expect(bundle).not.toHaveProperty('alwaysOn');
    }
  });

  it('no bundle has families field', () => {
    for (const bundle of Object.values(TOOL_REGISTRY)) {
      expect(bundle).not.toHaveProperty('families');
    }
  });

  it('files-write has empty requirements (no enforcement)', () => {
    expect(TOOL_REGISTRY['files-write'].requirements).toHaveLength(0);
  });

  it('non-write bundles have at least one requirement', () => {
    for (const [name, bundle] of Object.entries(TOOL_REGISTRY)) {
      if (name === 'files-write') continue;
      expect(bundle.requirements.length).toBeGreaterThan(0);
      for (const req of bundle.requirements) {
        expect(typeof req.pattern).toBe('string');
        expect(typeof req.min).toBe('number');
        expect(typeof req.description).toBe('string');
      }
    }
  });
});

describe('BASE_BUNDLE_NAMES and MCP_BUNDLE_NAMES', () => {
  it('BASE_BUNDLE_NAMES contains files-read, files-write, web-read', () => {
    expect(BASE_BUNDLE_NAMES).toEqual(['files-read', 'files-write', 'web-read']);
  });

  it('MCP_BUNDLE_NAMES contains context7-read, codealive-read', () => {
    expect(MCP_BUNDLE_NAMES).toEqual(['context7-read', 'codealive-read']);
  });

  it('BASE + MCP covers all bundles', () => {
    const all = [...BASE_BUNDLE_NAMES, ...MCP_BUNDLE_NAMES];
    expect(all.sort()).toEqual(Object.keys(TOOL_REGISTRY).sort());
  });
});

describe('bundle tools', () => {
  it('files-read should have Read, Grep, Glob, LS tools', () => {
    const bundle = TOOL_REGISTRY['files-read'];
    expect(bundle.tools).toContain('Read');
    expect(bundle.tools).toContain('Grep');
    expect(bundle.tools).toContain('Glob');
    expect(bundle.tools).toContain('LS');
  });

  it('files-write should have Edit, Write, Bash tools', () => {
    const bundle = TOOL_REGISTRY['files-write'];
    expect(bundle.tools).toContain('Edit');
    expect(bundle.tools).toContain('Write');
    expect(bundle.tools).toContain('Bash');
  });

  it('web-read should have WebSearch and WebFetch tools', () => {
    const bundle = TOOL_REGISTRY['web-read'];
    expect(bundle.tools).toContain('WebSearch');
    expect(bundle.tools).toContain('WebFetch');
  });

  it('context7-read should have MCP tools', () => {
    const bundle = TOOL_REGISTRY['context7-read'];
    expect(bundle.tools.some(t => t.startsWith('mcp__context7__'))).toBe(true);
  });

  it('codealive-read should have MCP tools', () => {
    const bundle = TOOL_REGISTRY['codealive-read'];
    expect(bundle.tools.some(t => t.startsWith('mcp__codealive_gearbox__'))).toBe(true);
  });
});

describe('listBundles', () => {
  it('should return all bundle names', () => {
    const bundles = listBundles();
    expect(bundles).toHaveLength(5);
    expect(bundles).toContain('files-read');
    expect(bundles).toContain('files-write');
    expect(bundles).toContain('web-read');
    expect(bundles).toContain('context7-read');
    expect(bundles).toContain('codealive-read');
  });
});

describe('getBundle', () => {
  it('should return bundle for valid name', () => {
    const bundle = getBundle('files-read');
    expect(bundle).toBeDefined();
    expect(bundle?.name).toBe('files-read');
  });

  it('should return undefined for invalid name', () => {
    const bundle = getBundle('invalid-bundle');
    expect(bundle).toBeUndefined();
  });

  it('should resolve MCP aliases', () => {
    expect(getBundle('context7')?.name).toBe('context7-read');
    expect(getBundle('codealive')?.name).toBe('codealive-read');
  });

  it('should NOT resolve removed base aliases', () => {
    expect(getBundle('codebase')).toBeUndefined();
    expect(getBundle('web')).toBeUndefined();
  });
});

describe('getAvailableBundles', () => {
  it('should always include base bundles (files-read, files-write, web-read)', () => {
    const bundles = getAvailableBundles([]);
    expect(bundles).toContain('files-read');
    expect(bundles).toContain('files-write');
    expect(bundles).toContain('web-read');
  });

  it('should include MCP bundles only when available', () => {
    const noMcp = getAvailableBundles([]);
    expect(noMcp).not.toContain('context7-read');
    expect(noMcp).not.toContain('codealive-read');

    const withContext7 = getAvailableBundles(['context7']);
    expect(withContext7).toContain('context7-read');
    expect(withContext7).not.toContain('codealive-read');

    const withBoth = getAvailableBundles(['context7', 'codealive-gearbox']);
    expect(withBoth).toContain('context7-read');
    expect(withBoth).toContain('codealive-read');
  });
});

describe('getBundleDefinitions', () => {
  it('should return definitions for valid names', () => {
    const defs = getBundleDefinitions(['files-read', 'web-read']);
    expect(defs).toHaveLength(2);
    expect(defs[0].name).toBe('files-read');
    expect(defs[1].name).toBe('web-read');
  });

  it('should filter out invalid names', () => {
    const defs = getBundleDefinitions(['files-read', 'invalid' as ToolBundleName, 'web-read']);
    expect(defs).toHaveLength(2);
  });
});

describe('countMatchingTools', () => {
  it('should count exact matches', () => {
    const byTool = { Read: 5, Grep: 3, Glob: 2 };
    expect(countMatchingTools(byTool, 'Read')).toBe(5);
    expect(countMatchingTools(byTool, 'Grep')).toBe(3);
  });

  it('should count regex pattern matches', () => {
    const byTool = { 'mcp__context7__resolve-library-id': 1, 'mcp__context7__query-docs': 3 };
    expect(countMatchingTools(byTool, 'mcp__context7__.*')).toBe(4);
  });

  it('should count OR pattern matches', () => {
    const byTool = { Read: 5, Grep: 3, Glob: 2 };
    expect(countMatchingTools(byTool, 'Grep|Glob')).toBe(5);
  });

  it('should return 0 for no matches', () => {
    const byTool = { Read: 5 };
    expect(countMatchingTools(byTool, 'WebSearch')).toBe(0);
  });
});

describe('checkBundleRequirements', () => {
  it('should pass when requirements are met', () => {
    const byTool = { Read: 5, Grep: 3, Glob: 2 };
    const bundle = TOOL_REGISTRY['files-read'];
    const result = checkBundleRequirements(byTool, bundle, 0);

    expect(result.passed).toBe(true);
    expect(result.missing).toHaveLength(0);
  });

  it('should fail when requirements not met', () => {
    const byTool = { Read: 1, Grep: 0 };
    const bundle = TOOL_REGISTRY['files-read'];
    const result = checkBundleRequirements(byTool, bundle, 0);

    expect(result.passed).toBe(false);
    expect(result.missing.length).toBeGreaterThan(0);
  });

  it('should scale requirements by depth', () => {
    const byTool = { Read: 3, Grep: 2 };
    const bundle = TOOL_REGISTRY['files-read'];

    const depth0 = checkBundleRequirements(byTool, bundle, 0);
    expect(depth0.passed).toBe(true);

    const depth1 = checkBundleRequirements(byTool, bundle, 1);
    expect(depth1.passed).toBe(false);
  });

  it('should return counts for each requirement', () => {
    const byTool = { Read: 5, Grep: 3 };
    const bundle = TOOL_REGISTRY['files-read'];
    const result = checkBundleRequirements(byTool, bundle, 0);

    expect(result.counts['file reads']).toEqual({ got: 5, need: 3 });
    expect(result.counts['code searches']).toEqual({ got: 3, need: 2 });
  });
});

// ── Backward-compat aliases ──────────────────────────────────────────

describe('backward-compat aliases', () => {
  it('SOURCES_REGISTRY is same as TOOL_REGISTRY', () => {
    expect(SOURCES_REGISTRY).toBe(TOOL_REGISTRY);
  });

  it('listSources returns same as listBundles', () => {
    expect(listSources()).toEqual(listBundles());
  });

  it('getSource returns same as getBundle', () => {
    expect(getSource('files-read')).toEqual(getBundle('files-read'));
  });

  it('getAvailableSources returns same as getAvailableBundles', () => {
    expect(getAvailableSources(['context7'])).toEqual(getAvailableBundles(['context7']));
  });

  it('getSourceDefinitions returns same as getBundleDefinitions', () => {
    expect(getSourceDefinitions(['files-read', 'web-read'])).toEqual(getBundleDefinitions(['files-read', 'web-read']));
  });

  it('checkSourceRequirements returns same as checkBundleRequirements', () => {
    const byTool = { Read: 5, Grep: 3 };
    const bundle = TOOL_REGISTRY['files-read'];
    expect(checkSourceRequirements(byTool, bundle, 0)).toEqual(checkBundleRequirements(byTool, bundle, 0));
  });
});
