/**
 * Tests for sources.ts - Information Sources Registry (deprecated shim)
 */

import { describe, it, expect } from 'vitest';
import {
  SOURCES_REGISTRY,
  listSources,
  getSource,
  getAvailableSources,
  getSourceDefinitions,
  countMatchingTools,
  checkSourceRequirements,
  type SourceName,
  type SourceDefinition,
} from './sources.js';

describe('SOURCES_REGISTRY', () => {
  it('should have 5 bundles defined', () => {
    expect(Object.keys(SOURCES_REGISTRY)).toHaveLength(5);
  });

  it('should include all expected bundles', () => {
    expect(SOURCES_REGISTRY).toHaveProperty('files-read');
    expect(SOURCES_REGISTRY).toHaveProperty('files-write');
    expect(SOURCES_REGISTRY).toHaveProperty('web-read');
    expect(SOURCES_REGISTRY).toHaveProperty('context7-read');
    expect(SOURCES_REGISTRY).toHaveProperty('codealive-read');
  });

  it('each source should have required properties', () => {
    for (const [name, source] of Object.entries(SOURCES_REGISTRY)) {
      expect(source.name).toBe(name);
      expect(Array.isArray(source.tools)).toBe(true);
      expect(source.tools.length).toBeGreaterThan(0);
      expect(typeof source.description).toBe('string');
      expect(typeof source.documentation).toBe('string');
      expect(Array.isArray(source.requirements)).toBe(true);
    }
  });
});

describe('source tools', () => {
  it('files-read should have Read, Grep, Glob, LS tools', () => {
    const source = SOURCES_REGISTRY['files-read'];
    expect(source.tools).toContain('Read');
    expect(source.tools).toContain('Grep');
    expect(source.tools).toContain('Glob');
    expect(source.tools).toContain('LS');
  });

  it('web-read should have WebSearch and WebFetch tools', () => {
    const source = SOURCES_REGISTRY['web-read'];
    expect(source.tools).toContain('WebSearch');
    expect(source.tools).toContain('WebFetch');
  });

  it('context7-read should have MCP tools', () => {
    const source = SOURCES_REGISTRY['context7-read'];
    expect(source.tools.some(t => t.startsWith('mcp__context7__'))).toBe(true);
  });

  it('codealive-read should have MCP tools', () => {
    const source = SOURCES_REGISTRY['codealive-read'];
    expect(source.tools.some(t => t.startsWith('mcp__codealive_gearbox__'))).toBe(true);
  });
});

describe('listSources', () => {
  it('should return all source names', () => {
    const sources = listSources();
    expect(sources).toHaveLength(5);
    expect(sources).toContain('files-read');
    expect(sources).toContain('files-write');
    expect(sources).toContain('web-read');
    expect(sources).toContain('context7-read');
    expect(sources).toContain('codealive-read');
  });
});

describe('getSource', () => {
  it('should return source for valid name', () => {
    const source = getSource('files-read');
    expect(source).toBeDefined();
    expect(source?.name).toBe('files-read');
  });

  it('should return undefined for invalid name', () => {
    const source = getSource('invalid-source');
    expect(source).toBeUndefined();
  });

  it('should resolve MCP aliases', () => {
    expect(getSource('context7')?.name).toBe('context7-read');
    expect(getSource('codealive')?.name).toBe('codealive-read');
  });

  it('should NOT resolve removed base aliases', () => {
    expect(getSource('codebase')).toBeUndefined();
    expect(getSource('web')).toBeUndefined();
  });
});

describe('getAvailableSources', () => {
  it('should always include files-read, files-write, and web-read', () => {
    const sources = getAvailableSources([]);
    expect(sources).toContain('files-read');
    expect(sources).toContain('files-write');
    expect(sources).toContain('web-read');
  });

  it('should include MCP sources only when available', () => {
    // No MCPs available
    const noMcp = getAvailableSources([]);
    expect(noMcp).not.toContain('context7-read');
    expect(noMcp).not.toContain('codealive-read');

    // context7 available
    const withContext7 = getAvailableSources(['context7']);
    expect(withContext7).toContain('context7-read');
    expect(withContext7).not.toContain('codealive-read');

    // Both MCPs available
    const withBoth = getAvailableSources(['context7', 'codealive-gearbox']);
    expect(withBoth).toContain('context7-read');
    expect(withBoth).toContain('codealive-read');
  });
});

describe('getSourceDefinitions', () => {
  it('should return definitions for valid names', () => {
    const defs = getSourceDefinitions(['files-read', 'web-read']);
    expect(defs).toHaveLength(2);
    expect(defs[0].name).toBe('files-read');
    expect(defs[1].name).toBe('web-read');
  });

  it('should filter out invalid names', () => {
    const defs = getSourceDefinitions(['files-read', 'invalid' as SourceName, 'web-read']);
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

describe('checkSourceRequirements', () => {
  it('should pass when requirements are met', () => {
    const byTool = { Read: 5, Grep: 3, Glob: 2 };
    const source = SOURCES_REGISTRY['files-read'];
    const result = checkSourceRequirements(byTool, source, 0);

    expect(result.passed).toBe(true);
    expect(result.missing).toHaveLength(0);
  });

  it('should fail when requirements not met', () => {
    const byTool = { Read: 1, Grep: 0 };
    const source = SOURCES_REGISTRY['files-read'];
    const result = checkSourceRequirements(byTool, source, 0);

    expect(result.passed).toBe(false);
    expect(result.missing.length).toBeGreaterThan(0);
  });

  it('should scale requirements by depth', () => {
    const byTool = { Read: 3, Grep: 2 };
    const source = SOURCES_REGISTRY['files-read'];

    const depth0 = checkSourceRequirements(byTool, source, 0);
    expect(depth0.passed).toBe(true);

    const depth1 = checkSourceRequirements(byTool, source, 1);
    expect(depth1.passed).toBe(false);
  });

  it('should return counts for each requirement', () => {
    const byTool = { Read: 5, Grep: 3 };
    const source = SOURCES_REGISTRY['files-read'];
    const result = checkSourceRequirements(byTool, source, 0);

    expect(result.counts['file reads']).toEqual({ got: 5, need: 3 });
    expect(result.counts['code searches']).toEqual({ got: 3, need: 2 });
  });
});
