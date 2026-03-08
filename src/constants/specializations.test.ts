import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  resolveSpecialization,
  SPECIALIZATION_REGISTRY,
  ALL_CANONICAL,
  SPECIALIZATION_ALIASES,
  RESEARCHER_SPECIALIZATIONS,
  EXECUTOR_SPECIALIZATIONS,
  damerauLevenshtein,
  buildSpecializationCatalog,
  getSpecsByAgent,
} from './specializations.js';

const mockWarn = vi.fn();
const mockInfo = vi.fn();

vi.mock('../core/logger.js', () => ({
  globalLogger: () => ({
    debug: vi.fn(),
    info: mockInfo,
    warn: mockWarn,
    error: vi.fn(),
    child: vi.fn(),
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

// Group 1: Exact match for canonical names
describe.each([
  ['scope', 'scope'],
  ['architecture', 'architecture'],
  ['stack', 'stack'],
  ['pitfalls', 'pitfalls'],
  ['refactor', 'refactor'],
  ['greenfield', 'greenfield'],
  ['testing', 'testing'],
  ['integration', 'integration'],
  ['clarification', 'clarification'],
  // plan-generator removed (deprecated in V5, replaced by per-slice-planner)
  ['plan-evaluator', 'plan-evaluator'],
  ['quality-gate', 'quality-gate'],
  ['distiller', 'distiller'],
  ['briefing', 'briefing'],
  ['synthesis', 'synthesis'],
])('exact match: "%s"', (input, expectedCanonical) => {
  it(`resolves to ${expectedCanonical}`, () => {
    const result = resolveSpecialization(input);
    expect(result.canonical).toBe(expectedCanonical);
    expect(result.wasDefault).toBe(false);
    expect(result.method).toBe('exact');
    expect(mockWarn).not.toHaveBeenCalled();
  });
});

// Group 2: Case insensitive
describe('case insensitive', () => {
  it('resolves "ARCHITECTURE" to architecture', () => {
    const result = resolveSpecialization('ARCHITECTURE');
    expect(result.canonical).toBe('architecture');
    expect(result.wasDefault).toBe(false);
    expect(result.method).toBe('exact');
  });
});

// Group 3: Alias lookup
describe.each([
  ['coder', 'refactor'],
  ['test', 'testing'],
  ['design', 'architecture'],
  ['questions', 'clarification'],
  // 'planner' alias removed (was plan-generator, now deprecated)
  ['gate', 'quality-gate'],
  ['refinement', 'distiller'],
  ['brief', 'briefing'],
  ['synthesize', 'synthesis'],
])('alias: "%s"', (input, expectedCanonical) => {
  it(`resolves to ${expectedCanonical}`, () => {
    const result = resolveSpecialization(input);
    expect(result.canonical).toBe(expectedCanonical);
    expect(result.wasDefault).toBe(false);
    expect(result.method).toBe('alias');
  });
});

// Group 4: Levenshtein fuzzy match
describe.each([
  ['scpe', 'scope'], // distance 1 (deletion)
  ['refa ctor', 'refactor'], // after sanitization: "refactor" exact
  ['greenfiled', 'greenfield'], // distance 2 (transposition)
])('fuzzy match: "%s"', (input, expectedCanonical) => {
  it(`fuzzy-resolves to ${expectedCanonical}`, () => {
    const result = resolveSpecialization(input);
    expect(result.canonical).toBe(expectedCanonical);
    expect(result.wasDefault).toBe(false);
    // "refa ctor" sanitizes to "refactor" (exact match), others are levenshtein
    if (input.replace(/[^a-z0-9-]/g, '') === expectedCanonical) {
      expect(result.method).toBe('exact');
    } else {
      expect(result.method).toBe('levenshtein');
    }
  });
});

// Group 5: Loud default
describe('loud default', () => {
  it('defaults "xyzzy" to scope', () => {
    const result = resolveSpecialization('xyzzy');
    expect(result.canonical).toBe('scope');
    expect(result.wasDefault).toBe(true);
    expect(result.method).toBe('default');
  });
});

// Group 6: Edge cases
describe('edge cases', () => {
  it('defaults empty string to scope', () => {
    const result = resolveSpecialization('');
    expect(result.canonical).toBe('scope');
    expect(result.wasDefault).toBe(true);
    expect(result.method).toBe('default');
  });
});

// Group 7: Config validation
describe('specialization config validation', () => {
  it('testing has skipPermissions: false', () => {
    expect(SPECIALIZATION_REGISTRY.testing.skipPermissions).toBe(false);
  });

  it('no specialization has a tools field (tools come from resolveTools now)', () => {
    for (const [key, config] of Object.entries(SPECIALIZATION_REGISTRY)) {
      // prompt is optional, but tools should not exist
      expect(config).not.toHaveProperty('tools');
    }
  });

  it('all 15 specializations have non-empty description', () => {
    for (const [key, config] of Object.entries(SPECIALIZATION_REGISTRY)) {
      expect(typeof config.description).toBe('string');
      expect(config.description.length).toBeGreaterThan(0);
    }
  });

  it('registry has exactly 28 entries (plan-generator deprecated, documenter + goal-verifier + shaping-importer added)', () => {
    expect(ALL_CANONICAL).toHaveLength(28);
  });

  it('all specializations have explicit model specified', () => {
    for (const [key, config] of Object.entries(SPECIALIZATION_REGISTRY)) {
      expect(config.model, `${key} should have explicit model`).toBeTruthy();
      expect(['opus', 'sonnet', 'haiku']).toContain(config.model);
    }
  });

  it('5 analyst specializations use opus model (plan-generator deprecated)', () => {
    const opusSpecs = [
      // 'plan-generator', // deprecated in V5
      'shape-generator',
      'shape-detailer',
      'breadboarder',
      'slicer',
      'per-slice-planner',
    ];
    for (const key of opusSpecs) {
      expect(SPECIALIZATION_REGISTRY[key].model).toBe('opus');
    }
  });

  it('all other specializations use sonnet model', () => {
    const opusSpecs = new Set([
      // 'plan-generator', // deprecated in V5
      'shape-generator',
      'shape-detailer',
      'breadboarder',
      'slicer',
      'per-slice-planner',
    ]);
    for (const [key, config] of Object.entries(SPECIALIZATION_REGISTRY)) {
      if (!opusSpecs.has(key)) {
        expect(config.model).toBe('sonnet');
      }
    }
  });
});

// Group 8: damerauLevenshtein tests
describe('damerauLevenshtein', () => {
  it('returns 0 for identical strings', () => {
    expect(damerauLevenshtein('test', 'test')).toBe(0);
  });

  it('returns string length for empty comparison', () => {
    expect(damerauLevenshtein('test', '')).toBe(4);
    expect(damerauLevenshtein('', 'test')).toBe(4);
  });

  it('returns 1 for single character difference', () => {
    expect(damerauLevenshtein('test', 'tast')).toBe(1); // substitution
    expect(damerauLevenshtein('test', 'tests')).toBe(1); // insertion
    expect(damerauLevenshtein('test', 'tes')).toBe(1); // deletion
  });

  it('handles transposition', () => {
    expect(damerauLevenshtein('ab', 'ba')).toBe(1); // transposition
    expect(damerauLevenshtein('test', 'tset')).toBe(1); // transposition
  });
});

// Group 9: getSpecsByAgent
describe('getSpecsByAgent', () => {
  it('returns 4 researcher specializations', () => {
    const specs = getSpecsByAgent('researcher');
    expect(specs).toHaveLength(4);
    expect(specs.map(([k]) => k)).toEqual(['scope', 'architecture', 'stack', 'pitfalls']);
  });

  it('returns 4 coder specializations', () => {
    const specs = getSpecsByAgent('coder');
    expect(specs).toHaveLength(4);
    expect(specs.map(([k]) => k)).toEqual(['refactor', 'greenfield', 'testing', 'integration']);
  });

  it('returns 16 analyst specializations (plan-generator deprecated, goal-verifier + shaping-importer added)', () => {
    const specs = getSpecsByAgent('analyst');
    expect(specs).toHaveLength(16);
    expect(specs.map(([k]) => k)).toEqual(['clarification', 'plan-evaluator', 'quality-gate', 'requirements-distiller', 'shape-generator', 'distinctness-evaluator', 'fit-checker', 'shape-selector', 'shape-detailer', 'breadboarder', 'slicer', 'big-picture-synthesizer', 'per-slice-planner', 'usability-evaluator', 'goal-verifier', 'shaping-importer']);
  });

  it('returns 4 writer specializations', () => {
    const specs = getSpecsByAgent('writer');
    expect(specs).toHaveLength(4);
    expect(specs.map(([k]) => k)).toEqual(['distiller', 'briefing', 'synthesis', 'documenter']);
  });
});

// Group 10: SPECIALIZATION_ALIASES
describe('SPECIALIZATION_ALIASES', () => {
  it('maps legacy agent names to canonical specializations', () => {
    expect(SPECIALIZATION_ALIASES['coder']).toBe('refactor');
    expect(SPECIALIZATION_ALIASES['test']).toBe('testing');
  });

  it('maps new analyst aliases', () => {
    expect(SPECIALIZATION_ALIASES['questions']).toBe('clarification');
    // 'planner' alias removed (was plan-generator, now deprecated)
    expect(SPECIALIZATION_ALIASES['gate']).toBe('quality-gate');
  });

  it('maps new writer aliases', () => {
    expect(SPECIALIZATION_ALIASES['refinement']).toBe('distiller');
    expect(SPECIALIZATION_ALIASES['intent']).toBe('distiller');
    expect(SPECIALIZATION_ALIASES['brief']).toBe('briefing');
    expect(SPECIALIZATION_ALIASES['synthesize']).toBe('synthesis');
  });
});

// Group 11: buildSpecializationCatalog
describe('buildSpecializationCatalog', () => {
  it('includes all 15 canonical names', () => {
    const catalog = buildSpecializationCatalog();
    for (const key of ALL_CANONICAL) {
      expect(catalog).toContain(`### ${key}`);
    }
  });

  it('includes section headers for all agent groups', () => {
    const catalog = buildSpecializationCatalog();
    expect(catalog).toContain('## Research Specializations');
    expect(catalog).toContain('## Execution Specializations');
    expect(catalog).toContain('## Analyst Specializations');
    expect(catalog).toContain('## Writer Specializations');
  });

  it('includes descriptions', () => {
    const catalog = buildSpecializationCatalog();
    expect(catalog).toContain(SPECIALIZATION_REGISTRY.scope.description);
    expect(catalog).toContain(SPECIALIZATION_REGISTRY.greenfield.description);
    expect(catalog).toContain(SPECIALIZATION_REGISTRY.clarification.description);
    expect(catalog).toContain(SPECIALIZATION_REGISTRY.distiller.description);
  });

  it('includes MCP tool bundle names but not base bundles', () => {
    const catalog = buildSpecializationCatalog();
    expect(catalog).toContain('## Available Tool Bundles');
    expect(catalog).toContain('- context7-read:');
    expect(catalog).toContain('- codealive-read:');
    // Base bundles not listed individually
    expect(catalog).not.toContain('- files-read:');
    expect(catalog).not.toContain('- files-write:');
    expect(catalog).not.toContain('- web-read:');
  });

  it('mentions base tools are always available', () => {
    const catalog = buildSpecializationCatalog();
    expect(catalog).toContain('base tools');
  });
});

// Group 12: New specialization resolution
describe('new specializations', () => {
  it('resolves goal-verifier specialization', () => {
    const result = resolveSpecialization('goal-verifier');
    expect(result.canonical).toBe('goal-verifier');
    expect(result.config.formatName).toBe('verification');
    expect(result.method).toBe('exact');
  });

  it('resolves shaping-importer specialization', () => {
    const result = resolveSpecialization('shaping-importer');
    expect(result.canonical).toBe('shaping-importer');
    expect(result.config.formatName).toBe('requirements');
    expect(result.method).toBe('exact');
  });

  it('resolves goal-verifier via alias', () => {
    const result = resolveSpecialization('verify-goals');
    expect(result.canonical).toBe('goal-verifier');
    expect(result.method).toBe('alias');
  });
});

// Group 13: ResolvedSpecialization has no family field
describe('ResolvedSpecialization shape', () => {
  it('does not have family field', () => {
    const result = resolveSpecialization('scope');
    expect(result).not.toHaveProperty('family');
    expect(result).toHaveProperty('canonical');
    expect(result).toHaveProperty('config');
    expect(result).toHaveProperty('wasDefault');
    expect(result).toHaveProperty('method');
  });
});
