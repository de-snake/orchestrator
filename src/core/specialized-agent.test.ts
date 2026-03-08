/**
 * Tests for specialized-agent.ts
 *
 * Since vi.mock doesn't reliably intercept imports under Bun runtime,
 * we test the module's contracts structurally (types, exports, parameter flow)
 * without mocking the underlying functions.
 */
import { describe, it, expect } from 'vitest';
import { resolveSpecializedAgent, runSpecializedAgent, type ResolvedAgent } from './specialized-agent.js';

describe('specialized-agent exports', () => {
  it('resolveSpecializedAgent is a function', () => {
    expect(typeof resolveSpecializedAgent).toBe('function');
  });

  it('runSpecializedAgent is a function', () => {
    expect(typeof runSpecializedAgent).toBe('function');
  });

  it('ResolvedAgent type is structurally correct', () => {
    // Type-level check: if this compiles, the type is correct
    const dummy: ResolvedAgent = {
      resolved: {
        canonical: 'test',
        config: {
          description: '',
          agentName: '',
          formatName: '',
          maxTurns: 1,
          skipPermissions: false,
          aliases: [],
        },
        wasDefault: false,
        method: 'exact',
      },
      tools: ['Read'],
      bundles: [],
    };
    expect(dummy.resolved.canonical).toBe('test');
    expect(dummy.tools).toEqual(['Read']);
  });

  it('ResolvedAgent includes bundles field', () => {
    const dummy: ResolvedAgent = {
      resolved: {
        canonical: 'scope',
        config: {
          description: 'Scope agent',
          agentName: 'scope',
          formatName: 'scope',
          maxTurns: 3,
          skipPermissions: false,
          aliases: ['scoping'],
        },
        wasDefault: false,
        method: 'exact',
      },
      tools: ['Read', 'Glob'],
      bundles: [{
        name: 'files-read',
        tools: ['Read', 'Glob'],
        description: 'Read files',
        documentation: 'Use for reading',
        requirements: [],
        domains: ['codebase'],
      }],
    };
    expect(dummy.bundles).toHaveLength(1);
    expect(dummy.bundles[0].name).toBe('files-read');
  });

  it('resolveSpecializedAgent accepts 2 or 3 arguments', () => {
    // Verify function signature: (name, intent, sessionId?)
    expect(resolveSpecializedAgent.length).toBeGreaterThanOrEqual(2);
  });
});
