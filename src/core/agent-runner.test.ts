import { describe, it, expect } from 'vitest';
import { buildPrompt, extractXml, repairXml, mergeAgentBounds, mergeToolUsage, buildFileWriteFallbackXml, type ToolUsage } from './agent-runner.js';
import { getAgentFormat, getExpectedRoot, getSchema } from './agent-formats.js';

describe('buildPrompt', () => {
  it('replaces {{placeholder}} with values', () => {
    const template = 'Analyze: {{prompt}}\nScope: {{scope}}';
    const result = buildPrompt(template, {
      prompt: 'Test content',
      scope: 'internal',
    });

    expect(result).toBe('Analyze: Test content\nScope: internal');
  });

  it('replaces multiple occurrences', () => {
    const template = '{{prompt}} then {{prompt}}';
    const result = buildPrompt(template, { prompt: 'hello' });

    expect(result).toBe('hello then hello');
  });

  it('leaves unmatched placeholders', () => {
    const template = '{{prompt}} and {{other}}';
    const result = buildPrompt(template, { prompt: 'hello' });

    expect(result).toBe('hello and {{other}}');
  });
});

describe('extractXml', () => {
  it('extracts XML from plain text', () => {
    const output = 'Some text\n<response><data>test</data></response>\nMore text';
    const xml = extractXml(output);

    expect(xml).toBe('<response><data>test</data></response>');
  });

  it('extracts XML from code blocks', () => {
    const output = '```xml\n<response><data>test</data></response>\n```';
    const xml = extractXml(output);

    expect(xml).toBe('<response><data>test</data></response>');
  });

  it('returns null for no XML', () => {
    const output = 'Just plain text without any XML';
    const xml = extractXml(output);

    expect(xml).toBeNull();
  });

  it('handles nested elements', () => {
    const output = '<root><child><nested>value</nested></child></root>';
    const xml = extractXml(output);

    expect(xml).toBe('<root><child><nested>value</nested></child></root>');
  });

  it('repairs truncated bare XML', () => {
    const output = 'Here is the document:\n<document><title>My Doc</title><sections><section id="s1"><heading>Intro</heading><content>Some text';
    const xml = extractXml(output);

    expect(xml).not.toBeNull();
    expect(xml).toContain('<document>');
    expect(xml).toContain('</document>');
    expect(xml).toContain('</content>');
    expect(xml).toContain('</section>');
    expect(xml).toContain('</sections>');
  });

  it('repairs truncated XML in code block', () => {
    const output = '```xml\n<document><title>Test</title><sections><section id="s1"><heading>H1</heading>';
    const xml = extractXml(output);

    expect(xml).not.toBeNull();
    expect(xml).toContain('<document>');
    expect(xml).toContain('</document>');
  });
});

describe('repairXml', () => {
  it('closes unclosed tags', () => {
    const xml = '<root><child>text';
    const repaired = repairXml(xml);

    expect(repaired).toBe('<root><child>text</child></root>');
  });

  it('leaves complete XML unchanged', () => {
    const xml = '<root><child>text</child></root>';
    const repaired = repairXml(xml);

    expect(repaired).toBe(xml);
  });

  it('handles self-closing tags', () => {
    const xml = '<root><item /><child>text';
    const repaired = repairXml(xml);

    expect(repaired).toBe('<root><item /><child>text</child></root>');
  });

  it('handles attributes', () => {
    const xml = '<root><section id="s1"><content>text';
    const repaired = repairXml(xml);

    expect(repaired).toBe('<root><section id="s1"><content>text</content></section></root>');
  });
});

describe('mergeAgentBounds', () => {
  const base = {
    tools: ['Read', 'Grep'] as string[] | null,
    model: 'opus',
    maxTurns: 100,
    timeout: 300000,
    skipPermissions: false,
  };

  it('returns base when no override', () => {
    expect(mergeAgentBounds(base)).toEqual(base);
    expect(mergeAgentBounds(base, undefined)).toEqual(base);
  });

  it('returns base when override is empty object', () => {
    expect(mergeAgentBounds(base, {})).toEqual(base);
  });

  it('overrides tools', () => {
    const result = mergeAgentBounds(base, { tools: ['Bash', 'Write'] });
    expect(result.tools).toEqual(['Bash', 'Write']);
    expect(result.model).toBe('opus');
    expect(result.maxTurns).toBe(100);
  });

  it('overrides null tools (unrestricted)', () => {
    const result = mergeAgentBounds(base, { tools: null });
    expect(result.tools).toBeNull();
  });

  it('overrides maxTurns', () => {
    const result = mergeAgentBounds(base, { maxTurns: 25 });
    expect(result.maxTurns).toBe(25);
    expect(result.tools).toEqual(['Read', 'Grep']);
  });

  it('overrides skipPermissions', () => {
    const result = mergeAgentBounds(base, { skipPermissions: true });
    expect(result.skipPermissions).toBe(true);
  });

  it('overrides multiple fields at once', () => {
    const result = mergeAgentBounds(base, {
      tools: ['Edit'],
      maxTurns: 10,
      skipPermissions: true,
    });
    expect(result.tools).toEqual(['Edit']);
    expect(result.maxTurns).toBe(10);
    expect(result.skipPermissions).toBe(true);
    expect(result.model).toBe('opus');
    expect(result.timeout).toBe(300000);
  });

  it('does not mutate base', () => {
    const original = { ...base, tools: [...base.tools!] };
    mergeAgentBounds(base, { tools: ['Bash'] });
    expect(base).toEqual(original);
  });
});

