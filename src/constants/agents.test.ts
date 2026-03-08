import { describe, it, expect } from 'vitest';
import { AGENT_CONFIGS, getAgentBounds, mergeAgentBounds, type AgentBounds } from './agents.js';

describe('AGENT_CONFIGS', () => {
  it('has all expected agent types', () => {
    expect(AGENT_CONFIGS).toHaveProperty('analyst');
    expect(AGENT_CONFIGS).toHaveProperty('writer');
    expect(AGENT_CONFIGS).toHaveProperty('formatter');
    expect(AGENT_CONFIGS).toHaveProperty('researcher');
    expect(AGENT_CONFIGS).toHaveProperty('coder');
    expect(AGENT_CONFIGS).toHaveProperty('extractor');
  });

  it('analyst has null tools (set per-call via resolveTools)', () => {
    const config = AGENT_CONFIGS.analyst;
    expect(config.tools).toBeNull();
  });

  it('writer has null tools (set per-call via resolveTools)', () => {
    const config = AGENT_CONFIGS.writer;
    expect(config.tools).toBeNull();
  });

  it('coder has null tools (set per-call via resolveTools)', () => {
    const config = AGENT_CONFIGS.coder;
    expect(config.tools).toBeNull();
  });

  it('extractor has no tools (empty array)', () => {
    const config = AGENT_CONFIGS.extractor;
    expect(config.tools).toEqual([]);
  });

  it('formatter has all tools (null)', () => {
    const config = AGENT_CONFIGS.formatter;
    expect(config.tools).toBeNull();
  });

  it('researcher has all tools (null) for dynamic selection', () => {
    const config = AGENT_CONFIGS.researcher;
    expect(config.tools).toBeNull();
  });

  it('only internal agents (formatter, extractor) have model specified', () => {
    // Internal agents specify models directly
    expect(AGENT_CONFIGS.formatter.model).toBe('haiku');
    expect(AGENT_CONFIGS.extractor.model).toBe('haiku');

    // User-facing agents get models from specializations
    expect(AGENT_CONFIGS.analyst.model).toBeUndefined();
    expect(AGENT_CONFIGS.writer.model).toBeUndefined();
    expect(AGENT_CONFIGS.researcher.model).toBeUndefined();
    expect(AGENT_CONFIGS.coder.model).toBeUndefined();
  });

  it('all agents have timeout specified', () => {
    for (const [name, config] of Object.entries(AGENT_CONFIGS)) {
      expect(config.timeout, `${name} should have timeout`).toBeGreaterThan(0);
    }
  });

  it('all agents have maxTurns specified', () => {
    for (const [name, config] of Object.entries(AGENT_CONFIGS)) {
      expect(config.maxTurns, `${name} should have maxTurns`).toBeGreaterThan(0);
    }
  });

  it('extractor uses haiku model and has low maxTurns', () => {
    const config = AGENT_CONFIGS.extractor;
    expect(config.model).toBe('haiku');
    expect(config.maxTurns).toBe(1);
  });

});

describe('getAgentBounds', () => {
  it('returns config for known agent', () => {
    const bounds = getAgentBounds('analyst');
    expect(bounds).toBeDefined();
    expect(bounds.tools).toBeNull();
    expect(bounds.model).toBeUndefined(); // Models come from specializations
  });

  it('returns config for internal agent with model', () => {
    const bounds = getAgentBounds('formatter');
    expect(bounds).toBeDefined();
    expect(bounds.model).toBe('haiku');
  });

  it('returns default bounds for unknown agent', () => {
    const bounds = getAgentBounds('unknown-agent');
    expect(bounds).toEqual({ tools: null });
  });
});

describe('mergeAgentBounds', () => {
  const baseBounds: AgentBounds = {
    tools: ['Read', 'Grep'],
    model: 'opus',
    maxTurns: 100,
    timeout: 300000,
    skipPermissions: true,
  };

  it('returns base when no override', () => {
    const result = mergeAgentBounds(baseBounds);
    expect(result).toEqual(baseBounds);
  });

  it('returns base when override is undefined', () => {
    const result = mergeAgentBounds(baseBounds, undefined);
    expect(result).toEqual(baseBounds);
  });

  it('overrides tools when specified', () => {
    const result = mergeAgentBounds(baseBounds, { tools: ['Write'] });
    expect(result.tools).toEqual(['Write']);
    expect(result.model).toBe('opus'); // unchanged
  });

  it('overrides model when specified', () => {
    const result = mergeAgentBounds(baseBounds, { model: 'sonnet' });
    expect(result.model).toBe('sonnet');
    expect(result.tools).toEqual(['Read', 'Grep']); // unchanged
  });

  it('overrides maxTurns when specified', () => {
    const result = mergeAgentBounds(baseBounds, { maxTurns: 50 });
    expect(result.maxTurns).toBe(50);
  });

  it('overrides timeout when specified', () => {
    const result = mergeAgentBounds(baseBounds, { timeout: 60000 });
    expect(result.timeout).toBe(60000);
  });

  it('overrides skipPermissions when specified', () => {
    const result = mergeAgentBounds(baseBounds, { skipPermissions: false });
    expect(result.skipPermissions).toBe(false);
  });

  it('handles multiple overrides', () => {
    const result = mergeAgentBounds(baseBounds, {
      tools: ['Bash'],
      model: 'haiku',
      maxTurns: 10,
    });
    expect(result.tools).toEqual(['Bash']);
    expect(result.model).toBe('haiku');
    expect(result.maxTurns).toBe(10);
    expect(result.timeout).toBe(300000); // unchanged
    expect(result.skipPermissions).toBe(true); // unchanged
  });

  it('allows setting tools to null', () => {
    const result = mergeAgentBounds(baseBounds, { tools: null });
    expect(result.tools).toBeNull();
  });

  it('allows setting tools to empty array', () => {
    const result = mergeAgentBounds(baseBounds, { tools: [] });
    expect(result.tools).toEqual([]);
  });
});