describe('agent-formats', () => {
  it('returns format for known agents', () => {
    const format = getAgentFormat('analyst');
    expect(format).toBeDefined();
    expect(format?.rootElement).toBe('analysis');
  });

  it('returns undefined for unknown agents', () => {
    const format = getAgentFormat('nonexistent');
    expect(format).toBeUndefined();
  });

  it('getExpectedRoot returns root element', () => {
    expect(getExpectedRoot('analyst')).toBe('analysis');
    expect(getExpectedRoot('researcher')).toBe('research');
    expect(getExpectedRoot('writer')).toBe('document');
  });

  it('getSchema returns XML schema', () => {
    const schema = getSchema('analyst');
    expect(schema).toContain('<analysis>');
    expect(schema).toContain('<overall_score>');
  });
});

describe('mergeToolUsage', () => {
  function emptyUsage(): ToolUsage {
    return { calls: [], deniedCalls: [], summary: { total: 0, byTool: {} } };
  }

  it('merges calls and deniedCalls', () => {
    const target = emptyUsage();
    target.calls.push({ tool: 'Read', input: {} });

    const source: ToolUsage = {
      calls: [{ tool: 'Grep', input: { pattern: 'x' } }],
      deniedCalls: [{ tool: 'Bash', input: { command: 'rm' } }],
      summary: { total: 1, byTool: { Grep: 1 } },
    };

    mergeToolUsage(target, source);

    expect(target.calls).toHaveLength(2);
    expect(target.calls[1].tool).toBe('Grep');
    expect(target.deniedCalls).toHaveLength(1);
    expect(target.deniedCalls[0].tool).toBe('Bash');
  });

  it('accumulates summary totals and byTool counts', () => {
    const target: ToolUsage = {
      calls: [],
      deniedCalls: [],
      summary: { total: 3, byTool: { Read: 2, Grep: 1 } },
    };

    const source: ToolUsage = {
      calls: [],
      deniedCalls: [],
      summary: { total: 2, byTool: { Grep: 1, Write: 1 } },
    };

    mergeToolUsage(target, source);

    expect(target.summary.total).toBe(5);
    expect(target.summary.byTool).toEqual({ Read: 2, Grep: 2, Write: 1 });
  });

  it('handles empty source', () => {
    const target: ToolUsage = {
      calls: [{ tool: 'Read', input: {} }],
      deniedCalls: [],
      summary: { total: 1, byTool: { Read: 1 } },
    };

    mergeToolUsage(target, emptyUsage());

    expect(target.summary.total).toBe(1);
    expect(target.calls).toHaveLength(1);
  });
});

describe('buildFileWriteFallbackXml', () => {
  it('constructs valid document XML from plain text output', () => {
    const result = buildFileWriteFallbackXml(
      'I refined all deliverable files successfully.',
      'writer',
    );

    expect(result).not.toBeNull();
    expect(result!.tag).toBe('document');
    expect(result!.children.length).toBeGreaterThan(0);
    // Should contain the summary section
    const sections = result!.children.find(c => typeof c !== 'string' && c.tag === 'sections');
    expect(sections).toBeDefined();
  });

  it('escapes special XML characters in output', () => {
    const result = buildFileWriteFallbackXml(
      'Updated file with <tags> & "quotes"',
      'writer',
    );

    expect(result).not.toBeNull();
    expect(result!.tag).toBe('document');
  });

  it('handles read-only agent output (no files written, just analysis)', () => {
    const result = buildFileWriteFallbackXml(
      'The existing docs are already well-written. No updates needed — the files are current and consistent.',
      'writer',
    );

    expect(result).not.toBeNull();
    expect(result!.tag).toBe('document');
  });

  it('returns null for non-document format', () => {
    const result = buildFileWriteFallbackXml(
      'Some output',
      'analyst',
    );

    expect(result).toBeNull();
  });
});
